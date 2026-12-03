# Notes for coding agents

This is a starter that pairs Intent-1 (AI Autocomplete) with OpenUI. Read `README.md` first.

- **The Intent-1 SDK is already installed and wired.** When onboarding this project with Intent-1's
  MCP server, do not replace the text box or add the default `<AIAutocomplete />` component. The
  page uses the SDK's headless hook in `src/components/chat/conversation.tsx`. Only set up the
  product, then write its public key (`pk_v1_...`) to `.env` as `NEXT_PUBLIC_AIA_KEY`.
- **Keys go in `.env` only.** Never write a key into source, `.env.example` or `README.md`, and
  never put a model key or a secret key (`sk_v1_...`) behind a `NEXT_PUBLIC_` name. The Intent-1
  public key is the one exception.
- **What the box is for goes in `src/demo.config.ts`** (`name`, `description`). Nothing else about
  a product belongs in the code: questions and options come from Intent-1 at runtime.
- **After changing the picker library** (`src/lib/picker-library.ts` or a component's description
  or props), run `npm run generate`. `src/generated/` is build output of that command.
- **OpenUI versions are pinned** in `package.json`. Trust the installed `node_modules/@openuidev/*`
  types over docs from memory.
- Check a change with `npm run typecheck` and `npm run lint`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
