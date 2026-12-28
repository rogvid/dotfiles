---
name: web-app-stack
description: Rogvi's decisions for building and running web apps - how a new project starts (what are we building, then a mockup of the main moment, then which stack, then three design directions from his taste archive before the first page; a redesign gets the three directions and no mockup), how frontend development and review workers start and report (mandatory skills invoked through the Skill tool, the DevTools MCP server, a critique of every screen first, three skill lists at the end), the default stack (FastAPI + Vite React SPA in one image), deploying to the webhost vps-1 from GitHub Actions through the provisioning repo, Sentry error monitoring with its privacy rules, uptime checks, heartbeats and backups. Use when starting a new web app, site, API or service, choosing a stack, adding deploys, CI, Sentry, monitoring or backups to an app, or moving an existing app onto the webhost.
---

# Web app stack

Everything already decided for Rogvi's web apps, so a new one starts from decisions instead of a blank page.
The provisioning repo is the source of truth for hosts and deploys; this skill points into it rather than copying it, so read the files it names before acting on them.

## Starting a new project: decide what it is before the stack

Never lock in a stack from the request alone.
First work out with Rogvi, in a short conversation (the `grilling` skill fits), what is being built:

1. What it does, for whom, and the one thing that must work on day one.
2. Shape: static site, API only, interactive app, background job, or a mix.
3. State: none, files, a relational database, or something special (search, queues, realtime).
4. Who logs in, and whether it handles personal data (it usually does: see the privacy rules in [sentry.md](references/sentry.md)).
5. Anything that forces a choice: SEO and server rendering, an existing codebase, a library only one language has.

Next, before the stack and the three design directions, a worker makes a mockup in about 15 minutes, to show whether the idea is worth building.
It is one self-contained HTML file in which only the main moment from point 1 works and everything around it (other screens, data, login, backend) is faked.
Before the app's repo exists it goes in `.scratch/mockup/` of the folder the worker was started in; once the repo exists, in its worktree's `.scratch/mockup/`.
The mockup is marked unreviewed on the page itself, and the worker hands the session that started it the file, a 390 px screenshot and a short video of the main moment; that session shows them to Rogvi.
It skips Hallmark and both page checks (`hallmark-sloplint` and `impeccable-detect`), because it shows whether the idea is worth it, not how it looks.
The privacy rule still holds for it: nothing is loaded from outside the machine, and its fonts and pictures are self-hosted.
So does the rule under Visual design below: never run Hallmark's `capture.mjs --cdp` against a browser the worker did not start.
After Rogvi's answer the mockup is thrown away, and it never becomes the start of the build.
The stack, the three directions, the DESIGN.md and the build follow only if he says the idea is worth it.

Then propose a stack with one line of reasoning and get a yes before writing the app's code.
The default below fits most apps; say so when something else is simpler.

| Situation | Stack |
|---|---|
| Default: an app with an API and a UI | FastAPI + Vite React SPA (Tailwind, shadcn), one image: [stack.md](references/stack.md) |
| SEO-heavy or server-rendered pages matter most | Next.js alone, if the backend is thin |
| A small API, proxy or worker with no UI | One Go or Rust binary in a scratch or distroless image |
| A static site | Static files; ask whether it needs vps-1 at all (GitHub Pages is free) |

Whatever the stack, the deploy, Sentry and operations decisions below still apply; adapt the mechanics, not the rules.

### Then the look: three directions before the first page

Rogvi's design taste is kept in his taste archive, the private repo `rogvid/taste`, checked out at `~/personal/projects/taste/main`.
Its README says how to read it.
Before the first page of a new app is built (the throwaway mockup above is not one), and before a redesign of an existing app:

1. Read the archive's `profile.md`, then the closest verdicts: the same kind first (`bin/taste list --kind app`), with Rogvi's words and both screenshots of each.
2. Make three directions with the Hallmark skill (`/hallmark <prompt>` for a new app, `/hallmark redesign <path>` for a redesign), each drawn from the profile and those verdicts, and different from each other in more than colour.
3. Screenshot each direction at 390 and 1280 px.
4. Show Rogvi the three side by side; he picks one and says why.
5. The worker never runs `bin/taste add`: it hands Rogvi's pick, his words and the two screenshots of each of the three directions to the session that started it, which records the pick with `~/personal/projects/taste/main/bin/taste add <link> --verdict like --kind app --words "<his words>" --name "<app> direction B" --shot-390 <file> --shot-1280 <file>`, and the other two, with what Rogvi says against them, as dislikes.
6. The app's DESIGN.md starts from the chosen direction.
   It may depart from the profile where there is a reason, and states the reason where it departs.

Apart from the throwaway mockup, no page is built before Rogvi has picked.
The profile is a default, not a rule.

