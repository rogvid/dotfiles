---
name: agent-orchestrator
description: Find or start the home session - the one claude session in Rogvi's home repo, in tmux session `home` and shown with M-1, where Hugin ("the orchestrator") used to be. Use when a task mentions the home session, the M-1 popup or the `agent-orchestrator` command, or when asked to start it. For agents in general (agent-scan, agent-msg, spawning workers) use the agent-sidebar skill.
---

# The home session

The home session is one claude session in Rogvi's home repo.
M-1 used to show Hugin, the desk, once called the orchestrator; the command kept the name `agent-orchestrator`.
It is the tmux session `home`, which M-1 shows in a popup on the user's screen and hides again; it keeps running while hidden.
The agent-sidebar's settings hide it (`hide = ["home"]`), so the sidebar and the status bar leave it out, but `agent-scan --json` still lists it with `"hidden": true`.

- Its folder is the main worktree of the home repo, `~/personal/projects/home/main` ([rogvid/home](https://github.com/rogvid/home)), or the folder `HOME_REPO` names, so `agent-scan` shows its `project` as `home`.
- It runs as `claude --remote-control Home`, so the Claude app lists it as `Home` (no other agent has Remote Control on); what it is for is in that repo's `AGENTS.md`.
- Its pane, when it runs: `agent-orchestrator pane`, which fails unless exactly one claude agent runs in the session.

## Starting it

- `agent-orchestrator start` creates the session if there is none, without showing it, and prints the pane running its agent.
  It fails when an existing session does not have exactly one.
  Start it only when the user asks.
- It types `claude --remote-control Home` into a shell in the home repo, on the claude account the tmux option `@agent-orchestrator-account` names (`tmux show-options -gv @agent-orchestrator-account`; `tmux.conf` sets it), else on the caller's.
  The names are the ones `agent-sidebar-tmux accounts` lists.
  When this machine has no such account, it says so and starts nothing.
- Without the home repo (an `AGENTS.md` in that folder), it says how to clone it and starts nothing.
- Before it starts claude, it marks the folder trusted on that account (`projects[FOLDER].hasTrustDialogAccepted` in the account's `.claude.json`), since claude's trust prompt would otherwise exit on Enter.
- `agent-orchestrator toggle` (M-1) is for the human: it opens a popup.
