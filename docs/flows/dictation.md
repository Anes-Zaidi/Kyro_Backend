# Voice dictation

Browser speech-to-text for the Home chat (unload + companion) and onboarding
unload, with a server Whisper fallback for browsers without Web Speech.

## Approach

**Primary: Web Speech API** (`SpeechRecognition` / `webkitSpeechRecognition`) in
the browser — no network round trip beyond Google's built-in recognition
service.

**Fallback: server Whisper.** When Web Speech is unsupported (Firefox, Safari)
or fails to start, the mic button records with `MediaRecorder`, uploads the
clip, and transcribes it via OpenAI Whisper.

| Browser | Mode |
|---------|------|
| Chrome / Edge / other Chromium | `webspeech` |
| Firefox, Safari (secure context + `MediaRecorder`) | `whisper` |
| Insecure context or neither API available | `none` — type instead |

Requires a **secure context** (`https://` or `localhost`) either way.

## Frontend code

| File | Role |
|------|------|
| [`WebApp/kyro/components/app/mic-button.tsx`](../../WebApp/kyro/components/app/mic-button.tsx) | Mic button; both `webspeech` and `whisper` lifecycles |
| [`WebApp/kyro/lib/dictation-support.ts`](../../WebApp/kyro/lib/dictation-support.ts) | Detects browser + secure context; returns `mode: "webspeech" \| "whisper" \| "none"` |
| [`WebApp/kyro/lib/api/dictation.ts`](../../WebApp/kyro/lib/api/dictation.ts) | `transcribeAudio(blob, filename)` → `POST /api/dictation/transcribe` |
| Consumers | `today-chat.tsx`, `onboarding-unload-demo.tsx` |

### Web Speech lifecycle rules

1. Call `recognition.start()` **synchronously** inside the click handler (user gesture).
2. Do **not** `await getUserMedia` before `start()` — that breaks the gesture and often prevents `onstart` on Windows.
3. Prefer `webkitSpeechRecognition` when present (Chrome/Edge).
4. Show **Starting…** then **Listening…**; watchdog (~5s) if `onstart` never fires.
5. Soft silence auto-stop (~8s); optional one restart after `onend` if a session had started.
6. Pass interim (`isFinal=false`) and final transcripts to parents so text appears live.
7. Mic styles must work **outside** `.app-shell` (onboarding is not wrapped in app shell).

### Whisper lifecycle (`mode === "whisper"`)

1. Tap mic → `getUserMedia({ audio: true })` (async is fine here — there's no
   single-shot `start()` gesture requirement like Web Speech). Show **Starting…**.
2. On the stream, start `MediaRecorder` — prefer `audio/webm;codecs=opus`, then
   `audio/webm`, then `audio/mp4` (Safari) via `MediaRecorder.isTypeSupported`.
   Show **Listening…** (recording, no interim text — only a final transcript).
3. Tap again → `recorder.stop()` → assemble the collected chunks into a `Blob`
   → **Transcribing…** → `transcribeAudio(blob, filename)`.
4. On success: `onTranscript(text, true)`. On failure: error hint under the
   button (blocked mic, unsupported format, network, insufficient credits).
5. Stop all `MediaStream` tracks after `recorder.onstop` fires (and on unmount)
   so the browser mic indicator turns off.

### Unsupported browsers / contexts

`mode === "none"` disables the button and shows a message from
`getDictationSupport()`. Typing in the composer always works.

## Backend: `POST /api/dictation/transcribe`

[`Backend/src/routes/dictation.ts`](../../Backend/src/routes/dictation.ts)

- Auth: `requireAuth`. Rate limit: `aiAuthenticatedLimiter`.
- Body: multipart `audio` file (webm/ogg/mp4/mpeg/wav), max **25MB** (multer
  memory storage, matches Whisper's own limit).
- Charges 1 AI credit via `consumeCredits(userId, "dictation_transcribe")`
  **before** calling OpenAI — same credit pool as other AI actions.
- Forwards to `https://api.openai.com/v1/audio/transcriptions` with model
  `whisper-1` (or `WHISPER_MODEL`) via
  [`Backend/src/services/ai/whisper.ts`](../../Backend/src/services/ai/whisper.ts).
- Errors: `400` no file, `415` unsupported mime, `413` file too large, `402`
  insufficient credits, `502` Whisper request/config failure.
- Response: `{ text: string }`.

### Env vars

| Variable | Required | Description |
|----------|----------|--------------|
| `WHISPER_API_KEY` | For this feature | OpenAI key for `audio/transcriptions`. Falls back to `OPENAI_API_KEY` so the OpenRouter chat key can stay separate. |
| `WHISPER_MODEL` | No | Default `whisper-1`. |

Document these in `Backend/.env` — never commit real values.

## Manual checks

- Chrome/Edge on localhost: allow mic, see Listening…, interim + final text in Home chat / onboarding unload.
- Firefox/Safari: mic button records (Listening… → Transcribing…) and the transcript lands in the composer; no Web Speech errors shown.
- Revoke mic permission mid-flow: clear error hint, button returns to idle, typing still works.

