import { HttpError } from "../http";

// The Telegram Bot API (https://core.telegram.org/bots/api). The token stays on the server and is never logged.
// TELEGRAM_API_URL points at a fake Telegram for `npm run check:live`; it is not set in real use.

const base = () => process.env.TELEGRAM_API_URL || "https://api.telegram.org";
const token = () => process.env.TELEGRAM_BOT_TOKEN ?? "";

/** True when a bot token is set. Without one, alerts are skipped and the app works as before. */
export const telegramReady = () => token() !== "";
/** "test" means the fake Telegram of the live checks. */
export const telegramMode = () => (!telegramReady() ? "off" : process.env.TELEGRAM_API_URL ? "test" : "on");

export class TelegramError extends Error {
  constructor(readonly code: number, readonly description: string) {
    super(`Telegram ${code}: ${description}`);
  }
  /** The person blocked the bot or deleted the chat: stop sending to it. */
  get gone() {
    return this.code === 403 || /chat not found|user is deactivated/i.test(this.description);
  }
}

/** Calls one Bot API method. Throws TelegramError when Telegram says no. */
export async function tg<T = unknown>(method: string, params: object = {}): Promise<T> {
  if (!telegramReady()) throw new HttpError(503, "TELEGRAM_OFF", "TELEGRAM_BOT_TOKEN is missing in backend/.env.local");
  const res = await fetch(`${base()}/bot${token()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(10_000),
  });
  const data = (await res.json().catch(() => null)) as { ok: boolean; result?: T; error_code?: number; description?: string } | null;
  if (!data?.ok) throw new TelegramError(data?.error_code ?? res.status, data?.description ?? "No answer");
  return data.result as T;
}

let username: Promise<string> | undefined;
/** The bot's @name, for the t.me link. Asked once, then kept. */
export function botUsername(): Promise<string> {
  username ??= tg<{ username: string }>("getMe").then((me) => me.username).catch((e) => { username = undefined; throw e; });
  return username;
}

/** Downloads a file a person sent, such as a photo. Refuses files larger than `maxBytes`. */
export async function downloadFile(fileId: string, maxBytes: number): Promise<Buffer> {
  const file = await tg<{ file_path?: string; file_size?: number }>("getFile", { file_id: fileId });
  if (!file.file_path || (file.file_size ?? 0) > maxBytes) throw new TelegramError(413, "File too large");
  const res = await fetch(`${base()}/file/bot${token()}/${file.file_path}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new TelegramError(res.status, "Download failed");
  const data = Buffer.from(await res.arrayBuffer());
  if (data.length > maxBytes) throw new TelegramError(413, "File too large");
  return data;
}

export interface Button { text: string; callback_data?: string; url?: string }
export type Keyboard = Button[][];
export const keyboard = (rows: Keyboard) => ({ inline_keyboard: rows });

export interface SentMessage { message_id: number; chat: { id: number } }

/** Sends a message. `false` when the person has blocked the bot, so the caller can disconnect the shop. */
export async function send(chatId: number, text: string, buttons?: Keyboard): Promise<SentMessage | false> {
  try {
    return await tg<SentMessage>("sendMessage", { chat_id: chatId, text, link_preview_options: { is_disabled: true }, ...(buttons ? { reply_markup: keyboard(buttons) } : {}) });
  } catch (e) {
    if (e instanceof TelegramError && e.gone) return false;
    throw e;
  }
}

/** Changes a message we sent. Ignores "not modified" and messages that are too old to change. */
export async function edit(chatId: number, messageId: number, text: string, buttons: Keyboard = []) {
  try {
    await tg("editMessageText", { chat_id: chatId, message_id: messageId, text, link_preview_options: { is_disabled: true }, reply_markup: keyboard(buttons) });
  } catch (e) {
    if (!(e instanceof TelegramError) || e.code !== 400) throw e;
  }
}

/** Stops the little clock on a tapped button, with an optional short note at the top of the chat. */
export const answerTap = (id: string, text?: string) => tg("answerCallbackQuery", { callback_query_id: id, ...(text ? { text } : {}) }).catch(() => undefined);
