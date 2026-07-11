import { Router } from "express";
import multer from "multer";
import { requireAuth } from "../middleware/auth";
import { aiAuthenticatedLimiter } from "../middleware/rateLimit";
import { ah } from "../lib/asyncHandler";
import { consumeCredits, InsufficientCreditsError } from "../services/credits";
import {
  transcribeAudio,
  WhisperConfigError,
  WhisperTranscriptionError,
} from "../services/ai/whisper";

export const dictationRouter = Router();
dictationRouter.use(requireAuth);
dictationRouter.use(aiAuthenticatedLimiter);

/** Matches Whisper's own upload ceiling. */
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

const ALLOWED_MIME_TYPES = new Set([
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
]);

/** Strips codec params (e.g. "audio/webm;codecs=opus" -> "audio/webm"). */
function baseMimeType(mimetype: string): string {
  return mimetype.split(";")[0]?.trim().toLowerCase() ?? mimetype;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AUDIO_BYTES },
});

dictationRouter.post(
  "/transcribe",
  ah(async (req, res, next) => {
    upload.single("audio")(req, res, (err: unknown) => {
      if (err) {
        if (
          err instanceof multer.MulterError &&
          err.code === "LIMIT_FILE_SIZE"
        ) {
          res.status(413).json({ error: "Recording is too large (25MB max)." });
          return;
        }
        next(err);
        return;
      }
      next();
    });
  }),
  ah(async (req, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "No audio file provided." });
      return;
    }
    if (!ALLOWED_MIME_TYPES.has(baseMimeType(file.mimetype))) {
      res
        .status(415)
        .json({ error: `Unsupported audio format: ${file.mimetype}` });
      return;
    }

    const userId = req.user!.id;

    try {
      await consumeCredits(userId, "dictation_transcribe");
    } catch (err) {
      if (err instanceof InsufficientCreditsError) {
        res.status(402).json({ error: err.message });
        return;
      }
      throw err;
    }

    try {
      const text = await transcribeAudio(
        file.buffer,
        file.originalname || "audio",
        file.mimetype,
      );
      res.json({ text });
    } catch (err) {
      if (err instanceof WhisperConfigError || err instanceof WhisperTranscriptionError) {
        res.status(502).json({ error: err.message });
        return;
      }
      throw err;
    }
  }),
);
