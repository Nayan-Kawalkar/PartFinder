// Draws the still parts of the video at 1920 x 1080: title cards, and for app scenes the frame with captions
// and see-through holes where the recordings go. Writes out/layers/<scene>.png and out/layers/layout.json.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import { HERE, OUT } from "./lib.mjs";

const script = JSON.parse(fs.readFileSync(path.join(HERE, "script.json"), "utf8"));
const dir = path.join(OUT, "layers");
fs.mkdirSync(dir, { recursive: true });
const icon = `data:image/png;base64,${fs.readFileSync(path.join(HERE, "..", "frontend", "public", "icon-512.png")).toString("base64")}`;
// A draft (VIDEO_DRAFT=1) uses the draft text where a scene has one, and shows scenes not filmed yet as a card.
export const DRAFT = process.env.VIDEO_DRAFT === "1";
const PENDING = DRAFT ? ["03-google"] : [];
for (const s of script.scenes) if (DRAFT && s.draft) Object.assign(s, s.draft);

// Where each recording sits. The phone screen keeps the phone's 390 x 844 shape; the desktop keeps 16:9.
const PHONE_AT = { x: 1214, y: 94, w: 412, h: 892 };
const DESK_AT = { x: 192, y: 176, w: 1536, h: 864 };
const SPLIT_PHONE = { x: 174, y: 94, w: 412, h: 892 };
const SPLIT_DESK = { x: 660, y: 330, w: 1100, h: 619 };

const ROLE = {
  "03-google": "Anyone", "04-breakdown": "Factory engineer · Orange City Plastics", "05-photo": "Factory engineer", "06-results": "Factory engineer",
  "07-send": "Factory engineer", "08-telegram": "Shop owner · Sharma Bearings", "09-accepted": "Factory engineer",
  "10-stock": "Shop owner · Sharma Bearings", "11-insights": "Factory and shop",
};

const css = `
  *{margin:0;box-sizing:border-box}
  html,body{width:1920px;height:1080px;background:transparent;font-family:Barlow,sans-serif;color:#fff;-webkit-font-smoothing:antialiased}
  .display{font-family:"Barlow Condensed",sans-serif;font-weight:600;letter-spacing:-.005em;line-height:1}
  .muted{color:#b4c0d8}
  .role{color:#fb8533;font-weight:600;font-size:28px}
  .hole{position:absolute}
  .backdrop{position:absolute;inset:0}
  .phone{border:14px solid #050a16;border-radius:58px;outline:2px solid #34466b;outline-offset:0}
  .desk{border-radius:14px;outline:2px solid #34466b}
  .card{position:absolute;inset:0;background:#101c36;display:flex;flex-direction:column;justify-content:center;padding:0 200px}
  .rule{width:96px;height:6px;background:#f97316;margin:44px 0}`;

/** The phone bezel or the window edge around a recording. */
function hole(at, kind) {
  const b = kind === "phone" ? 14 : 0;
  return `<div class="hole ${kind}" style="left:${at.x - b}px;top:${at.y - b}px;width:${at.w + 2 * b}px;height:${at.h + 2 * b}px"></div>`;
}

/** The navy background as one shape with every recording's place cut out, so several holes never cover each other. */
function backdrop(spots) {
  const cut = spots.map(([at, kind]) => {
    const b = kind === "phone" ? 14 : 0, r = kind === "phone" ? 58 : 14;
    const x = at.x - b, y = at.y - b, w = at.w + 2 * b, h = at.h + 2 * b;
    return `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 -${r},${r}h-${w - 2 * r}a${r},${r} 0 0 1 -${r},-${r}v-${h - 2 * r}a${r},${r} 0 0 1 ${r},-${r}z`;
  }).join("");
  return `<svg class="backdrop" viewBox="0 0 1920 1080"><path fill="#101c36" fill-rule="evenodd" d="M0,0H1920V1080H0z${cut}"/></svg>${spots.map(([at, kind]) => hole(at, kind)).join("")}`;
}

