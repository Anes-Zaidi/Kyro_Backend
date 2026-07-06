import { ZodError } from "zod";

type PostgresLikeError = {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
};

export function isPostgresError(err: unknown): err is PostgresLikeError {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    typeof (err as PostgresLikeError).code === "string"
  );
}

/** User-facing message from unknown thrown values (incl. Supabase PostgrestError). */
export function errorMessage(err: unknown, fallback = "Planning failed."): string {
  if (err instanceof Error && err.message) return err.message;
  if (isPostgresError(err) && err.message) return err.message;
  if (typeof err === "string" && err.length > 0) return err;
  return fallback;
}

export function normalizeApiError(err: unknown): {
  status: number;
  error: string;
  details?: PostgresLikeError;
} {
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return {
      status: 400,
      error: first?.message ?? "Invalid request",
    };
  }

  if (isPostgresError(err)) {
    const code = err.code ?? "";
    if (code === "23502") {
      return {
        status: 400,
        error: "A required field is missing.",
        details: err,
      };
    }
    if (code === "23503") {
      return {
        status: 400,
        error: "Referenced record not found.",
        details: err,
      };
    }
    if (code === "23505") {
      return {
        status: 409,
        error: "Record already exists.",
        details: err,
      };
    }
    return {
      status: 400,
      error: err.message ?? "Database error",
      details: err,
    };
  }

  if (err instanceof Error) {
    if (
      err.message === "Milestone not found" ||
      err.message === "Task not found" ||
      err.message === "Goal not found"
    ) {
      return { status: 404, error: err.message };
    }
    const status = (err as Error & { status?: number }).status;
    if (status === 409) {
      return { status: 409, error: err.message };
    }
    if (status === 402 || err.name === "InsufficientCreditsError") {
      return { status: 402, error: err.message };
    }
    return { status: 500, error: err.message };
  }

  return { status: 500, error: "Internal server error" };
}
