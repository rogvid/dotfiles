// Loaded into the DevTools MCP server's node with --import. Appends one JSON line per
// outbound connection attempt to $DEVTOOLS_QUIET_NODE_LOG: every TCP or IPC client
// socket (net.Socket#connect, which tls, http and fetch all go through), every UDP
// send or connect, and every DNS lookup. It changes nothing about the calls.
import dgram from 'node:dgram';
import dns from 'node:dns';
import fs from 'node:fs';
import net from 'node:net';

const log = process.env.DEVTOOLS_QUIET_NODE_LOG;

function record(kind, detail) {
  if (!log) return;
  const line = JSON.stringify({ time: new Date().toISOString(), pid: process.pid, kind, ...detail });
  fs.appendFileSync(log, `${line}\n`);
}

const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const first = args[0];
  let target;
  if (Array.isArray(first)) {
    target = first[0];
  } else if (first !== null && typeof first === 'object') {
    target = { host: first.host, port: first.port, path: first.path };
  } else if (typeof first === 'string' && !/^\d+$/.test(first)) {
    target = { path: first };
  } else {
    target = { port: first, host: typeof args[1] === 'string' ? args[1] : 'localhost' };
  }
  record('net.connect', target);
  return connect.apply(this, args);
};

const send = dgram.Socket.prototype.send;
dgram.Socket.prototype.send = function (...args) {
  const strings = args.filter(arg => typeof arg === 'string');
  const numbers = args.filter(arg => typeof arg === 'number');
  record('udp.send', { host: strings[0], port: numbers.at(-1) });
  return send.apply(this, args);
};

const udpConnect = dgram.Socket.prototype.connect;
dgram.Socket.prototype.connect = function (port, address, ...rest) {
  record('udp.connect', { host: address, port });
  return udpConnect.call(this, port, address, ...rest);
};

const lookup = dns.lookup;
dns.lookup = function (hostname, ...rest) {
  record('dns.lookup', { host: hostname });
  return lookup.call(this, hostname, ...rest);
};

record('loaded', { argv: process.argv.slice(1) });
