// Records the app part of the demo video: node record.mjs
// Both screens are filmed the whole time; out/timeline.json says which scene is where. build.py turns it into the video.
// It uses the real app on this PC with the shared demo account, so run `npm run seed` in backend/ before and after.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { APP, DESKTOP, HERE, OUT, PHONE, demoLogin, glide, openBrowser, openScreen, point, sleep, startFrames, tap } from "./lib.mjs";

const script = JSON.parse(fs.readFileSync(path.join(HERE, "script.json"), "utf8"));
const ROOT = path.join(HERE, "..");
const PHOTO = path.join(ROOT, "frontend", "public", "test-photos", process.env.VIDEO_PHOTO || "1-bearing-skf-6205.jpg");
const SHEET = path.join(ROOT, "backend", "tests", "fixtures", "messy-stock.xlsx");
const BOOK = path.join(ROOT, "backend", "tests", "fixtures", "stock-book.jpg");
const ONLY = process.argv.slice(2); // scene ids to record, e.g. 10-stock; all when empty

const seconds = (id) => {
  const wav = path.join(OUT, "voice", `${id}.wav`);
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", wav]).toString();
  return Number(out);
};

const [phoneBrowser, deskBrowser] = await Promise.all([openBrowser(PHONE), openBrowser(DESKTOP)]);
const phone = await openScreen(phoneBrowser, PHONE);
const desk = await openScreen(deskBrowser, DESKTOP);
const p = phone.page, d = desk.page;
const timeline = [];

async function fail(e) {
  for (const [s, name] of [[phone, "phone"], [desk, "desk"]]) {
    await s.page.screenshot({ path: path.join(OUT, `fail-${name}.png`) }).catch(() => {});
    fs.writeFileSync(path.join(OUT, `fail-${name}.txt`), `${s.page.url()}\n${await s.page.locator("body").ariaSnapshot().catch(() => "")}`);
  }
  throw e;
}

/** Runs one scene and keeps it on screen at least as long as its narration, plus a breath. */
async function scene(id, run) {
  const meta = script.scenes.find((s) => s.id === id);
  if (ONLY.length && !ONLY.includes(id)) return;
  const start = Date.now() / 1000;
  console.log(`scene ${id}...`);
  await run();
  const least = start + seconds(id) + 0.9;
  while (Date.now() / 1000 < least) await sleep(50);
  timeline.push({ id, view: meta.view, start, end: Date.now() / 1000 });
}

