import { afterEach, describe, expect, it, vi } from "vitest";
import {
  transcribeAudio,
  WhisperConfigError,
  WhisperTranscriptionError,
} from "./whisper";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  vi.restoreAllMocks();
});

describe("transcribeAudio", () => {
  it("throws WhisperConfigError when no API key is configured", async () => {
    delete process.env.WHISPER_API_KEY;
    delete process.env.OPENAI_API_KEY;

    await expect(
      transcribeAudio(Buffer.from("audio"), "clip.webm", "audio/webm"),
    ).rejects.toBeInstanceOf(WhisperConfigError);
  });

  it("prefers WHISPER_API_KEY over OPENAI_API_KEY and returns trimmed text", async () => {
    process.env.WHISPER_API_KEY = "whisper-key";
    process.env.OPENAI_API_KEY = "openai-key";

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: "  call mom tomorrow  " }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const text = await transcribeAudio(
      Buffer.from("audio"),
      "clip.webm",
      "audio/webm",
    );

    expect(text).toBe("call mom tomorrow");
    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers.Authorization).toBe("Bearer whisper-key");
  });

  it("throws WhisperTranscriptionError on a non-ok response", async () => {
    process.env.OPENAI_API_KEY = "openai-key";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        text: async () => "bad audio",
      }),
    );

    await expect(
      transcribeAudio(Buffer.from("audio"), "clip.webm", "audio/webm"),
    ).rejects.toBeInstanceOf(WhisperTranscriptionError);
  });
});
