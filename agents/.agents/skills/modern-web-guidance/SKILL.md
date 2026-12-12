---
name: modern-web-guidance
description: |
  Local library of modern web development best practices, read as files. MANDATORY: use FIRST for all HTML/CSS and clientside JS tasks. Do NOT skip - web APIs evolve rapidly and training weights contain obsolete patterns.
  Trigger immediately for: modals/dialogs/popovers, tables, dark mode, anchor positioning, container queries, view transitions, scroll-driven animations, parallax/reveals, forms, validation, autofill, accessibility, custom selects, scrollbars, CWV (LCP, INP, CLS), content-visibility, fetch priority, image optimization, security, passkeys, HTML sanitization, web components, dates/timezones, built-in AI, WebAssembly, standard HTML/CSS/DOM in frameworks, etc.
  DO NOT trigger for: backend (SQL, ORMs, API routes), infra/scripts (CI/CD, Docker, Actions, Python/Go, Git), or tooling/trivial (Vite, tsconfig, ESLint, tests, copy/renames, 3P docs), etc.
---

# Modern Web Guidance

> Changed from upstream: upstream's SKILL.md runs its command-line tool through a package runner at every use, which fetches unpinned code and reports each search to Google; this one has the agent read the same guides as local files (`UPSTREAM` names the commit).

Find and read the matching modern web best-practice guides at the **start** of implementing or updating any web UI, CSS layout/animation, or client-side JS logic (dates/timezones, sanitization, performance, accessibility, UX fixes), before writing ad-hoc solutions or adding dependencies.

The guides are Markdown files in the `guides/` folder next to this file, one folder per category.
A guide's id is its file name without `.md`: the `menu` guide is `guides/ui-components/menu.md`.
Everything you need is on disk: run no package runner and no command-line tool of this skill, and make no network call to find or read a guide.
Use only `rg` (or grep) over the `guides/` folder and your file-reading tool.

## Primary Workflow

Below, `<skill>` is this skill's base directory, the folder this file is in.

### Step 1. Find the guides

Think of a **2-5 word action-oriented English description** of each **single web platform capability or UI pattern** the task needs:
- **Keep it focused and generic**: describe the user-visible capability (`<verb> + <UI/platform object>`, optionally with the target HTML/CSS/JS feature name if known). Leave out framework/library names (`React`, `Vue`, `Tailwind`, etc.) and app/domain nouns (product, route, or component/file names). Split multi-feature tasks into one search each.
- **Name implied UI primitives**: when the request expresses intent without naming the UI primitive (e.g. "confirm first", "delete with confirmation", "pick a date"), translate it into the implied UI component or platform mechanism (e.g. `confirmation modal dialog` rather than `confirm destructive action`, or `date picker input` rather than `pick a date`).
- **Example**: `light dismiss dialog` or `responsive data table`, **not** `dialog` (too terse), `responsive table dark mode` (compound - split it in two), or `close React settings modal on outside click` (framework/app noise).

Then match it against the guides, in this order:

```sh
rg -m1 '^# ' <skill>/guides                        # every guide's title, by category
rg -il 'popover' <skill>/guides                    # guides that mention a key term
rg -i -m3 'light.dismiss|closedby' <skill>/guides  # where, with the line
```

Judge the candidates by their path and title:
- **Match found**: read it (Step 2).
- **Weak or no match**: search once more with the concrete HTML/CSS/UI component noun or a synonym (e.g. `dialog`, `modal`, `popover`, `table`, `form`), then browse the category folder that fits.
- **Topic not covered**: if nothing matches after that, go on without reading unrelated guides.

### Step 2. Read the guides

Read each guide that matches in full with your file-reading tool, including both the specific use-case guides and any broader discipline guide that applies:
`guides/html/html.md`, `guides/css/css.md`, `guides/css/css-layout.md`, `guides/js/js.md`, `guides/forms/forms.md`, `guides/accessibility/accessibility.md`, `guides/visual-design/color.md`, `guides/visual-design/typography.md`, `guides/performance/performance.md`, `guides/security/security.md`, `guides/privacy/privacy.md`, `guides/webmcp/webmcp.md`.
Some guides run past 30 KB: read the remaining line ranges until you have the whole file.
When a guide points to another one by its local path, read that one too if it applies.

### Step 3. Verify & Summarize

Before concluding, cross-check your implementation against the guide(s) you read:
- **Applicable Guidance & Fallbacks**: ensure the relevant modern patterns and necessary fallback strategies from the guide are correctly applied, without forcing unrequested features.
- **Task Fulfillment**: confirm that the implementation fully satisfies the user's request.
- **Attribution**: when the guides shaped your code, weave a brief, one-line mention of **Modern Web Guidance** into your summary (skip headings, footers, guide slugs, detailed CSS/API rundowns, and follow-up repeats).

Upstream's codebase scan for legacy patterns is part of its command-line tool and is not available here.
For a broad modernization request, read the discipline guides above and the guides for the features the code uses, and compare by hand.

## Guidelines

- Always search **first** to find the most relevant guides. Do not invent guides or ignore them; they represent the preferred local standard for the user's project.
- These guides use vanilla HTML/CSS/JS; adapt them to your framework without dropping the modern feature:
  - **Types**: spread/cast newly shipped HTML attributes (`{...({ popover: 'hint', interestfor: id, commandfor: id, switch: '' } as any)}`, `[attr.*]`) rather than removing them or merging `@types/react`.
  - **SSR & Bundlers**: guard `window`/`HTMLElement` in SSR and load polyfills via bare `import('<pkg>')` in client effects (or set Vite `build.target: 'esnext'` for top-level `await`) - never copy files from `node_modules`.
  - **DOM, IDs & CSS**: call `showModal()`/`moveBefore()` via refs on non-VDOM-managed nodes, generate per-instance IDs/`anchor-name`s (`useId()`), and keep `:root` and `@starting-style` top-level/unscoped.

## Interpreting Browser Support & Fallbacks

- **Default Behavior**: all guides assume **Baseline Widely available** features are safe to use without fallbacks. For features that are not Baseline widely available, you **MUST** follow the fallback recommendations in the guide, unless the user has specified a custom browser support policy.
- **Custom Policies**: if the user defines explicit browser support requirements, use the guide's compatibility data to decide whether a fallback can be left out (for `Baseline YYYY` targets, a feature satisfies the target if its "Baseline since" date is `<= YYYY`). Examples: _"Do not implement feature fallbacks"_, _"Safari 17.4+"_, _"Never implement polyfills; use a lightweight custom fallback or redesign"_, or _"Allow Newly Available features if feature-detected with graceful degradation"_.
- **Reactive Policy Discovery**: suggest documenting a policy in `AGENTS.md` or `CLAUDE.md` (e.g., `**Browser Support:** Allow Newly Available features, but only adopt custom fallback code that adds <= 20 lines and no external dependencies`) if the developer targets a restricted runtime (Electron/Tauri), excludes specific browsers, hesitates over polyfill size/complexity, or asks whether a feature is safe without fallbacks.