#### Frontend workers: skills, DevTools and the report

Every worker that develops or reviews a frontend (the directions above, the build, a redesign, a design review) works this way:

1. The skills `gemini-frontend-design`, `ux-usability-foundations` and `modern-web-guidance` are mandatory, next to `hallmark` where the steps above name it.
   `modern-web-guidance` is its guides with a SKILL.md of our own that reads them as local files: upstream's runs its CLI at each use, and that CLI reports each search to Google (`~/.agents/frontend/README.md`, "modern-web-guidance").
2. The worker is started with the launch line in `~/.agents/frontend/README.md`, which gives it the pinned Chrome DevTools MCP server and logs its Skill tool calls; no other session gets either.
3. The brief names each mandatory skill and says "invoke each named skill through the Skill tool before starting".
   Reading a skill's files is not invoking it.
4. The first deliverable of design work is a written critique of every screen, at desktop width and at 390x844, before any change: what each screen is for, what fails, and why, measured with the DevTools tools where a number decides it.
5. Every report ends with three lists: skills invoked (through the Skill tool), skills only read, and skills available but unused.
   The session that started the worker checks the first list against the worker's lines in `~/.local/state/claude-skill-calls.tsv`.

## What every app gets

| Concern | Decision | Details |
|---|---|---|
| Tools and tasks | `mise` (`mise.toml` with `dev`, `test`, `smoke` tasks); `uv` for Python; npm for the frontend | [stack.md](references/stack.md) |
| Visual design | Every page except the throwaway mockup, whose rules are in its step above: the `hallmark` skill for a new page or a redesign; check pages with `hallmark-sloplint --render` and `impeccable-detect`. Self-host the page's fonts and pictures: no `fonts.googleapis.com`, `api.fontshare.com` or Wikimedia hotlinks, which send every visitor's address to those hosts. For every page and picture, the mockup included, never run Hallmark's `capture.mjs --cdp` against a browser you did not start, since that port can be a signed-in browser | `~/.agents/design-checkers/README.md` |
| Repository | `rogvid/<app>` on GitHub; conventional commits | [stack.md](references/stack.md) |
| Hosting | The webhost vps-1: one Compose project in `/srv/apps/<app>`, behind the host's Caddy | [deploy.md](references/deploy.md) |
| Deploys | Push to `main` builds `ghcr.io/rogvid/<app>:sha-<commit>` in GitHub Actions, then `deploy <app> <tag>` over SSH; failed health means automatic rollback | [deploy.md](references/deploy.md) |
| Config and secrets | Compose file and `app.env` live in the provisioning repo; secrets in its sops files, never in the app repo | [deploy.md](references/deploy.md) |
| Data | Files under `data/`, a database dump hook, nightly restic off-site | [deploy.md](references/deploy.md) |
| Errors and traces | Sentry org `kvist-nt` (EU), one project per runtime, strict privacy settings, verified by a test | [sentry.md](references/sentry.md) |
| Uptime | Gatus on the home VM `mon`, one checks file per app in the provisioning repo, alerts to the phone through ntfy | [operations.md](references/operations.md) |
| Host jobs | Healthchecks.io heartbeats, already on every host | [operations.md](references/operations.md) |

## Order of work for a new app

1. The conversation above, the mockup and Rogvi's word that the idea is worth it (stop here without it), and a stack he agreed to.
2. Three directions from his taste archive, his pick, and a DESIGN.md from it, as above.
3. Scaffold from [stack.md](references/stack.md): health endpoint, Dockerfile that runs read-only, `mise` tasks, a smoke test of the built image.
4. Sentry from [sentry.md](references/sentry.md), including its privacy test, and confirm a real error lands.
5. Deploy from [deploy.md](references/deploy.md): DNS, `app:new`, `app:key`, the workflow, the first deploy.
6. Operations from [operations.md](references/operations.md): uptime check, dump hook if it has a database, a restore check.

Each step that touches the provisioning repo (`~/personal/projects/provisioning`) is a change there too, with its own commit.

## Where an app differs: recorded in the app, not here

This skill holds only what applies to every app.
Each app may differ from it where Rogvi agreed to: another stack, two containers, other health paths, ports, Sentry project names that predate the convention, a deploy trigger.
Those choices live in the app's own repository, in its `AGENTS.md` under a `## Stack choices` heading, one line each with the reason.

- Working on an existing app: read that section first; where it says something different, it wins over this skill.
- Redesigning an existing app: the three directions above come first, as for a new app, and there is no mockup.
- When Rogvi agrees to a difference (in the start-of-project conversation or later), add it there, never here.
- An app with no such section follows this skill exactly.
- Examples of apps already on the model: the `app:` blocks in the provisioning repo's `hosts/mise.vps-1.toml`.
