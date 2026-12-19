import { ALLOWED_UPDATES, COMMANDS, setting, telegram, whoAmI } from "./telegram-common";

// npm run telegram:webhook                 points the bot at APP_URL/api/telegram (the hosted app)
// npm run telegram:webhook -- https://...  points it at another public address
// npm run telegram:webhook -- --off        stops it, for npm run telegram:poll
// The hosted backend must have the same TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET as backend/.env.local.

const bot = await whoAmI();
if (process.argv.includes("--off")) {
  await telegram("deleteWebhook");
  console.log(`@${bot} no longer sends messages to a web address. npm run telegram:poll can pick them up now.`);
  process.exit(0);
}

const base = (process.argv.slice(2).find((a) => !a.startsWith("--")) ?? setting("APP_URL")).replace(/\/$/, "");
if (!base.startsWith("https://")) {
  console.error(`Telegram only calls https addresses, and ${base} is not one. For this PC, use npm run telegram:poll instead.`);
  process.exit(1);
}
await telegram("setWebhook", { url: `${base}/api/telegram`, secret_token: setting("TELEGRAM_WEBHOOK_SECRET"), allowed_updates: ALLOWED_UPDATES, max_connections: 20 });
await telegram("setMyCommands", { commands: COMMANDS });
const info = await telegram<{ url: string; pending_update_count: number; last_error_message?: string }>("getWebhookInfo");
console.log(`@${bot} now sends its messages to ${info.url}. Waiting: ${info.pending_update_count}.${info.last_error_message ? ` Last error: ${info.last_error_message}` : ""}`);
