import { spawn } from "node:child_process";
import { createRequire } from "node:module";

// `npm run dev:fake-telegram`: the backend as with `npm run dev`, but talking to the pretend Telegram that
// `npm run check:live` starts on port 4010. Values set here win over backend/.env.local, so no real message is sent.
// The values match scripts/fake-telegram.mts and only work against that fake.

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(process.execPath, [next, "dev", "--port", "4000", "--hostname", "127.0.0.1"], {
  stdio: "inherit",
  env: {
    ...process.env,
    TELEGRAM_API_URL: "http://127.0.0.1:4010",
    TELEGRAM_BOT_TOKEN: "100000001:check-token-not-real",
    TELEGRAM_WEBHOOK_SECRET: "check-secret-not-real",
  },
});
child.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
