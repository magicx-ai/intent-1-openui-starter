# Intent-1 + OpenUI starter

A chat box you can clone and run locally. It shows [Intent-1](https://ai-autocomplete.com)
(AI Autocomplete) and [OpenUI](https://www.openui.com) working together:

- **Intent-1 decides what to ask.** As the user types, it works out which details are still
  missing and offers the next question with its options.
- **A model designs each picker.** For every question, a fast model writes a small OpenUI program
  out of this app's picker library: a list, chips, stars, a slider, a stepper, a calendar or a
  time wheel.
- **A globe follows along.** It turns behind the box until the sentence names a place. Then the
  model writes a small scene for it (the place, a few spots around it, and the way there when
  `userLocation` is set) and the map flies in. Turn it off with `globe: false` in
  `src/demo.config.ts`.
- **The picks become one sentence.** Each answer lands in the box as a chip. Sending the sentence
  gets an answer drawn with OpenUI's stock chat components.

Nothing about a particular product is written into the code. The questions and options come from
your Intent-1 product, and the pickers, names, icons and answers come from the model at runtime.

## What you need

- Node 20 or newer.
- An Intent-1 account and product. The setup below creates both.
- A model key. The default is a free [Google AI Studio key](https://aistudio.google.com/apikey).
  Any OpenAI-compatible provider works too (see `.env.example`).

## Setup

### 1. Install

```bash
git clone https://github.com/magicx-ai/intent-1-openui-starter.git
cd intent-1-openui-starter
npm install
cp .env.example .env
```

### 2. Create your Intent-1 product and key

The quickest way is to let your coding agent do it through Intent-1's MCP server. It signs you in,
sets up a product through a conversation with Intent-1's onboarding agent, and hands back a public
key.

**Claude Code.** Open Claude Code in this folder and paste:

```
Install Intent-1 using https://ai-autocomplete.com/agent-install.md
```

Then type the two commands it gives you. Add what the box is for to the second one:

```
/reload-plugins
/intent-1:onboard The SDK is already installed in this starter, so change no code. Set up a product for <what your search box is for>, then put its public key in .env as AIA_API_KEY.
```

No product in mind yet? See "Reproduce the travel demo" below for a ready-made instruction.

A sign-in link opens in your browser. Choose your team and approve, and the agent carries on.

**Codex.** Paste the same "Install Intent-1 using ..." line, sign in when asked, start a new session
and run `$intent-1:onboard` with the same instruction.

**Cursor or another MCP client.** Add the server by hand, sign in from the client's MCP settings,
and ask the agent to onboard this project with the same instruction:

```json
{
  "mcpServers": {
    "intent-1": { "url": "https://api.ai-autocomplete.com/api/agent-onboarding/mcp" }
  }
}
```

**No agent.** Describe your product at https://ai-autocomplete.com/edit, then create a public key
at https://ai-autocomplete.com/account/keys.

More on the plugin: https://github.com/magicx-ai/intent-1-plugin

#### Reproduce the travel demo

The live demo on ai-autocomplete.com is a travel agent. To get the same kind of product, use this
as the instruction in the onboarding command above (or as the description at
https://ai-autocomplete.com/edit):

```
The SDK is already installed in this starter, so change no code. Set up a travel agent product: one sentence that plans and books a whole trip. Ask for the destination, trip dates, travelers, budget per night, stay type, a specific place to stay, flight preferences, getting around, and things to do. Then put its public key in .env as AIA_API_KEY.
```

Then set these in `src/demo.config.ts`:

```ts
name: "Travel agent",
description: "a travel agent: one sentence that plans and books a whole trip",
userLocation: "San Francisco, CA", // your own city: the globe draws the way there from it
placeholder: "I want to visit",
```

What you get is the same questions and the globe, not a copy of the live demo. This starter draws
every question with its eight general pickers, so it has no photo cards of places, no travelers
panel and no booking screen at the end; a sent request is answered by the model instead.

### 3. Fill in the blanks

Open `.env` and set the two keys:

```bash
AIA_API_KEY=        # your product's public key, pk_v1_... (step 2 gives you this)
GOOGLE_API_KEY=     # the model key
```

For the model key, create one at https://aistudio.google.com/apikey (free, takes a minute) and
paste it in. If the agent in step 2 already wrote `AIA_API_KEY`, leave that line as it is.

Optionally open `src/demo.config.ts` and say what your box is for. One line in `description`
(for example "booking restaurant tables") makes the pickers' wording and icons fit your product.

### 4. Run

```bash
npm run dev
```

Open http://localhost:3000 and start typing. You should see a turning globe, a text box, and a
short list of options above the box as soon as your product has something to ask.

## If something is off

- **"Not connected" under the box.** `AIA_API_KEY` is empty. Set it and restart `npm run dev`.
- **"Couldn't reach AI Autocomplete" with a 401.** The key is wrong, or it is a secret key
  (`sk_v1_`). This app takes a public key (`pk_v1_`).
- **The key is restricted to allowed origins.** Requests from this app's server carry no origin.
  Set `AIA_ORIGIN` in `.env` to one of the origins the key allows.
- **Pickers are always a plain list.** `GOOGLE_API_KEY` is empty or refused. The app then draws its
  built-in template instead of asking the model. The terminal running `npm run dev` shows the
  model's error.
- **No questions appear.** Your product has nothing to ask for that sentence. Edit the product at
  https://ai-autocomplete.com/edit, or ask the onboarding agent to change it.

## How it works

```
browser                               this app's server              outside
-------                               -----------------              -------
Intent-1 SDK (headless)   ───────►   /api/aia/suggest    ───────►   Intent-1 API
                                      adds AIA_API_KEY
picker for a question     ───────►   /api/choice         ───────►   your model
OpenUI Renderer draws it  ◄───────   streams OpenUI Lang
globe scene for a place   ───────►   /api/scene          ───────►   your model
sent request              ───────►   /api/answer         ───────►   your model
```

Both keys stay on the server. The browser calls this app, plus OpenFreeMap for the globe's map
tiles (free, no key).

| File | What it does |
| --- | --- |
| `src/demo.config.ts` | The only product settings: name, description, placeholder, globe on or off. |
| `src/components/chat/conversation.tsx` | The page's logic. Runs the Intent-1 SDK hook and shows the picker for the question being asked. |
| `src/lib/picker-library.ts` | The pickers the model may choose from. |
| `src/components/picker/` | The pickers themselves. |
| `src/lib/system-prompt.ts` | The rules and examples that tell the model which picker fits which options. |
| `src/components/globe/` | The globe (`stage-map.tsx`) and the one component the model writes its scene with (`map-scene.tsx`). |
| `src/lib/scene-prompt.ts` | The rules that tell the model when a request names a place and what to put on the map. |
| `src/lib/genui/engine.ts` | Asks for each design once, caches it for the session, and falls back to a template. |
| `src/lib/generate-ui.ts` | The one model client (any OpenAI-compatible endpoint). |
| `src/app/api/` | The server routes: `aia` (Intent-1 pass-through), `choice` (pickers), `scene` (globe), `answer`, `confirm`, `labels`. |

## Make it yours

- **Change what is asked.** That lives in your Intent-1 product, not here. Edit it at
  https://ai-autocomplete.com/edit or through the onboarding agent.
- **Add a picker.** Define a component like those in `src/components/picker/`, add it to `INPUTS`
  in `src/lib/picker-library.ts`, run `npm run generate`, and add a rule and an example for it in
  `src/lib/system-prompt.ts`.
- **Change the model.** Set `PICKER_MODEL` and `ANSWER_MODEL` in `.env`, or point `MODEL_BASE_URL`
  at another provider.
- **Change the look.** Colours, radius and font are in `LOOK` at the top of
  `src/components/chat/chat-app.tsx`. The styles are in `src/app/chat.css`, and the globe's light
  look is in `src/app/stage.css`.
- **Put a picker's places on the globe.** The map can show a picker's options as pins that can be
  tapped: call `useStage.getState().show(owner, places, pick)` from your picker (`src/lib/stage.ts`).
- **Go to production.** Keep your key on the server and mint short-lived access tokens for the
  browser: https://ai-autocomplete.com/docs/react/authentication

## Commands

```bash
npm run dev        # generate the prompts, then start the dev server
npm run build      # production build
npm run generate   # rebuild src/generated/ after changing the picker library
npm run typecheck
npm run lint
```
