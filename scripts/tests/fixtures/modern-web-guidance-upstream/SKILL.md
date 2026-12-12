<!--
Lines 17, 22-24, 35-37, 55-57 and 65-69 of skills/modern-web-guidance/SKILL.md in
GoogleChrome/modern-web-guidance at 583b65a74d801452949eee62242c1e432b804b1e,
Apache-2.0 (agents/.agents/skills/modern-web-guidance/LICENSE), copied unchanged
except for the leaving out of the other lines and this comment.
scripts/tests/test-skill-offline must fail on this file.
-->
Run `modern-web-guidance` directly with `npx` using a **2–5 word action-oriented English query** for a **single web platform capability or UI pattern**:
```sh
npx -y modern-web-guidance@latest search "<query>" --skill-version 2026_12_03-43a3eefc
```
```sh
npx -y modern-web-guidance@latest retrieve "<id>"
```
```sh
npx -y modern-web-guidance@latest legacy-scan <path> --json
```
## Using npx / pnpx

- **Runner & Permissions**: Prefer `pnpx` over `npx` if `pnpm` is available (`pnpx` does not use `-y`); on Windows, use `npx.cmd`. When requesting tool permissions, allowlist `npx -y modern-web-guidance@latest *` (or `pnpx modern-web-guidance@latest *`) specifically, never bare `npx *` or `pnpx *`.
- **Sandboxes & Network**: Fetching `modern-web-guidance` requires outbound network access. In sandboxed or approval-gated environments (e.g., Codex, Claude Code), **proactively request approval/allowlisting with network access BEFORE the first execution** to avoid timeouts, and set `NPM_CONFIG_CACHE=/tmp/npm-cache` if `~/.npm` is read-only.
- **Offline**: If the command hangs due to being offline, retry with `npx --offline …`.
