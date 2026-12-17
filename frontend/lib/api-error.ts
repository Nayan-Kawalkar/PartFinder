/** An error answer from the API. `code` is for the app, for example AI_BUSY. Codes are listed in backend/ai/errors.ts. */
export class ApiError extends Error {
  constructor(readonly code: string | null, message: string) {
    super(message);
  }
}
