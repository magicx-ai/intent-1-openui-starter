# Notes for coding agents

This is a starter that pairs Intent-1 (AI Autocomplete) with OpenUI. Read `README.md` first.

- **The Intent-1 SDK is already installed and wired.** When onboarding this project with Intent-1's
  MCP server, do not replace the text box or add the default `<AIAutocomplete />` component. The
  page uses the SDK's headless hook in `src/components/chat/conversation.tsx`. Only set up the
  product, then write its public key (`pk_v1_...`) to `.env` as `AIA_API_KEY`.
- **Keys go in `.env` only.** Never write a key into source, `.env.example` or `README.md`, and
  never put one behind a `NEXT_PUBLIC_` name.
- **What the box is for goes in `src/demo.config.ts`** (`name`, `description`). Nothing else about
  a product belongs in the code: questions and options come from Intent-1 at runtime.
- **After changing the picker library** (`src/lib/picker-library.ts` or a component's description
  or props), run `npm run generate`. `src/generated/` is build output of that command.
- **OpenUI versions are pinned** in `package.json`. Trust the installed `node_modules/@openuidev/*`
  types over docs from memory.
- Check a change with `npm run typecheck` and `npm run lint`.
