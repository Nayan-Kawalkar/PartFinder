import { readFileSync } from "node:fs";
import { createServer } from "node:http";

// A pretend Telegram for `npm run check:live`. It answers like the Bot API and remembers every call, so the checks can
// see which messages the backend sent. Start the backend with `npm run dev:fake-telegram` to point it here.
// No real token or chat is involved: these values only work against this fake.

export const FAKE_PORT = 4010;
export const FAKE_TOKEN = "100000001:check-token-not-real";
export const FAKE_SECRET = "check-secret-not-real";
export const FAKE_BOT = "PartFinderCheckBot";
/** Sending to this chat fails as if the person blocked the bot. */
export const BLOCKED_CHAT = 403403;

export interface Call { method: string; params: Record<string, unknown>; result?: { message_id: number } }

export function startFakeTelegram() {
  const calls: Call[] = [];
  let nextMessage = 1000;
  const photo = readFileSync(new URL("../tests/fixtures/stock-book.jpg", import.meta.url));
  const server = createServer(async (req, res) => {
    const reply = (status: number, body: unknown, type = "application/json") => {
      res.writeHead(status, { "Content-Type": type });
      res.end(type === "application/json" ? JSON.stringify(body) : body);
    };
    if (req.method === "GET" && req.url === `/file/bot${FAKE_TOKEN}/photos/stock-book.jpg`) return reply(200, photo, "image/jpeg");
    const m = req.url?.match(/^\/bot([^/]+)\/(\w+)$/);
    if (!m || m[1] !== FAKE_TOKEN) return reply(401, { ok: false, error_code: 401, description: "Unauthorized" });
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const params = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const call: Call = { method: m[2], params };
    calls.push(call);
    switch (call.method) {
      case "getMe":
        return reply(200, { ok: true, result: { id: 100000001, is_bot: true, username: FAKE_BOT } });
      case "sendMessage":
        if (params.chat_id === BLOCKED_CHAT) return reply(403, { ok: false, error_code: 403, description: "Forbidden: bot was blocked by the user" });
        call.result = { message_id: ++nextMessage };
        return reply(200, { ok: true, result: { ...call.result, chat: { id: params.chat_id } } });
      case "getFile":
        return reply(200, { ok: true, result: { file_id: params.file_id, file_path: "photos/stock-book.jpg", file_size: photo.length } });
      default:
        return reply(200, { ok: true, result: true });
    }
  });
  server.listen(FAKE_PORT, "127.0.0.1");
  return {
    calls,
    /** Messages sent or changed in one chat, newest last. */
    textsIn: (chat: number) => calls.filter((c) => (c.method === "sendMessage" || c.method === "editMessageText") && c.params.chat_id === chat),
    close: () => new Promise<void>((done) => server.close(() => done())),
  };
}
