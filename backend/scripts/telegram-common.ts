// Shared by telegram:poll and telegram:webhook. Reads TELEGRAM_BOT_TOKEN from backend/.env.local and never prints it.

export const ALLOWED_UPDATES = ["message", "callback_query", "my_chat_member"];
export const COMMANDS = [
  { command: "start", description: "Connect this chat to your shop" },
  { command: "help", description: "What this bot does" },
  { command: "stop", description: "Turn alerts off" },
];

export function setting(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`${name} is missing in backend/.env.local.`);
    process.exit(1);
  }
  return value;
}

export async function telegram<T = unknown>(method: string, params: object = {}): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${setting("TELEGRAM_BOT_TOKEN")}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(params), signal: AbortSignal.timeout(40_000),
  });
  const data = (await res.json().catch(() => null)) as { ok: boolean; result?: T; description?: string } | null;
  if (!data?.ok) throw new Error(`Telegram said no to ${method}: ${data?.description ?? res.status}`);
  return data.result as T;
}

/** Checks the token before doing anything else, with a clear message when Telegram refuses it. */
export async function whoAmI(): Promise<string> {
  try {
    return (await telegram<{ username: string }>("getMe")).username;
  } catch (e) {
    console.error(`${e instanceof Error ? e.message : e}\nCopy the token again from BotFather (/mybots → your bot → API Token) into TELEGRAM_BOT_TOKEN in backend/.env.local.`);
    process.exit(1);
  }
}
