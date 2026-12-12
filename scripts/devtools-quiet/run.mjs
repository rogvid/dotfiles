// Drive the pinned DevTools MCP server through a real session against a local page,
// with three independent network logs, and report every address outside loopback.
//
//   node run.mjs <launcher> <out-dir> [server args...]
//
// <launcher> is started exactly as ~/.agents/frontend/mcp.json starts it, plus Chrome's
// own NetLog (--log-net-log) and node-connections.mjs preloaded into the server's node.
// The logs, all in <out-dir>:
//   chrome-netlog.json    every request, DNS lookup and socket the browser made
//   node-connections.log  every connection the server's node made (node-connections.mjs)
//   sockets.log           the OS socket table (ss -tuanp) every 20 ms, rows of the
//                         server's process tree only: node, Chrome and Chrome's helpers
// Exits 0 when all three show nothing but loopback, 1 otherwise. A UDP connect that
// sends nothing (Chromium's IPv6 reachability probe) is listed apart, not counted.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import readline from 'node:readline';

const [launcher, out, ...extra] = process.argv.slice(2);
if (!launcher || !out) {
  console.error('usage: node run.mjs <launcher> <out-dir>');
  process.exit(2);
}
fs.mkdirSync(out, { recursive: true });
const here = path.dirname(new URL(import.meta.url).pathname);
const netlog = path.join(out, 'chrome-netlog.json');
const nodeLog = path.join(out, 'node-connections.log');
const socketLog = path.join(out, 'sockets.log');
const transcript = path.join(out, 'mcp-transcript.jsonl');
for (const file of [netlog, nodeLog, socketLog, transcript]) fs.rmSync(file, { force: true });

// The page under test, from loopback only.
const page = fs.readFileSync(path.join(here, 'page.html'));
const site = http.createServer((req, res) => {
  if (req.url === '/' || req.url === '/index.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page);
  } else {
    res.writeHead(404).end();
  }
});
await new Promise(resolve => site.listen(0, '127.0.0.1', resolve));
const pageUrl = `http://127.0.0.1:${site.address().port}/`;

const server = spawn(launcher, [...extra, `--chromeArg=--log-net-log=${netlog}`, '--chromeArg=--net-log-capture-mode=Default'], {
  stdio: ['pipe', 'pipe', 'inherit'],
  env: {
    ...process.env,
    NODE_OPTIONS: `--import=${path.join(here, 'node-connections.mjs')}`,
    DEVTOOLS_QUIET_NODE_LOG: nodeLog,
  },
});

// Poll the socket table for the server's whole process tree.
function processTree(root) {
  const children = new Map();
  for (const entry of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const stat = fs.readFileSync(`/proc/${entry}/stat`, 'utf8');
      const ppid = Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]);
      if (!children.has(ppid)) children.set(ppid, []);
      children.get(ppid).push(Number(entry));
    } catch {
      // The process ended while we looked.
    }
  }
  const tree = new Set([root]);
  const queue = [root];
  while (queue.length) {
    for (const child of children.get(queue.shift()) ?? []) {
      if (!tree.has(child)) {
        tree.add(child);
        queue.push(child);
      }
    }
  }
  return tree;
}
const seenRows = new Set();
let polling = true;
async function pollSockets() {
  while (polling) {
    const tree = processTree(server.pid);
    let table = '';
    try {
      table = execFileSync('ss', ['-H', '-tuanp'], { encoding: 'utf8' });
    } catch {
      table = '';
    }
    for (const row of table.split('\n')) {
      const pids = [...row.matchAll(/pid=(\d+)/g)].map(match => Number(match[1]));
      if (!pids.some(pid => tree.has(pid))) continue;
      const key = row.replace(/\s+/g, ' ').trim();
      if (seenRows.has(key)) continue;
      seenRows.add(key);
      fs.appendFileSync(socketLog, `${new Date().toISOString()} ${key}\n`);
    }
    await new Promise(resolve => setTimeout(resolve, 20));
  }
}
const poller = pollSockets();

// A minimal MCP client over stdio.
let nextId = 1;
const pending = new Map();
readline.createInterface({ input: server.stdout }).on('line', line => {
  fs.appendFileSync(transcript, `${line}\n`);
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }
  if (message.id !== undefined && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  }
});
function request(method, params) {
  const id = nextId++;
  const message = { jsonrpc: '2.0', id, method, params };
  fs.appendFileSync(transcript, `${JSON.stringify(message)}\n`);
  server.stdin.write(`${JSON.stringify(message)}\n`);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${method} timed out`)), 180_000);
    pending.set(id, reply => {
      clearTimeout(timer);
      resolve(reply);
    });
  });
}
function notify(method, params) {
  server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`);
}
async function tool(name, args = {}) {
  const reply = await request('tools/call', { name, arguments: args });
  const text = (reply.result?.content ?? []).filter(part => part.type === 'text').map(part => part.text).join('\n');
  const failed = Boolean(reply.error || reply.result?.isError);
  console.log(`${failed ? 'FAILED' : 'ok    '} ${name}${failed ? `: ${text || JSON.stringify(reply.error)}` : ''}`);
  return { failed, text };
}

