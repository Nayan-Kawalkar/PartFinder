// Shared pieces for recording the demo: the browser, the two screens, taps the viewer can see, and frame capture.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

export const APP = process.env.VIDEO_APP_URL || "http://localhost:3001";
export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const OUT = path.join(HERE, "out");
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The phone is shown in a phone frame; the desktop fills a 1600 x 900 window in the video.
export const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, frame: { width: 780, height: 1688 } };
export const DESKTOP = { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, frame: { width: 1600, height: 900 } };

/** Hides the Next.js dev badge, and draws taps (and on desktop a cursor) so the viewer sees what is pressed. */
function overlay(showCursor) {
  const css = `nextjs-portal{display:none!important}
    .pf-tap{position:fixed;z-index:2147483647;pointer-events:none;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;
      background:rgba(249,115,22,.28);border:3px solid #f97316;animation:pf-tap .55s ease-out forwards}
    @keyframes pf-tap{from{transform:scale(.45);opacity:1}to{transform:scale(1.35);opacity:0}}
    .pf-cursor{position:fixed;z-index:2147483647;pointer-events:none;width:26px;height:26px;left:-40px;top:-40px;
      background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M4 2l15 11.5-6.6 1 3.9 7.3-2.7 1.4-3.9-7.4L4 21z' fill='%230f1b33' stroke='white' stroke-width='1.5' stroke-linejoin='round'/%3E%3C/svg%3E") no-repeat;}`;
  const add = () => {
    if (document.getElementById("pf-style")) return;
    const style = document.createElement("style");
    style.id = "pf-style";
    style.textContent = css;
    document.head.appendChild(style);
    if (showCursor) {
      const c = document.createElement("div");
      c.className = "pf-cursor";
      c.id = "pf-cursor";
      document.documentElement.appendChild(c);
    }
  };
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", add) : add();
  window.addEventListener("pointermove", (e) => {
    const c = document.getElementById("pf-cursor");
    if (c) { c.style.left = `${e.clientX - 3}px`; c.style.top = `${e.clientY - 2}px`; }
  }, true);
  window.addEventListener("pointerdown", (e) => {
    const d = document.createElement("div");
    d.className = "pf-tap";
    d.style.left = `${e.clientX}px`;
    d.style.top = `${e.clientY}px`;
    document.documentElement.appendChild(d);
    setTimeout(() => d.remove(), 650);
  }, true);
}

/** One browser per screen: frame capture is only sharp on a phone when the whole browser draws at 2x. */
export async function openBrowser(kind, { headless = true } = {}) {
  const scale = kind === PHONE ? ["--force-device-scale-factor=2"] : [];
  return chromium.launch({ channel: "msedge", headless, args: ["--hide-scrollbars", "--force-color-profile=srgb", ...scale] });
}

export async function openScreen(browser, kind, extra = {}) {
  const { frame, ...options } = kind;
  const context = await browser.newContext({ ...options, locale: "en-IN", timezoneId: "Asia/Kolkata", colorScheme: "light", ...extra });
  await context.addInitScript(overlay, kind === DESKTOP);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  return { context, page, kind };
}

/** Signs a screen in with the shared demo account, through the app's own demo page. */
export async function demoLogin({ page }, side) {
  await page.goto(`${APP}/demo`);
  await page.getByRole("button", { name: side === "seller" ? /I'm the seller/ : /I'm the engineer/ }).click();
  await page.waitForURL(side === "seller" ? /\/dashboard/ : (u) => new URL(u).pathname === "/");
}

/** Taps or clicks the middle of an element, moving the desktop cursor there first so the viewer can follow. */
export async function tap(screen, locator, { pause = 450 } = {}) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error(`nothing to tap: ${locator}`);
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  if (screen.kind === DESKTOP) {
    await screen.page.mouse.move(x, y, { steps: 18 });
    await sleep(200);
    await screen.page.mouse.click(x, y);
  } else {
    await screen.page.touchscreen.tap(x, y);
  }
  await sleep(pause);
}

/** Moves the desktop cursor without clicking. */
export async function point(screen, locator) {
  const box = await locator.boundingBox();
  if (box) await screen.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
}

/** Scrolls smoothly, the way a person would. */
export async function glide(screen, dy, ms = 900) {
  const steps = Math.max(1, Math.round(ms / 30));
  for (let i = 0; i < steps; i++) {
    await screen.page.mouse.wheel(0, dy / steps);
    await sleep(30);
  }
}

/** Captures every frame the page paints, with its time, so the video keeps real timing. */
export async function startFrames(screen, name) {
  const dir = path.join(OUT, "frames", name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await screen.context.newCDPSession(screen.page);
  const frames = [];
  cdp.on("Page.screencastFrame", (f) => {
    const file = `${String(frames.length).padStart(6, "0")}.jpg`;
    fs.writeFileSync(path.join(dir, file), Buffer.from(f.data, "base64"));
    frames.push({ file, t: f.metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  const { width, height } = screen.kind.frame;
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: width, maxHeight: height, everyNthFrame: 1 });
  return {
    frames,
    async stop() {
      await cdp.send("Page.stopScreencast").catch(() => {});
      fs.writeFileSync(path.join(dir, "frames.json"), JSON.stringify({ frames, stoppedAt: Date.now() / 1000 }));
    },
  };
}
