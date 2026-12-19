// Takes the README screenshots from the real app with the demo account: node screenshots.mjs
// Writes docs/screenshots/*.webp (used by README.md). It sends a real request, so run `npm run seed` in backend/ before and after.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { APP, DESKTOP, HERE, PHONE, demoLogin, glide, openBrowser, openScreen, sleep, tap } from "./lib.mjs";

const ROOT = path.join(HERE, "..");
const DIR = path.join(ROOT, "docs", "screenshots");
fs.mkdirSync(DIR, { recursive: true });
const PHOTO = path.join(ROOT, "frontend", "public", "test-photos", "1-bearing-skf-6205.jpg");
const SHEET = path.join(ROOT, "backend", "tests", "fixtures", "messy-stock.xlsx");
const BOOK = path.join(ROOT, "backend", "tests", "fixtures", "stock-book.jpg");
const MACHINE = "00000000-0000-4000-8300-000000000001"; // Injection moulding machine 2 in the demo data

async function shot(screen, name, { full = false, wait = 1300 } = {}) {
  await sleep(wait);
  const png = path.join(DIR, `${name}.png`);
  await screen.page.screenshot({ path: png, fullPage: full });
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", png, "-quality", "88", path.join(DIR, `${name}.webp`)]);
  fs.rmSync(png);
  console.log("saved", name);
}
const go = async (screen, url) => { await screen.page.goto(APP + url); await screen.page.waitForLoadState("networkidle").catch(() => {}); };

const [pb, db] = await Promise.all([openBrowser(PHONE), openBrowser(DESKTOP)]);
try {
  const guest = await openScreen(pb, PHONE);
  await go(guest, "/login");
  await shot(guest, "phone-login");
  await go(guest, "/demo");
  await shot(guest, "phone-demo");
  await guest.context.close();

  const phone = await openScreen(pb, PHONE);
  const desk = await openScreen(db, DESKTOP);
  const p = phone.page, d = desk.page;
  await Promise.all([demoLogin(phone, "engineer"), demoLogin(desk, "seller")]);
  await p.evaluate(() => localStorage.clear());

  // ---------- The engineer's main flow ----------
  await go(phone, "/");
  await p.getByRole("heading", { name: "No breakdowns right now" }).waitFor();
  await shot(phone, "phone-home");
  await p.getByRole("button", { name: "Report breakdown" }).click();
  await p.waitForURL(/\/scan/);
  await p.getByRole("button", { name: "Go back" }).click();
  await p.getByRole("heading", { name: "Machine stopped" }).waitFor();
  await shot(phone, "phone-home-stopped", { wait: 4000 });
  await p.getByRole("button", { name: "Find the part" }).click();
  await p.getByRole("heading", { name: "Which part failed?" }).waitFor();
  await shot(phone, "phone-scan");
  await p.getByRole("radio", { name: "Number" }).check({ force: true });
  await p.getByPlaceholder("6205-2RS").fill("6205");
  await shot(phone, "phone-scan-number", { wait: 2500 });
  await p.getByRole("radio", { name: "Photo" }).check({ force: true });
  await p.locator("input[type=file]").first().setInputFiles(PHOTO);
  await shot(phone, "phone-scan-photo");
  await p.getByRole("button", { name: /Identify this part/ }).click();
  await p.waitForURL(/\/confirm\//, { timeout: 60_000 });
  await shot(phone, "phone-confirm", { wait: 2000 });
  await p.getByRole("button", { name: /Confirm and find nearby/ }).click();
  await p.getByRole("heading", { name: /Exact part/ }).waitFor();
  await shot(phone, "phone-results", { wait: 2000 });
  await tap(phone, p.getByRole("switch", { name: "Show substitutes" }));
  await sleep(800);
  await p.getByText(/substitute/i).last().scrollIntoViewIfNeeded().catch(() => {});
  await glide(phone, 600, 600);
  await shot(phone, "phone-results-substitutes");
  await p.getByRole("button", { name: /Send urgent request to/ }).click();
  await shot(phone, "phone-send-sheet");
  await p.getByRole("button", { name: /Alert \d+ sellers now/ }).click();
  await p.getByRole("heading", { name: /sellers alerted/ }).waitFor();
  await shot(phone, "phone-request-waiting", { wait: 2000 });

  // ---------- The shop answers ----------
  await go(desk, "/dashboard");
  const card = d.locator("li").filter({ hasText: "6205" }).filter({ has: d.getByRole("button", { name: /^Accept$/ }) }).first();
  await card.waitFor({ timeout: 30_000 });
  await shot(desk, "desk-dashboard-new");
  await card.getByRole("button", { name: /^Accept$/ }).click();
  const eta = d.getByRole("radio", { name: /30/ }).first();
  if (await eta.count()) await eta.click();
  await shot(desk, "desk-accept");
  await d.getByRole("button", { name: "Confirm and accept" }).click();
  await d.getByText(/Order confirmed/).first().waitFor();
  await shot(desk, "desk-dashboard-won", { wait: 2000 });

  await p.getByRole("region", { name: "Accepted by" }).waitFor({ timeout: 30_000 });
  await shot(phone, "phone-request-accepted", { wait: 1500 });
  await p.getByRole("button", { name: "Part received" }).click();
  await p.getByText(/How was/).first().waitFor();
  await shot(phone, "phone-received", { wait: 1800 });

  // ---------- The engineer's other pages ----------
  for (const [url, name, full] of [["/history", "phone-history"], ["/machines", "phone-machines"], [`/machines/${MACHINE}`, "phone-machine"],
    ["/machines/new", "phone-machine-new"], ["/spares", "phone-spares"], ["/settings", "phone-settings"], ["/insights", "phone-insights"]]) {
    await go(phone, url);
    await shot(phone, name, { full, wait: 2200 });
  }

  // ---------- The shop's other pages, and the factory pages on a computer ----------
  await go(desk, "/dashboard/inventory");
  await shot(desk, "desk-inventory", { wait: 2000 });
  await go(desk, "/dashboard/import");
  await shot(desk, "desk-import");
  await d.locator("input[type=file]").first().setInputFiles(SHEET);
  await d.getByText(/Check before importing/).first().waitFor({ timeout: 60_000 });
  await shot(desk, "desk-import-sheet", { wait: 1800 });
  await go(desk, "/dashboard/import");
  await d.locator("input[type=file]").nth(1).setInputFiles(BOOK);
  await d.getByText(/Check before importing/).first().waitFor({ timeout: 60_000 });
  await shot(desk, "desk-import-photo", { wait: 1800 });
  for (const [url, name] of [["/dashboard/demand", "desk-demand"], ["/dashboard/profile", "desk-profile"], ["/", "desk-factory-home"],
    ["/insights", "desk-insights"], ["/history", "desk-history"], [`/machines/${MACHINE}`, "desk-machine"]]) {
    await go(desk, url);
    await shot(desk, name, { wait: 2500 });
  }
} finally {
  await Promise.all([pb.close(), db.close()]);
}
