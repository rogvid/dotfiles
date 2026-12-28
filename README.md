# My Dotfiles

This repository contains the configurations for tools that I use on a daily basis.
Everything is declared in `mise/.config/mise/` and applied by `mise bootstrap`; `ztp.sh` sets up a new machine with one command.

## Setting up a new machine

```bash
curl -fsSL https://raw.githubusercontent.com/rogvid/dotfiles/main/ztp.sh | bash
```

`ztp.sh` asks two things, then does the rest:

1. **Where to clone the repo** - anywhere; the default is `~/personal/projects/dotfiles`.
2. **Which profile** - `desktop`, or `headless` for WSL, servers and containers. It defaults to `headless` when it detects WSL.
   Either profile also gets earlyoom, the `oomguard` env, when systemd runs as PID 1 (WSL with systemd on, a physical desktop), so a runaway process is killed before the machine thrashes into a freeze.

It installs git (via apt, if missing) and mise, offers a GitHub login, clones the repo, and runs `mise bootstrap`, which asks for `sudo` for OS packages and services.
The clone is a `git-wt` project: `.bare` holds git's data, `.git` points at it, and every branch gets a worktree folder next to them, the main branch's being `main/`.
Re-running it on a machine with an old plain clone offers to convert that clone with `git-wt convert`.
Only `curl` needs to be present.

To skip the prompts, answer them up front:

```bash
curl -fsSL https://raw.githubusercontent.com/rogvid/dotfiles/main/ztp.sh | bash -s -- --dir ~/src/dotfiles --profile headless --yes
```

`ztp.sh --help` lists every option; anything after `--` goes to `mise bootstrap` (for example `-- --skip packages,services`).
The script is safe to re-run, and re-running it is how to move the repo or switch a machine's profile.

The GitHub login matters even though the repo is public: mise reuses the `gh` token, and without it the GitHub-hosted tools exhaust the anonymous API rate limit.
Clones use https; switch with `git remote set-url origin git@github.com:rogvid/dotfiles.git` once an SSH key is set up for pushing.

### Agents and Hugin

