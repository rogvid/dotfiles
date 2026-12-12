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
| The skills | `gemini-frontend-design`, `ux-usability-foundations` and `modern-web-guidance` (guides only, see below), vendored like `hallmark` | each skill's `UPSTREAM` file names its commit |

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
  For `modern-web-guidance`, follow its own steps below.
- The server: change the version in `package.json`, run `npm install --package-lock-only --ignore-scripts` here, read what the new version sends out (its README and `out/Default/gen/src`), then run `chrome-devtools-mcp-pinned --install` and `scripts/check-devtools-quiet`.
  Pick a release at least two weeks old, as `mise.toml` does for tools.

## modern-web-guidance

`modern-web-guidance` (GoogleChrome/modern-web-guidance) is installed as its guides only, with a SKILL.md of our own.
Upstream's code, its SKILL.md included, is Apache-2.0 (`LICENSE`); its guides are CC BY 4.0, which `NOTICE` states with the attribution upstream asks for.
Upstream's SKILL.md has the agent run `npx -y modern-web-guidance@latest search|retrieve` for every search, so it fetches unpinned code at each use.
That CLI (npm 1.0.4) also sends each search query, the guide ids it returns, the agent's name and the OS to `play.googleapis.com` unless `DISABLE_TELEMETRY=1`.
Our copy keeps the upstream skill's name and guidance and has the agent find the guides with `rg` and read them as files.

`scripts/vendor-skill modern-web-guidance <commit-sha>` does the copy:

- It copies only `skills/modern-web-guidance/guides/`, and stops if anything in it is not a Markdown file.
- It keeps the SKILL.md and NOTICE already in the repo and never takes upstream's; it stops if upstream starts shipping a NOTICE of its own, to be merged into ours by hand.
- The guides point to each other with ``(via `npx -y modern-web-guidance@latest retrieve "<id>"`)``; it rewrites each to the other guide's local path, and stops on an id that matches no guide or two.
- A guide that tells the reader to `see` a `.md.txt` page (a page written for agents to fetch) is rewritten to say a person can read it in a browser and an agent should not fetch it; any other `.md.txt` link stops the copy.
- Each changed guide gets a first line saying what changed, as CC BY 4.0 asks of changed material.
- It copies the repository's `LICENSE` (Apache-2.0, for the SKILL.md we adapted) in next to the guides.
- It runs `scripts/tests/test-skill-offline` on the copy, and leaves the old one in place if that fails.

`scripts/tests/test-skill-offline` fails on any `npx` or other package runner, any call of the CLI (`modern-web-guidance@<version>`, a subcommand, `modern-web.mjs`, `legacy-scan`), the telemetry host, `curl` or `wget`, any URL in the SKILL.md, any file but the SKILL.md, `UPSTREAM`, `LICENSE`, `NOTICE` and Markdown guides, and a skill folder with no guides at all.
URLs and `npm install` lines inside the guides' code samples are code for the app being built and are allowed.
Run with no arguments, it also proves it still catches upstream's own lines (`scripts/tests/fixtures/modern-web-guidance-upstream/SKILL.md`) and one made-up skill per rule.
Give it a path to check anything else, such as upstream's SKILL.md: it exits 1 and prints each finding as `path:line`.

### Moving to a newer upstream commit

1. See what changed: `gh api repos/GoogleChrome/modern-web-guidance/compare/<old>...<new> --jq '.files[] | "\(.status) \(.filename)"'`.
2. Read upstream's `skills/modern-web-guidance/SKILL.md` at the new commit in full (`gh api 'repos/GoogleChrome/modern-web-guidance/contents/skills/modern-web-guidance/SKILL.md?ref=<new>' -H 'Accept: application/vnd.github.raw'`).
   Carry any new guidance into our SKILL.md, without its CLI commands, and keep the line that says why ours differs.
3. Look for a new way in for code or the network: a file in the skill folder that is not a guide, a new CLI command or flag, a new kind of cross-reference in the guides that the rewrite does not know, and a changed `LICENSE`, a new `NOTICE`, or a change to the licence section of upstream's `README.md` (at 583b65a: code Apache-2.0, `guides/` CC BY 4.0, portions derived from MDN, W3C, WHATWG and IETF); carry any change into our `NOTICE`.
   If upstream ever ships the CLI's source in the repo, read its telemetry code again (in 1.0.4: `modern-web.mjs` lines 770-830 and `watchdog/main.js` lines 13 and 74 of the npm package).
4. Run `scripts/vendor-skill modern-web-guidance <new-commit-sha>`; it runs the offline test before it replaces anything.
   If the rewrite stops on a reference it does not know, teach `rewrite_guide_references` in `scripts/vendor-skill` the new form; never edit a guide by hand.
5. Read `git diff -- agents/.agents/skills/modern-web-guidance`, run `mise run test`, and commit.
