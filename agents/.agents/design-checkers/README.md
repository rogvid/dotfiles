---
name: design-checkers
description: How a checker runs Hallmark's sloplint (static and render tier) and Impeccable's detect on a page, from pinned versions with telemetry off. Point check briefs here.
---

# Design checkers

Two local checkers for HTML and CSS pages, both from pinned versions that dotfiles keeps.
Neither needs an account or a key, and neither installs a hook.

| Command | What it runs | Pinned by |
| --- | --- | --- |
| `hallmark-sloplint` | Hallmark's `sloplint.mjs` from `~/.agents/skills/hallmark` | the vendored skill at commit 04977e1 (`skills/hallmark/UPSTREAM`); `puppeteer-core` 25.18.1 in `package-lock.json` here |
| `impeccable-detect` | Impeccable's `detect` verb, and only that verb | engine 0.1.35 and its sha256 from commit fd00b34 (`impeccable/`, kept equal to the Impeccable trial skill's by `scripts/vendor-skill`) |

## Once per machine

`agent-setup` installs both; by hand it is:

```bash
hallmark-sloplint --install    # npm ci of puppeteer-core into ~/.local/share/design-checkers/hallmark-render
impeccable-detect --install    # downloads the engine and refuses it unless the sha256 matches
```

Nothing downloads a browser.
The render tier and Impeccable's URL mode start the browser in `CHROME_PATH`.
mise sets it for every shell to `~/.local/bin/playwright-chromium`, which starts the newest Chromium Playwright installed in `~/.cache/ms-playwright`, and both wrappers fall back to that launcher when `CHROME_PATH` is unset.
Set `CHROME_PATH` to use another browser.

mise also sets `HALLMARK_PUPPETEER` to the render tier's folder, so Hallmark's own sweep, `node ~/.agents/skills/hallmark/scripts/sloplint.mjs <files> --render`, runs the same pinned render tier as `hallmark-sloplint`.

## On a page

Run both from the page's folder, naming its HTML and every stylesheet:

```bash
hallmark-sloplint index.html styles.css --genre editorial              # static tier
hallmark-sloplint index.html styles.css --genre editorial --render     # adds the render tier
impeccable-detect index.html styles.css                                # file mode
impeccable-detect --viewport 1280x800 http://127.0.0.1:PORT/index.html # a served page
impeccable-detect --viewport 390x844 http://127.0.0.1:PORT/index.html
```

`--genre` is the page's Hallmark genre (`editorial`, `modern-minimal`, `playful` or `atmospheric`), from the stamp on the first line of its CSS.
The render tier writes its screenshots to `.hallmark/shots` in the current folder, so run it from a scratch copy when the page's folder must stay unchanged.

Exit codes: `hallmark-sloplint` exits 1 on any FAIL and 0 otherwise; `impeccable-detect` exits 2 when it finds an anti-pattern and 0 when it finds none.
In file mode `detect` only matches patterns in CSS, and says so; scan the served page for its full check.

## Telemetry and network

`impeccable-detect` always sets `DO_NOT_TRACK=1`, Impeccable's documented switch, and runs no verb but `detect`.
`detect` itself sent nothing to impeccable.style in a run with no outside network and every request logged.
Chromium, started by either checker, still makes its own requests to Google (updates, autofill) and loads the page's web fonts.

## Updating on purpose

- Hallmark: `scripts/vendor-skill hallmark <commit-sha>` in the dotfiles repo, then read the diff of `agents/.agents/skills/hallmark` before committing.
- puppeteer-core: change the version in `package.json` here, run `npm install --package-lock-only --ignore-scripts`, commit both files, then `hallmark-sloplint --install`.
- Impeccable: while the trial skill is vendored, `scripts/vendor-skill impeccable <commit-sha>` moves both pins (steps in `~/.agents/frontend/README.md`, "Impeccable (trial)"), then `impeccable-detect --install`.
  Without the skill: copy `VERSION` and `engine-checksums.txt` from `.claude/skills/impeccable/scripts/` at the new commit into `impeccable/`, update `impeccable/UPSTREAM`, then `impeccable-detect --install`.