`agent-setup` installs the agent tooling dotfiles cannot carry: programs with their own installers and skills fetched from upstream repos.
It first installs Claude Code with [its own installer](https://code.claude.com/docs/en/setup), which puts `claude` in `~/.local/bin` and updates it from there.
It installs TPM and the tmux plugins `.tmux.conf` lists, among them [agent-sidebar](https://github.com/rogvid/agent-sidebar): the sidebar on M-2, `agent-scan`, `agent-msg` and `git-wt`.
Then it runs the plugin's own `agent-sidebar-setup`, which links its skill and television channels and puts `agent-usage-tap` in front of each Claude account's statusline.
Where the plugin is installed, `agent-setup` also adds the `WorktreeCreate` hook that lets `claude --worktree` make its worktree with `git-wt`, unless a `settings.json` has such a hook already.
Last it installs the pinned design checkers, `hallmark-sloplint` and `impeccable-detect` ([how-to](agents/.agents/design-checkers/README.md)); the Hallmark skill itself is vendored and updated with `scripts/vendor-skill hallmark <commit>`.
It also installs the pinned Chrome DevTools MCP server that only frontend workers start (below).
`settings.json` is Claude Code's own and not in this repo, so `agent-setup` sets the one setting this repo owns in each Claude account's file: `autoCompactWindow` 500000.
It also takes out the AskUserQuestion hook that earlier versions added.
That is one value for every account, so no launch line needs to pass `--settings` for it.
Claude Code compacts about 33k tokens below the window ([model-config.md](https://code.claude.com/docs/en/model-config.md) lines 989 and 993: a 400k window compacts at about 367k, a 1M window at about 967k), so sessions compact near 467k.
It also adds the preferences in [`claude-settings.json`](agents/.agents/claude-settings.json) (theme, effort level and the like) to a file that lacks them, and never changes one that is set.
It adds deny rules that keep Claude from reading `.env` and `deployment_secrets/*/secrets.json` in a project, and never removes a rule.
The plugins in [`claude-plugins.list`](agents/.agents/claude-plugins.list) are installed into `~/.claude` only.
Run it once after `mise bootstrap`; `agent-setup --check` shows what it would do.
Then log in to claude once on each account you use.

In tmux, M-1 shows Hugin in a popup and M-1 again hides it.
Hugin is Rogvi's desk: the claude session that keeps track of all the other agents, defined in its own private repo, [rogvid/hugin](https://github.com/rogvid/hugin).
Clone it once with `git-wt clone git@github.com:rogvid/hugin.git ~/personal/projects/hugin`.
The first M-1 creates the tmux session `hugin` and starts `claude --agent hugin --remote-control Hugin` in that repo's main worktree.
Nothing else needs setting up by hand:

- Claude's "trust this folder?" prompt, whose default answer exits, does not appear: `agent-orchestrator` marks that one folder trusted in the account's `.claude.json` before starting claude.
- It starts on the default claude account, `~/.claude`, unless the tmux option `@agent-orchestrator-account` names another (see [Adding an agent account](#adding-an-agent-account)).
  On a machine without the named account, M-1 says so on the status line and starts nothing; `agent-sidebar-tmux accounts` lists the ones there are.
- Without the hugin repo, M-1 says how to clone it and starts nothing.

### Frontend workers

Frontend development and review workers get three vendored skills, `gemini-frontend-design`, `ux-usability-foundations` and a guides-only `modern-web-guidance` that never reaches the network (in `~/.agents/skills` like Hallmark, updated with `scripts/vendor-skill`), plus a pinned, quiet Chrome DevTools MCP server and a log of their Skill tool calls.
Impeccable is vendored as a trial skill beside them: upstream's skill with a launcher of our own that runs the engine `impeccable-detect` installs, sends nothing and downloads nothing ([how-to](agents/.agents/frontend/README.md#impeccable-trial)).
The server and the log come only from the launch line, never from a global setting.
Hugin starts such a worker with:

```bash
launch="claude --mcp-config ~/.agents/frontend/mcp.json --settings ~/.agents/frontend/settings.json -- \"\$(cat $brief)\""
worker=$(agent-sidebar-tmux spawn "$TMUX_PANE" "design/<topic>" "$launch")
```

[`agents/.agents/frontend/README.md`](agents/.agents/frontend/README.md) explains each piece, how to check a worker's Skill calls, and how to move the pins; `scripts/check-devtools-quiet` proves the server contacts nothing but the page under test.

### Adding an agent account

The plain commands and their default config dirs are the personal accounts: `claude` on `~/.claude`, `codex` on `~/.codex`, `pi` on `~/.pi/agent`.
Any other subscription, a work one say, is the exception: it gets a config dir and an alias of its own.
Name the dir `~/.claude-NAME`, `~/.codex-NAME` or `~/.pi-NAME/agent`, because `agent-setup`, `agent-sidebar-tmux accounts` and the sidebar find accounts by that pattern.
Agents get here through the `add-agent-account` skill in `agents/.agents/skills`, so keep the two in step.

For a claude account named `acme`:

1. **Alias**, in `zsh/zsh.d/.zsh_aliases`:

   ```zsh
   alias claude-acme='CLAUDE_CONFIG_DIR=~/.claude-acme claude'
   ```

   For codex it is `CODEX_HOME=~/.codex-acme codex`, for pi `PI_CODING_AGENT_DIR=~/.pi-acme/agent pi`.
2. **Shared files**, as `[dotfiles]` entries in `mise/.config/mise/config.toml` next to the `~/.claude` ones, then `mise bootstrap dotfiles apply`.
   Link each file, never the dir: it will hold the account's credentials.

   ```toml
   "~/.claude-acme/CLAUDE.md"     = { source = "~/.dotfiles/agents/.claude/CLAUDE.md" }
   "~/.claude-acme/agents"        = { source = "~/.dotfiles/agents/.claude/agents" }
   "~/.claude-acme/statusline.sh" = { source = "~/.dotfiles/agents/.claude/statusline.sh" }
   ```

   codex and pi need only their `AGENTS.md`, at `~/.codex-acme/AGENTS.md` or `~/.pi-acme/agent/AGENTS.md`, from `~/.dotfiles/agents/.agents/AGENTS.md`.
3. **Settings**: `ln -s ~/.claude/settings.json ~/.claude-acme/settings.json`, so the account differs from the personal one only in its login.
   `settings.json` is not in this repo, so this link is made by hand.
4. **Skills and statusline**: run `agent-setup`.
   It links every skill in `~/.agents/skills` into each `~/.claude-*` (codex and pi read that folder themselves), and its `agent-sidebar-setup` step links the agent-sidebar skill and puts `agent-usage-tap` in front of the statusline.
   Neither needs changing for a new account: `scripts/tests/test-agent-setup` covers a `~/.claude-work` one.
   Only a dir outside the naming pattern would need `agent-setup`, its test and `~/.config/agent-sidebar/accounts` extended.
5. **Login**: run `claude-acme` and `/login`.
   `agent-sidebar-tmux accounts` lists the account from then on, as `claude acme ~/.claude-acme`; it looks for `.claude.json` (codex: `auth.json`, pi: `agent/auth.json`).
6. **Orchestrator**, only if it should run on this account rather than the personal one: `set -g @agent-orchestrator-account 'acme'` in `tmux/.tmux.conf`, re-source tmux, and restart the `hugin` session.

To remove an account, delete its alias, its `[dotfiles]` entries and its config dir, and unset `@agent-orchestrator-account` if it names it.

## How it fits together

- **`~/.dotfiles`** is a symlink to the main worktree of wherever the repo was cloned, `<dir>/main`. Every `[dotfiles]` source goes through it, so moving the repo means re-running `ztp.sh --dir <new path>`.
- **`mise/.config/mise/config.toml`** is loaded on every machine: shell, editor, git, CLI tools, scripts - everything a terminal needs.
- **`mise/.config/mise/config.desktop.toml`** is loaded by the `desktop` profile only: kanata, Obsidian and LocalSend with their launchers, the restic units, and `at` with `atd`. WSL gets none of it - no keyboard to remap, no Linux GUI apps, and possibly no systemd.
- **`mise/.config/mise/config.oomguard.toml`** is loaded by the `oomguard` env: earlyoom and its settings, which prefer killing headless Chrome. The comments there explain the thresholds.
- **`mise/.config/mise/config.daemons.toml`** is loaded only when you ask for the `daemons` env: Docker Engine and Tailscale, see [below](#docker-and-tailscale).
- **`~/.config/mise/miserc.toml`** is not in the repo. `ztp.sh` writes it to record the machine's profile and envs.

`mise config ls` shows which config files a machine loads.

## Day to day

Every managed path is a symlink into this repo, so editing a config anywhere is editing the repo: the change shows up in `git status` here, ready to commit.

| To | Do |
| --- | --- |
| Add a tool | `mise use -g <tool>` - it writes through the symlink into `config.toml`; move the line to `config.desktop.toml` if WSL should not get it |
| Add a script | Put it in `scripts/.local/bin`, `git add` it, then `mise bootstrap dotfiles apply` |
| Manage a new config file | Move it into a package directory here, add a `[dotfiles]` entry, then `mise bootstrap dotfiles apply` |
| Add an OS package or service | Add it to `[bootstrap.packages]` or `[bootstrap.services]`, then `mise bootstrap --only packages,services` |
| Upgrade tools | `mise upgrade` - Obsidian is pinned (see the comment in `config.desktop.toml`), so bump its version by hand |
| Bring a machine up to date | `git -C ~/.dotfiles pull`, then `mise bootstrap`, which asks for a yes before it adds apt packages, then `agent-setup` |
| Work on agent-sidebar | Replace `~/.tmux/plugins/agent-sidebar` with a link to its checkout (`ln -sfn <checkout>/main ~/.tmux/plugins/agent-sidebar`), then `tmux source ~/.tmux.conf` |

The tools are set up for zsh; in bash, `mise x -- <command>` finds them, for example `mise x -- git-wt list`.

A desktop app also needs a launcher: copy one of the templates in `desktop/` and add a `mode = "template"` entry to `[dotfiles]` in `config.desktop.toml`.

## Docker and Tailscale

No profile installs these.
To install both without starting either:

```bash
mise -E daemons bootstrap --only packages
```

Use only this command: `mise -E daemons bootstrap packages apply` and `--no-hooks` skip the step that masks the units, so both daemons would start.

Their units are masked, so nothing runs until you say so.

It also adds you to the `docker` group, so that `docker` needs no `sudo` from your next login on.
**That group is as good as root**: whoever is in it can start a container that mounts the whole disk and change any file, without a password, and so can every program and agent you run.
To leave it, run `sudo gpasswd -d "$USER" docker`; the next install adds you again.
In WSL, start them in one distro only: all distros share one network.

```bash
sudo systemctl unmask docker.service docker.socket containerd.service
sudo systemctl enable --now containerd.service docker.service

sudo systemctl unmask tailscaled.service
sudo systemctl enable --now tailscaled.service
sudo tailscale up
```

Running the install again leaves installed units as they are, started or not.
It stops with a message if Docker or Tailscale already has an apt source of its own on the machine.

## Drift

Some changes never reach `git status`: an app replaces its symlink with a real file, a new script or `[dotfiles]` entry has not been applied yet, or a declared tool, package, service or repo is not installed, the login shell is another one, or `agent-setup` has something left to do, such as a missing skill.
`mise run drift` checks all of those and prints only what is wrong, with the command that fixes it.

It also runs by itself whenever a shell enters this repo (the `enter` hook in `mise.toml`), and stays silent when the machine matches.
There it takes about 200 ms, never touches the network, and leaves out `agent-setup`, whose check takes about a second (`scripts/drift --quick`).

```text
drift: packages - fix with: mise bootstrap --only packages
  apt  at                       missing
```

A link that became a real file needs `mise bootstrap dotfiles apply --force`, which discards the app's copy - diff it against the repo first.

This is the part stow never had.
When this repo was migrated, the status report found ten packages that had silently never been linked on the main machine, a `lazygit` config under a filename lazygit does not read, and two directories whose contents would have been destroyed by a naive symlink.

## Working on this repo

Tooling is pinned in `mise.toml`, so the git hooks and CI run identical versions.

```bash
mise install     # fetch the pinned tools
mise run hooks   # install the prek hooks into .git/hooks (once per clone)
mise run lint    # everything CI runs, against every file
mise run secrets # scan the full git history for secrets
mise run test    # the repo's own tests
```

Secrets are kept out by four independent layers, each verified to fire:

1. `.gitignore` refuses key material, `.env` files, and `*.bak` backups at `git add` time.
2. `gitleaks` scans staged changes on every commit.
3. `detect-private-key` catches key blocks that gitleaks' rules might miss.
4. CI re-scans the **whole history** on every push and weekly, since rules improve over time.

Anything that genuinely must be versioned goes in `secrets.yaml`, encrypted with sops (see `.sops.yaml`).

`mise run lint` enforces shellcheck at warning level.
Two files are exempt: `zsh/` (shellcheck has no zsh dialect) and the vendored `scripts/.local/bin/cht.sh`.