let toolFailures = 0;
try {
  await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'devtools-quiet-check', version: '1' },
  });
  notify('notifications/initialized', {});
  const steps = [
    ['new_page', { url: pageUrl }],
    ['take_snapshot', {}],
    ['evaluate_script', { function: "() => { const r = document.querySelector('#cta').getBoundingClientRect(); return { width: r.width, height: r.height }; }" }],
    ['take_screenshot', {}],
    ['performance_start_trace', { reload: true, autoStop: true }],
    ['lighthouse_audit', {}],
    ['list_network_requests', {}],
  ];
  let pageId;
  for (const [name, args] of steps) {
    const { failed, text } = await tool(name, pageId === undefined ? args : { pageId, ...args });
    if (name === 'new_page') pageId = Number(text.match(/^(\d+): .*\[selected\]/m)?.[1]);
    if (failed) toolFailures++;
    if (name === 'evaluate_script') console.log(`       ${text.replace(/\s+/g, ' ').slice(0, 200)}`);
  }
} finally {
  server.stdin.end();
  const exited = new Promise(resolve => server.once('exit', resolve));
  const timeout = setTimeout(() => server.kill('SIGTERM'), 15_000);
  await exited;
  clearTimeout(timeout);
  // Chrome's helpers can outlive the server by a moment; keep watching them.
  await new Promise(resolve => setTimeout(resolve, 1500));
  polling = false;
  await poller;
  site.close();
}

// Read the three logs.
const loopback = host => /^(127\.|::1$|\[::1\]$|localhost$|0\.0\.0\.0$|\*$|::$|\[::\]$|::ffff:127\.)/.test(host);
const outside = [];

const chromeHosts = new Set();
const probes = new Set();
let netlogEvents = 0;
if (fs.existsSync(netlog)) {
  let raw = fs.readFileSync(netlog, 'utf8').trim();
  // A NetLog cut short by a hard exit lacks its closing brackets.
  if (!raw.endsWith('}')) raw = raw.replace(/,?\s*$/, ']}');
  const parsed = JSON.parse(raw);
  netlogEvents = parsed.events.length;
  const eventName = Object.fromEntries(Object.entries(parsed.constants.logEventTypes).map(([name, id]) => [id, name]));
  const sourceName = Object.fromEntries(Object.entries(parsed.constants.logSourceType).map(([name, id]) => [id, name]));
  // Chromium checks whether IPv6 is reachable by connecting a UDP socket to a public
  // address (2001:4860:4860::8888) and reading back the route; a UDP connect sends no
  // packet. A UDP socket that never logged UDP_BYTES_SENT is such a probe, not a contact.
  const udpSent = new Set(parsed.events.filter(event => eventName[event.type] === 'UDP_BYTES_SENT').map(event => event.source.id));
  for (const event of parsed.events) {
    const params = event.params ?? {};
    const source = sourceName[event.source.type];
    if (source === 'UDP_CLIENT_SOCKET') continue; // its UDP_SOCKET carries the same address
    if (source === 'UDP_SOCKET' && eventName[event.type] === 'UDP_CONNECT' && params.address && !udpSent.has(event.source.id)) {
      probes.add(`${params.address}${params.net_error ? ` (net_error ${params.net_error})` : ''}`);
      continue;
    }
    for (const key of ['url', 'original_url', 'host', 'address', 'remote_address', 'proxy_server']) {
      const value = params[key];
      if (typeof value !== 'string' || value === '') continue;
      let host = value;
      if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
        const url = new URL(value);
        if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) continue;
        host = url.hostname;
      } else {
        host = value.replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
      }
      if (host === 'DIRECT') continue;
      chromeHosts.add(host);
    }
  }
}
for (const host of chromeHosts) if (!loopback(host)) outside.push(`chrome-netlog: ${host}`);

const nodeTargets = new Set();
if (fs.existsSync(nodeLog)) {
  for (const line of fs.readFileSync(nodeLog, 'utf8').split('\n').filter(Boolean)) {
    const entry = JSON.parse(line);
    if (entry.kind === 'loaded') continue;
    const target = entry.path ? `unix:${entry.path}` : `${entry.host ?? 'localhost'}${entry.port ? `:${entry.port}` : ''}`;
    nodeTargets.add(`${entry.kind} ${target}`);
    if (!entry.path && !loopback(String(entry.host ?? 'localhost'))) outside.push(`node: ${entry.kind} ${target}`);
  }
}

const socketPeers = new Set();
if (fs.existsSync(socketLog)) {
  for (const line of fs.readFileSync(socketLog, 'utf8').split('\n').filter(Boolean)) {
    const fields = line.split(' ');
    const peer = fields[6];
    if (!peer) continue;
    socketPeers.add(peer);
    const host = peer.replace(/:[^:]*$/, '').replace(/^\[|\]$/g, '').replace(/%.*$/, '');
    if (!loopback(host)) outside.push(`sockets: ${line.slice(25)}`);
  }
}

const loaded = fs.existsSync(nodeLog) && fs.readFileSync(nodeLog, 'utf8').includes('"kind":"loaded"');
console.log('');
console.log(`page under test   ${pageUrl}`);
console.log(`chrome netlog     ${netlogEvents} events; hosts: ${[...chromeHosts].sort().join(', ') || 'none'}`);
console.log(`udp probes        ${[...probes].sort().join(', ') || 'none'} (connect only, no packet sent)`);
console.log(`node connections  ${loaded ? '' : '(logger did not load) '}${[...nodeTargets].sort().join(', ') || 'none'}`);
console.log(`socket table      peers: ${[...socketPeers].sort().join(', ') || 'none'}`);
console.log(`tool calls        ${toolFailures ? `${toolFailures} failed` : 'all succeeded'}`);
if (!netlogEvents || !loaded) {
  console.log('RESULT: no proof - a log is missing');
  process.exit(1);
}
if (outside.length) {
  console.log('RESULT: contacted something outside loopback:');
  for (const line of [...new Set(outside)]) console.log(`  ${line}`);
  process.exit(1);
}
console.log(`RESULT: quiet - nothing but loopback${toolFailures ? ' (but a tool call failed)' : ''}`);
process.exit(toolFailures ? 1 : 0);
