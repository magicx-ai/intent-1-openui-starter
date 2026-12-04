# Intent-1 + OpenUI starter

A chat box you can clone and run locally. [Intent-1](https://ai-autocomplete.com) (AI Autocomplete)
decides what to ask, and a model designs each picker with [OpenUI](https://www.openui.com).

![Two runs of the starter on a travel product: a hiking trip, then a bachelor party. Each question's places show as pins on the globe, and the map draws the way there once a place is picked](docs/demo.gif)

Two real runs on a travel agent product. The setup for this product is under
[Reproduce the travel demo](#reproduce-the-travel-demo).

1. You type a sentence.
2. Intent-1 offers the next question and its options.
3. A model draws that question as a picker: a list, chips, stars, a slider, a stepper, a calendar
   or a time wheel.
4. Your pick lands in the sentence as a chip. Repeat until done.
5. Send, and the model answers with OpenUI components. From here the box is a plain follow-up
   chat with the model; Intent-1 built the first request only. A long chat sends only its most
   recent turns.

A globe turns behind the box. Options that are real places show on it as pins you can tap, and it
flies to any place the sentence names.

No product is built into the code. Questions come from your Intent-1 product; pickers, icons and
answers come from the model. The prompts do carry a few worked examples (a table booking, a hotel
search) to show the model the format.

## Quick start

You need Node 20+, an Intent-1 public key and a model key.

```bash
git clone https://github.com/magicx-ai/intent-1-openui-starter.git
cd intent-1-openui-starter
npm install
cp .env.example .env
```

Put your two keys in `.env`:

```bash
NEXT_PUBLIC_AIA_KEY=   # Intent-1 public key, pk_v1_...
GOOGLE_API_KEY=        # model key
```

Then:

```bash
npm run dev
```

Open http://localhost:3000. You should see a turning globe, a text box, and options above the box
once your product has something to ask.

## Getting the keys

### Model key

Any model works. The default is Gemini, because the picker is drawn while you type and has to be
fast: `gemini-3.1-flash-lite` designs the pickers and `gemini-3.8-flash` writes the answers.
Create a free key at https://aistudio.google.com/apikey.

To use another model, point the starter at any provider that offers an OpenAI-style API, which
most do (OpenAI, Groq, OpenRouter, a local server such as Ollama), with the optional lines in
`.env.example`. It does not have to be an OpenAI model. A slower model still works; pickers just take
longer to appear.

### Intent-1 key

You need an Intent-1 product (what the box asks about) and its public key. Pick one way:

**With Claude Code.** Open Claude Code in this folder and paste:

```
Install Intent-1 using https://ai-autocomplete.com/agent-install.md
```

Then type these two commands, filling in what your box is for:

```
/reload-plugins
/intent-1:onboard The SDK is already installed in this starter, so change no code. Set up a product for <what your search box is for>, then put its public key in .env as NEXT_PUBLIC_AIA_KEY.
```

A sign-in link opens in your browser. Choose your team and approve.

**With Codex.** Paste the same "Install Intent-1 using ..." line, sign in, start a new session, and
run `$intent-1:onboard` with the same instruction.

**With Cursor or another MCP client.** Add this server, sign in from the client's MCP settings, and
ask the agent to onboard the project with the same instruction:

```json
{
  "mcpServers": {
    "intent-1": { "url": "https://api.ai-autocomplete.com/api/agent-onboarding/mcp" }
  }
}
```

**By hand.** Describe your product at https://ai-autocomplete.com/edit, then create a public key at
https://ai-autocomplete.com/account/keys.

Plugin details: https://github.com/magicx-ai/intent-1-plugin

## Reproduce the travel demo

The live demo on ai-autocomplete.com is a travel agent. To get a similar product, use this as your
onboarding instruction (or as the description at https://ai-autocomplete.com/edit):

```
The SDK is already installed in this starter, so change no code. Set up a travel agent product: one sentence that plans and books a whole trip. Ask for the destination, trip dates, travelers, budget per night, stay type, a specific place to stay, flight preferences, getting around, and things to do. Then put its public key in .env as NEXT_PUBLIC_AIA_KEY.
```

Then set these in `src/demo.config.ts`:

```ts
name: "Travel agent",
description: "a travel agent: one sentence that plans and books a whole trip",
userLocation: "San Francisco, CA", // your city: the globe draws the way there from it
placeholder: "I want to visit",
```

You get the same questions and the globe, not a copy of the live demo. This starter has no photo
cards, no travelers panel and no booking screen.

## Settings

Everything about your product lives in `src/demo.config.ts`. All of it is optional.

| Setting | What it does |
| --- | --- |
| `name` | Your product's name, shown in the top corner. Empty by default, which shows no title. |
| `description` | One line on what the box is for. Makes pickers fit your product. |
| `userLocation` | Your user's city. Sent to Intent-1, and the globe's starting point. |
| `globe` | `false` turns the globe off. |
| `greeting`, `placeholder` | The line over the box and the hint inside it. |
| `doneTitle` | The start of the plain confirmation line used when the model's own is slow. |

## Troubleshooting

| You see | Cause and fix |
| --- | --- |
| "Not connected" under the box | `NEXT_PUBLIC_AIA_KEY` is empty. Set it and restart `npm run dev`. |
| "Couldn't reach AI Autocomplete" with a 401 | Wrong key, or a secret key (`sk_v1_`). Use a public key (`pk_v1_`). |
| The key is refused and it is limited to certain sites | Add `http://localhost:3000` to the sites the key allows, at https://ai-autocomplete.com/account/keys. |
| Pickers are always a plain list | `GOOGLE_API_KEY` is empty (a note under the box says so) or the model call failed (a line above the list gives the provider's own error, such as an invalid key or unknown model). |
| No questions appear | Your product has nothing to ask for that sentence. Edit it at https://ai-autocomplete.com/edit. |
| The globe never moves | No model key, the model call failed (the browser console says why), the sentence is a single word, or it names no place. |
| "Couldn't answer" after Send | The model call failed. The message after it is the provider's error. |

## How it works

```
browser                        this app's server           outside
Intent-1 SDK           ─────────────────────────────►      Intent-1 API
picker for a question  ──►     /api/choice          ──►    your model
globe scene            ──►     /api/scene           ──►    your model
sent request           ──►     /api/answer          ──►    your model
```

Two smaller model calls sit beside those: `/api/labels` names and picks an icon for a detail
Intent-1 recognised in typed words, and `/api/confirm` writes the one-line confirmation on send.

Where to look:

| File | What it does |
| --- | --- |
| `src/components/chat/conversation.tsx` | The page's logic: runs the Intent-1 SDK and shows the picker for the current question. |
| `src/lib/choice-prompt.ts` | Turns an Intent-1 suggestion into the request the model gets. |
| `src/lib/genui/engine.ts` | Asks for each design once, checks it, remembers it for the session, and falls back to a built-in list. |
| `src/components/chat/generated-picker.tsx` | Draws a design with OpenUI's `Renderer` and hands the tapped answer back. |
| `src/lib/picker-library.ts` | The pickers the model may choose from. |
| `src/components/picker/` | The pickers themselves. |
| `src/lib/system-prompt.ts` | Rules that tell the model which picker fits which options. |
| `src/components/globe/` | The globe, and the one component the model writes its scene with. |
| `src/lib/generate-ui.ts` | The model client (any OpenAI-compatible endpoint). |
| `src/lib/guard.ts` | Request limits on the server routes. |
| `src/app/api/` | The server routes. |

## Security

Built to run on your own machine. Read this before deploying it anywhere public.

What it does:

- The model key stays on the server. The browser never receives it.
- The Intent-1 key is a public key, made to be used from the browser. Never use a secret key
  (`sk_v1_`) in its place.
- Server routes refuse requests from other websites, bodies over 32 KB, and more than 120 requests
  a minute per caller (`RATE_LIMIT_PER_MINUTE`).
- The model can only use the components in this app's libraries. It cannot write HTML or scripts.
- Links in an answer open only if they are `http` or `https`.

What it does not do:

- **No sign-in.** Anyone who can reach the server can spend your model key. Add authentication before deploying.
- **The rate limit is basic.** It is kept in memory, per server, and resets on restart. Use a real
  limiter in production.
- **What users type leaves the machine.** It goes to Intent-1 and to your model provider. The
  browser also loads map tiles from OpenFreeMap and a font from Google Fonts.
- **Open dependency advisories.** `npm audit` reports issues inside OpenUI's own dependencies
  (`zod` 3 and `katex`) that this starter cannot update.

For production, use Intent-1's access-token flow:
https://ai-autocomplete.com/docs/react/authentication

## Make it yours

- **Change what is asked.** Edit your Intent-1 product at https://ai-autocomplete.com/edit.
- **Add a picker.** Four steps:
  1. Add a component in `src/components/picker/`, like the ones there.
  2. List it in `INPUTS` in `src/lib/picker-library.ts`.
  3. Run `npm run generate` (it also runs before every `dev` and `build`). The picker's name now
     reaches the prompts and the design check by itself.
  4. In `src/lib/system-prompt.ts`, add a rule saying which options it fits and one example, and
     raise `PROMPT_VERSION`.
- **Change the model.** Set `PICKER_MODEL` and `ANSWER_MODEL` in `.env`.
- **Change the look.** `LOOK` in `src/components/chat/chat-app.tsx`, plus `src/app/chat.css` and
  `src/app/stage.css` (the globe's look).

## License

MIT. See [LICENSE](LICENSE).

## Commands

```bash
npm run dev        # start the dev server
npm run build      # production build
npm run generate   # rebuild src/generated/ after changing a picker
npm run typecheck
npm run lint
```
