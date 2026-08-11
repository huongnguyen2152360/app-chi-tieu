# Import Expense From Photo — Design

**Goal:** On the "Add" tab, let the user pick/take a photo (bank app screenshot,
Apple Pay, Grab/ShopeeFood receipt, etc.) and have it turned into a prefilled
expense entry — date, amount, category, payment method — that the user
reviews/edits before saving, through the exact same save path as typed entries.

## Why this shape

- **No new paid API required beyond what the project already has.** ChatGPT
  Plus and Claude/Gemini consumer subscriptions do not grant API access —
  each needs its own billed API key. `apps-script/Code.gs` already has a
  `GEMINI_API_KEY` script property (added for the optional text-categorization
  fallback) and Gemini's API has a free tier generous enough for personal use
  with occasional image calls. Reusing that key means zero new billing setup
  for anyone who already turned on the Gemini fallback.
- **Backend does the vision call, not the client.** Keeps the API key off the
  device (same trust model as the shared secret already does) and lets the
  backend cross-check the returned category against the real category list
  from the Sheet (`readCategories_()`), the same list already used for the
  existing `guessCategory_()` fallback.
- **Client compresses before upload.** Phone screenshots run 1-3MB; resizing
  to a max 1280px edge and re-encoding as JPEG (~quality 0.75) keeps the
  Apps Script request small and keeps Gemini's per-call image-token cost low.
- **Result feeds the existing preview/picker/save flow**, not a new one.
  `input.js` already renders a category-chip picker and a save path that
  writes through `db.add()` → `sync.push()`. The image result becomes a
  `current` object shaped exactly like `parse()`'s output (plus a `date`),
  so nothing downstream needs to know whether text or a photo produced it.

## Data flow

```
photo picked → client-side resize/compress (canvas → JPEG base64)
  → sync.parseImage(base64, mimeType)
  → POST { secret, action: 'parse_image', image, mimeType } → Code.gs
  → Gemini generateContent (vision, responseMimeType: application/json)
  → { date, amount, type, category, method, note }
  → client sets `current` from the result, source tag 'ai_image'
  → user reviews/edits (existing chip picker), presses Save
  → existing db.add()/sync.push() path, unchanged
```

## Backend contract (`apps-script/Code.gs`)

New branch in `doPost`, checked before the existing transaction-push logic:

```
body.action === 'parse_image'
  → requires GEMINI_API_KEY script property; missing key returns
    { ok:false, error:'gemini_not_configured' }
  → calls Gemini with the image + the real category names from
    readCategories_()
  → returns { ok:true, result: { date, amount, type, category, method, note } }
    or { ok:false, error:'gemini_error' } if the call/parse fails
```

`category` is clamped server-side to one of the real category names (falls
back to `'Khác'` if Gemini's answer doesn't match). `type` is clamped to
`'Chi'`/`'Thu'`. `amount` is coerced to a non-negative integer or `null`.

## Client contract (`src/data/sync.js`)

`sync.parseImage(base64, mimeType)` — same shape/conventions as `push()`/
`pull()`: reads `config.get()`, POSTs `text/plain` (no CORS preflight, same
reason `push()` does it), 5s timeout via the existing `timeoutSignal()`,
never throws. Returns `{ ok:true, result }` or
`{ ok:false, error: 'not_configured' | 'network' | 'unauthorized' |
'gemini_not_configured' | 'server' }`.

## UI (`src/ui/input.js`)

A small photo button next to the entry field opens a hidden
`<input type="file" accept="image/*" capture="environment">`. On pick:
resize/compress (new `src/ui/imageCapture.js`, browser-only — canvas/Image/
FileReader, not unit-tested, same as the rest of the DOM-wiring code in
`ui/`), show a "Reading photo…" status, call `sync.parseImage()`. On success,
populate `current` (icon looked up from the `categories` prop already passed
into `mountInput`, which comes from the same Sheet-backed list the backend
used) and render the existing picker for the user to confirm or override.
`save()` uses `current.date` when present (a photographed receipt is often
not from today) and falls back to today otherwise, exactly like it always
computed today for typed entries.

## Out of scope

- Storing the original photo (only the extracted fields are saved, matching
  the existing Sheet schema — no new column).
- OCR/parsing without Gemini (a pure client-side fallback) — the whole point
  is using the model's vision understanding; a screenshot-layout parser for
  every possible app (bank apps, Apple Pay, Grab, ShopeeFood, Momo...) would
  be far more code for far less reliability.
- Editing `SHARED_SECRET`/model config from the UI — same as everything else
  in this app, config lives in Apps Script Script Properties.
