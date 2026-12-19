import { ALLOWED_UPDATES, COMMANDS, setting, telegram, whoAmI } from "./telegram-common";

// npm run telegram:poll  (add `-- --take-over` to move the bot from the hosted app to this PC)
// Telegram cannot reach this PC, so this asks Telegram for new messages and passes each one to the local backend's
// /api/telegram, exactly as Telegram itself would. Keep `npm run dev` running in another terminal. Ctrl+C stops it.

const LOCAL = process.env.API_URL ?? "http://127.0.0.1:4000";
const secret = setting("TELEGRAM_WEBHOOK_SECRET");
const bot = await whoAmI();

const hook = await telegram<{ url: string }>("getWebhookInfo");
if (hook.url) {
  if (!process.argv.includes("--take-over")) {
    console.error(`@${bot} is set to send its messages to ${new URL(hook.url).host}. Only one place can get them.\n` +
      "Run `npm run telegram:poll -- --take-over` to move it to this PC, and `npm run telegram:webhook` afterwards to move it back.");
    process.exit(1);
  }
  await telegram("deleteWebhook");
  console.log(`Moved @${bot} from ${new URL(hook.url).host} to this PC. Run npm run telegram:webhook to move it back.`);
}
await telegram("setMyCommands", { commands: COMMANDS });

let offset = 0;
let stopping = false;
process.on("SIGINT", () => { stopping = true; console.log("\nStopping after the current wait…"); });
console.log(`Passing messages for @${bot} to ${LOCAL}/api/telegram. Ctrl+C to stop.`);

while (!stopping) {
  let updates: { update_id: number; message?: unknown; callback_query?: unknown; my_chat_member?: unknown }[] = [];
  try {
    updates = await telegram("getUpdates", { offset, timeout: 25, allowed_updates: ALLOWED_UPDATES });
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    await new Promise((r) => setTimeout(r, 3000));
    continue;
  }
  for (const u of updates) {
    offset = u.update_id + 1;
    const kind = u.callback_query ? "button tap" : u.message ? "message" : "chat change";
    try {
      const res = await fetch(`${LOCAL}/api/telegram`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": secret }, body: JSON.stringify(u),
      });
      console.log(`${new Date().toLocaleTimeString("en-IN")}  ${kind} → ${res.status}`);
    } catch {
      console.error(`${kind} could not reach ${LOCAL}. Is npm run dev running?`);
    }
  }
}