function page(s) {
  if (s.view === "card" || PENDING.includes(s.id)) {
    const pending = PENDING.includes(s.id) && s.view !== "card";
    const first = s.id === script.scenes[0].id, last = s.id === script.scenes.at(-1).id;
    return `<div class="card">
      ${first || last ? `<img src="${icon}" style="width:132px;height:132px;border-radius:30px;margin-bottom:48px">` : ""}
      ${pending ? `<p class="role" style="margin-bottom:20px">Not recorded yet</p>` : ""}
      <h1 class="display" style="font-size:${first || last ? 168 : 112}px">${s.title}</h1>
      <div class="rule"></div>
      <p style="font-size:46px;font-weight:500;max-width:1300px;line-height:1.25">${s.sub}</p>
      ${first ? `<p class="muted" style="font-size:30px;margin-top:80px">Vidarbha Junction Hackathon 2027 · Problem 02: The Missing Spare Part</p>` : ""}
      ${last ? `<p class="muted" style="font-size:30px;margin-top:80px">Next.js · Supabase · Gemini AI · Telegram</p>` : ""}
      ${pending ? `<p class="muted" style="font-size:30px;margin-top:80px">This scene is filmed once it works for real.</p>` : ""}
    </div>`;
  }
  const caption = (w) => `<p class="role">${ROLE[s.id] ?? ""}</p>
      <h1 class="display" style="font-size:${w}px;margin-top:14px">${s.title}</h1>
      <p class="muted" style="font-size:${Math.round(w * 0.42)}px;font-weight:500;margin-top:${Math.round(w * 0.22)}px;line-height:1.3">${s.sub}</p>`;
  if (s.view === "phone") return `${backdrop([[PHONE_AT, "phone"]])}<div style="position:absolute;left:160px;width:900px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center">${caption(92)}</div>`;
  if (s.view === "desktop") return `${backdrop([[DESK_AT, "desk"]])}<div style="position:absolute;left:192px;top:28px;right:192px;display:flex;align-items:baseline;gap:28px;flex-wrap:wrap">
      <p class="role" style="width:100%">${ROLE[s.id] ?? ""}</p><h1 class="display" style="font-size:64px">${s.title}</h1><p class="muted" style="font-size:32px;font-weight:500">${s.sub}</p></div>`;
  return `${backdrop([[SPLIT_PHONE, "phone"], [SPLIT_DESK, "desk"]])}<div style="position:absolute;left:660px;right:160px;top:96px">${caption(72)}</div>`;
}

const holes = (s) => {
  if (s.view === "card" || PENDING.includes(s.id)) return [];
  if (s.view === "phone") return [{ src: "phone", ...PHONE_AT }];
  if (s.view === "desktop") return [{ src: "desk", ...DESK_AT }];
  return [{ src: "phone", ...SPLIT_PHONE }, { src: "desk", ...SPLIT_DESK }];
};

const browser = await chromium.launch({ channel: "msedge" });
try {
  const tab = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const layout = {};
  for (const s of script.scenes) {
    await tab.setContent(`<!doctype html><html><head><link rel="preconnect" href="https://fonts.gstatic.com">
      <link href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600&family=Barlow+Condensed:wght@600&display=block" rel="stylesheet">
      <style>${css}</style></head><body>${page(s)}</body></html>`, { waitUntil: "networkidle" });
    await tab.evaluate(() => document.fonts.ready);
    await tab.screenshot({ path: path.join(dir, `${s.id}.png`), omitBackground: true });
    layout[s.id] = { card: holes(s).length === 0, holes: holes(s) };
  }
  fs.writeFileSync(path.join(dir, "layout.json"), JSON.stringify(layout, null, 1));
  console.log(`drew ${script.scenes.length} layers`);
} finally {
  await browser.close();
}
