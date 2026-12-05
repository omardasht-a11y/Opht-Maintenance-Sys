<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Shared toolchain (machine-wide)

This machine keeps package content and agent skills in `C:\ProgramData\agent-shared`.
Treat it as the only package/skill source.

- Use **pnpm only**. Never run `npm install`, `npm ci`, `yarn`, or `bun install` here.
  A `preinstall` guard blocks npm/yarn; `pnpm install` is the supported path.
- The shared store is configured in `.npmrc` and in machine environment variables:
  - `pnpm store path` must print `C:\ProgramData\agent-shared\pnpm-store\v11`
  - `npm config get cache` must print `C:\ProgramData\agent-shared\npm-cache`
- `node_modules` stays inside the project because Node resolves from the project root.
  That is expected: pnpm **hard-links** each file from the shared store, so a reinstall
  does not download or duplicate package bytes. Do not copy `node_modules` between
  projects and do not add a shared `node_modules` symlink.
- Do not create `.agents/skills`, `.claude/skills`, or `.opencode/skills` inside this
  repository. Skills are read from `C:\ProgramData\agent-shared\skills` (machine-wide)
  or `%USERPROFILE%\.agents\skills` (junction to the same content). Ask before adding
  or changing a skill.
- If a dependency really must be installed, run `pnpm add <pkg>` from the project root
  and commit the updated `pnpm-lock.yaml` and `pnpm-workspace.yaml`.
