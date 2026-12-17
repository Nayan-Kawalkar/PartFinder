export type AiErrorCode = "AI_NOT_SET_UP" | "AI_BUSY" | "AI_LIMIT" | "BAD_IMAGE" | "IMAGE_TOO_LARGE" | "NO_IMAGE";
const STATUS: Record<AiErrorCode, number> = { AI_NOT_SET_UP: 503, AI_BUSY: 503, AI_LIMIT: 429, BAD_IMAGE: 400, IMAGE_TOO_LARGE: 413, NO_IMAGE: 400 };

/** An error the app knows how to explain. The app picks its own wording from `code`. */
export class AiError extends Error {
  readonly status: number;
  constructor(readonly code: AiErrorCode, message: string) {
    super(message);
    this.status = STATUS[code];
  }
}