try {
  // ---------- Before filming: sign in, and open every page once so nothing is slow on camera ----------
  await Promise.all([demoLogin(phone, "engineer"), demoLogin(desk, "seller")]);
  const none = "00000000-0000-4000-8000-000000000000"; // opens the request and confirm pages once, so they are compiled before filming
  for (const url of ["/scan", "/results/p-6205-skf", `/request/${none}`, `/confirm/${none}`, "/machines", "/history", "/"]) { await p.goto(APP + url); await sleep(1500); }
  for (const url of ["/dashboard/import", "/insights", "/dashboard/demand", "/dashboard/profile", "/dashboard"]) { await d.goto(APP + url); await sleep(1500); }
  await p.evaluate(() => localStorage.clear());
  await p.goto(APP + "/");
  await p.getByRole("heading", { name: "No breakdowns right now" }).waitFor();
  const waiting = Number((await d.getByRole("heading", { name: /New requests \(\d+\)/ }).textContent()).match(/\d+/)[0]);
  await sleep(1500);

  const films = [await startFrames(phone, "phone"), await startFrames(desk, "desk")];
  await sleep(800);

  await scene("04-breakdown", async () => {
    await sleep(3500); // the factory, all running
    await tap(phone, p.getByRole("button", { name: "Report breakdown" }), { pause: 1200 });
    await p.waitForURL(/\/scan/);
    await tap(phone, p.getByRole("button", { name: "Go back" }));
    await p.getByRole("heading", { name: "Machine stopped" }).waitFor();
    await sleep(6000); // the meter counts
    await tap(phone, p.getByRole("button", { name: "Find the part" }));
    await p.getByRole("heading", { name: "Which part failed?" }).waitFor();
  });

  await scene("05-photo", async () => {
    await sleep(900);
    await tap(phone, p.locator("label").filter({ hasText: "Take photo" }), { pause: 300 });
    await p.locator("input[type=file]").first().setInputFiles(PHOTO);
    await sleep(1800);
    await tap(phone, p.getByRole("button", { name: /Identify this part/ }));
    await p.waitForURL(/\/confirm\//, { timeout: 60_000 });
    await sleep(3200);
  });

  await scene("06-results", async () => {
    await tap(phone, p.getByRole("button", { name: /Confirm and find nearby/ }));
    await p.waitForURL(/\/results\//);
    await p.getByRole("heading", { name: /Exact part/ }).waitFor();
    await sleep(2200);
    await glide(phone, 650, 1600);
    await sleep(1200);
    await glide(phone, -650, 900);
    await tap(phone, p.getByRole("switch", { name: "Show substitutes" }), { pause: 1200 });
    await glide(phone, 900, 2200);
    await sleep(1200);
  });

  await scene("07-send", async () => {
    await tap(phone, p.getByRole("button", { name: /Send urgent request to/ }), { pause: 1000 });
    await tap(phone, p.getByRole("button", { name: /Alert \d+ sellers now/ }));
    await p.waitForURL(/\/request\//);
    await p.getByRole("heading", { name: /sellers alerted/ }).waitFor();
    await sleep(1800);
  });

  await scene("08-telegram", async () => {
    await d.getByRole("heading", { name: `New requests (${waiting + 1})` }).waitFor({ timeout: 20_000 });
    const card = d.locator("li").filter({ hasText: "6205" }).filter({ has: d.getByRole("button", { name: /^Accept$/ }) }).first();
    await sleep(1200);
    await tap(desk, card.getByRole("button", { name: /^Accept$/ }), { pause: 1000 });
    const eta = d.getByRole("radio", { name: /30/ }).first();
    if (await eta.count()) await tap(desk, eta, { pause: 600 });
    await point(desk, d.getByRole("textbox", { name: /price/i }).or(d.getByRole("spinbutton", { name: /price/i })).first());
    await sleep(900);
    await tap(desk, d.getByRole("button", { name: "Confirm and accept" }));
    await d.getByText(/Order confirmed/).first().waitFor();
    await p.getByRole("region", { name: "Accepted by" }).waitFor({ timeout: 20_000 });
    await sleep(2500);
  });

  await scene("09-accepted", async () => {
    await sleep(2200);
    await tap(phone, p.getByRole("button", { name: "Part received" }), { pause: 1500 });
    await p.getByText(/How was/).first().waitFor();
    await sleep(1500);
    await tap(phone, p.getByRole("radio", { name: /5 out of 5/ }).or(p.getByRole("button", { name: /5 out of 5/ })).first(), { pause: 700 });
    await tap(phone, p.getByRole("button", { name: "Send rating" }));
    await p.getByText(/Thanks/).first().waitFor();
    await sleep(1500);
  });

  await scene("10-stock", async () => {
    await d.goto(`${APP}/dashboard/import`);
    await d.getByRole("heading", { name: "Import your stock sheet" }).waitFor();
    await sleep(1000);
    await point(desk, d.getByText("Choose a file").first());
    await sleep(400);
    await d.locator("input[type=file]").first().setInputFiles(SHEET);
    await d.getByText(/Check before importing/).first().waitFor({ timeout: 60_000 });
    await sleep(2000);
    await glide(desk, 500, 1500);
    await sleep(1200);
    await d.goto(`${APP}/dashboard/import`);
    await d.getByRole("heading", { name: "Import your stock sheet" }).waitFor();
    await point(desk, d.getByText("Photo of a stock book page").first());
    await sleep(400);
    await d.locator("input[type=file]").nth(1).setInputFiles(BOOK);
    await d.getByText(/Check before importing/).first().waitFor({ timeout: 60_000 });
    await sleep(2000);
    await glide(desk, 400, 1200);
    await sleep(800);
  });

  await scene("11-insights", async () => {
    await d.goto(`${APP}/insights`);
    await d.getByRole("heading", { name: /Downtime and shortages/ }).waitFor();
    await sleep(2500);
    await glide(desk, 600, 1800);
    await sleep(1800);
    await d.goto(`${APP}/dashboard/demand`);
    await d.getByRole("heading", { name: /Demand nearby/ }).waitFor();
    await sleep(2500);
  });

  await sleep(500);
  for (const f of films) await f.stop();
  fs.writeFileSync(path.join(OUT, "timeline.json"), JSON.stringify(timeline, null, 1));
  console.log(`recorded ${timeline.length} scenes: ${timeline.map((s) => `${s.id} ${(s.end - s.start).toFixed(1)} s`).join(", ")}`);
} catch (e) {
  await fail(e);
} finally {
  await Promise.all([phoneBrowser.close(), deskBrowser.close()]);
}
