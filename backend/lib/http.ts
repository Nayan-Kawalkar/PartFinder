import { ZodError } from "zod";

/** An error the app can show. `code` is for the app, the message is for whoever reads the network tab. */
export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}
export const notFound = (what = "This") => new HttpError(404, "NOT_FOUND", `${what} was not found`);
export const badInput = (message: string) => new HttpError(400, "BAD_INPUT", message);

const fail = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status, headers: NO_STORE });
/** Answers belong to one person, so no browser or CDN may keep them. */
const NO_STORE = { "Cache-Control": "private, no-store" };

/** Wraps a route: returns JSON, and turns every error into `{ error: { code, message } }`. Details of unexpected errors stay in the log. */
export const route = <C>(handler: (request: Request, context: C) => Promise<unknown>) => async (request: Request, context: C): Promise<Response> => {
  try {
    const result = await handler(request, context);
    if (result instanceof Response) return result;
    return result === undefined ? new Response(null, { status: 204 }) : Response.json(result, { headers: NO_STORE });
  } catch (e) {
    if (e instanceof HttpError) return fail(e.status, e.code, e.message);
    if (e instanceof ZodError) return fail(400, "BAD_INPUT", e.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "));
    console.error(`[${new URL(request.url).pathname}]`, e);
    return fail(500, "SERVER_ERROR", "Something went wrong");
  }
};

export const body = (request: Request): Promise<unknown> => request.json().catch(() => { throw badInput("Send JSON"); });
export const redirect = (to: string) => new Response(null, { status: 303, headers: { Location: to, ...NO_STORE } });

/** What Next passes to a route in an `[id]` folder. */
export interface WithId { params: Promise<{ id: string }> }
