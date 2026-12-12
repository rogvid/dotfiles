---
name: frontend-kit
description: How Hugin starts a frontend development or frontend review worker with the Chrome DevTools MCP server and the Skill-call log, what the three pieces in this folder do, and how to move the pins. Read before starting such a worker or changing the kit.
---

# Frontend kit

Frontend development and frontend review workers get three things no other session gets:

| Piece | What it is | Pinned by |
| --- | --- | --- |
| `mcp.json` | The Chrome DevTools MCP server, started by `chrome-devtools-mcp-pinned` | `chrome-devtools-mcp` 1.14.0 in `package-lock.json` here, sha512 integrity included |
| `settings.json` | A PostToolUse hook on the Skill tool that runs `agent-skill-log` | this repo |
| The skills | `gemini-frontend-design` and `ux-usability-foundations`, vendored like `hallmark` | each skill's `UPSTREAM` file names its commit |

The skills are global, in `~/.agents/skills`, because a skill costs nothing until it is invoked.
The server and the hook are not: only the launch line below passes them.

## Starting a frontend worker

This is the line Hugin uses, with the brief in a file as the agent-sidebar skill describes:

```bash
launch="claude --mcp-config ~/.agents/frontend/mcp.json --settings ~/.agents/frontend/settings.json -- \"\$(cat $brief)\""
worker=$(agent-sidebar-tmux spawn "$TMUX_PANE" "design/<topic>" "$launch")
```

Keep the `--` before the brief: `--mcp-config` takes any number of files, and would read the brief as one more.
The brief names each skill the worker must invoke and says "invoke each named skill through the Skill tool before starting" (the `web-app-stack` skill, "Then the look", has the rest of the process).

## The DevTools server

`chrome-devtools-mcp-pinned` starts the pinned server with `--isolated --headless --no-usage-statistics --no-performance-crux` and the environment variables that turn off usage statistics and update checks.
Its header lists what each one stops, with the file in the server's source that does the sending.
The browser is Chrome for Testing's headless shell from `~/.cache/ms-playwright`: Google Chrome, and even full Chrome for Testing, call Google on their own while the server runs, and the headless shell has none of those services.
Set `CHROME_DEVTOOLS_MCP_BROWSER` to use another headless shell.

`agent-setup` installs the server with `npm ci --ignore-scripts` into `~/.local/share/frontend-kit`, so nothing is fetched when a worker starts it.
By hand: `chrome-devtools-mcp-pinned --install`.

`scripts/check-devtools-quiet` in this repo proves the server is quiet.
It runs it as a worker does, drives a real session against a local page (snapshot, a measurement, a screenshot, a performance trace, a Lighthouse audit), and logs the network three ways: Chrome's own NetLog, every connection the server's node makes, and the OS socket table of the whole process tree.
It exits 0 only when all three show nothing but loopback.
The one thing it lists apart is Chromium's IPv6 reachability probe, a UDP connect to `[2001:4860:4860::8888]:443` that sends no packet.

## The Skill-call log

Every Skill tool call of a frontend worker adds one line to `~/.local/state/claude-skill-calls.tsv`:

```text
2026-12-12T09:14:03Z	51f24a41-2ec6-40b5-830b-c90831ae1c3a	gemini-frontend-design
```

Time in UTC, session id, skill name, and nothing else.
The hook is async and `agent-skill-log` is pure bash, so it neither blocks nor slows the call, and it never fails one.
To check a worker's report, find its session id in `~/.claude/projects/<project>/` and compare its "skills invoked" list with `grep <session-id> ~/.local/state/claude-skill-calls.tsv`.
`scripts/tests/test-skill-log` feeds real recorded hook input through the hook as `settings.json` declares it.

## Moving a pin

- A skill: `scripts/vendor-skill <skill> <commit-sha>`, then read `git diff` of the skill before committing, as for any third-party code.
- The server: change the version in `package.json`, run `npm install --package-lock-only --ignore-scripts` here, read what the new version sends out (its README and `out/Default/gen/src`), then run `chrome-devtools-mcp-pinned --install` and `scripts/check-devtools-quiet`.
  Pick a release at least two weeks old, as `mise.toml` does for tools.

## Left out

`modern-web-guidance` (GoogleChrome/modern-web-guidance) was asked for too and is not installed.
Its SKILL.md has the agent run `npx -y modern-web-guidance@latest` for every search, so it fetches unpinned code at each use.
That CLI also sends each search query, the guide ids it returns, the agent's name and the OS to `play.googleapis.com` unless telemetry is turned off.
Whether to leave it out or vendor its static guides behind a SKILL.md of our own is Rogvi's decision.
