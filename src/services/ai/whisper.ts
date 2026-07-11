const OPENAI_TRANSCRIPTIONS_URL =
  "https://api.openai.com/v1/audio/transcriptions";

function whisperApiKey(): string | null {
  return process.env.WHISPER_API_KEY ?? process.env.OPENAI_API_KEY ?? null;
}

function whisperModel(): string {
  return process.env.WHISPER_MODEL ?? "whisper-1";
}

export class WhisperConfigError extends Error {
  status = 502;
}

export class WhisperTranscriptionError extends Error {
  status = 502;
}

/**
 * Transcribes recorded audio via OpenAI's Whisper API. Used as the Safari /
 * Firefox dictation fallback when the browser has no Web Speech API.
 */
export async function transcribeAudio(
  audio: Buffer,
  filename: string,
  mimeType: string,
): Promise<string> {
  const apiKey = whisperApiKey();
  if (!apiKey) {
    throw new WhisperConfigError(
      "Dictation is not configured on the server.",
    );
  }

  const form = new FormData();
  const bytes = Uint8Array.from(audio);
  form.append("file", new Blob([bytes], { type: mimeType }), filename);
  form.append("model", whisperModel());

  const response = await fetch(OPENAI_TRANSCRIPTIONS_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new WhisperTranscriptionError(
      text || "Transcription failed. Try again.",
    );
  }

  const data = (await response.json()) as { text?: string };
  return (data.text ?? "").trim();
}
