// Shared recording helpers: system Chrome via playwright-core, CDP screencast → JPEG frames with timestamps,
// a visible fake cursor with click ripples, smooth zoom and spotlight overlays.
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const HERE = dirname(fileURLToPath(import.meta.url));
export const OUT = join(HERE, "out");
export const REPO = "C:/Users/Admin/Desktop/Challenge_3_Cyber";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function env() {
  const e = {};
  for (const line of readFileSync(join(REPO, ".env"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) e[m[1]] = m[2].replace(/^"|"$/g, "");
  }
  return e;
}

const OVERLAY = () => {
  const install = () => {
    if (document.getElementById("__vcur")) return;
    const st = document.createElement("style");
    st.textContent = `
      #__vcur{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);filter:drop-shadow(0 2px 4px rgba(0,0,0,.6))}
      .__vrip{position:fixed;z-index:2147483646;pointer-events:none;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;border:3px solid #38bdf8;animation:__vr .6s ease-out forwards}
      @keyframes __vr{from{transform:scale(.4);opacity:1}to{transform:scale(4.2);opacity:0}}
      #__vspot{position:fixed;z-index:2147483645;pointer-events:none;border:3px solid #38bdf8;border-radius:14px;box-shadow:0 0 0 9999px rgba(2,6,23,.55),0 0 28px rgba(56,189,248,.65);transition:all .6s cubic-bezier(.2,.8,.2,1);opacity:0}
      html.__vz body{transition:transform 1s cubic-bezier(.25,.8,.25,1)}
      ::-webkit-scrollbar{display:none}`;
    document.documentElement.appendChild(st);
    const c = document.createElement("div");
    c.id = "__vcur";
    c.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2l15 11.5-6.6.9 3.9 7.3-2.9 1.5-3.9-7.4L4 20z" fill="#fff" stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
    document.documentElement.appendChild(c);
    const sp = document.createElement("div");
    sp.id = "__vspot";
    document.documentElement.appendChild(sp);
    const pos = JSON.parse(sessionStorage.getItem("__vpos") || "[960,540]");
    c.style.transform = `translate(${pos[0]}px,${pos[1]}px)`;
    addEventListener("mousemove", (e) => {
      c.style.transform = `translate(${e.clientX - 3}px,${e.clientY - 2}px)`;
      sessionStorage.setItem("__vpos", JSON.stringify([e.clientX - 3, e.clientY - 2]));
    }, true);
    addEventListener("mousedown", (e) => {
      const r = document.createElement("div");
      r.className = "__vrip";
      r.style.left = e.clientX + "px";
      r.style.top = e.clientY + "px";
      document.documentElement.appendChild(r);
      setTimeout(() => r.remove(), 700);
    }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", install);
  else install();
  window.__v = {
    spot(el, pad = 10) {
      const sp = document.getElementById("__vspot");
      if (!el) { sp.style.opacity = "0"; return; }
      const r = el.getBoundingClientRect();
      Object.assign(sp.style, { left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + 2 * pad + "px", height: r.height + 2 * pad + "px", opacity: "1" });
    },
    zoom(el, s) {
      document.documentElement.classList.add("__vz");
      const b = document.body;
      if (!el) { b.style.transform = ""; return; }
      const r = el.getBoundingClientRect();
      b.style.transformOrigin = `${r.left + r.width / 2 + scrollX}px ${r.top + r.height / 2 + scrollY}px`;
      b.style.transform = `scale(${s})`;
    },
  };
};

export async function launch() {
  const browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
    args: ["--hide-scrollbars", "--force-color-profile=srgb", "--allow-file-access-from-files"],
  });
  const context = await browser.newContext({ viewport: { width: 1536, height: 864 }, deviceScaleFactor: 1.25, colorScheme: "dark" });
  await context.addInitScript(OVERLAY);
  const page = await context.newPage();
  return { browser, context, page };
}

export class Recorder {
  constructor(page) { this.page = page; }
  async _startCast() {
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.cdp.on("Page.screencastFrame", (f) => {
      const file = join(this.dir, String(this.frames.length).padStart(5, "0") + ".jpg");
      writeFileSync(file, Buffer.from(f.data, "base64"));
      this.frames.push({ file, t: f.metadata.timestamp });
      this.cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
    });
    await this.cdp.send("Page.startScreencast", { format: "jpeg", quality: 93, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  }
  async start(name) {
    this.name = name;
    this.dir = join(OUT, "frames", name);
    rmSync(this.dir, { recursive: true, force: true });
    mkdirSync(this.dir, { recursive: true });
    this.frames = [];
    this.marks = [];
    this.t0 = Date.now() / 1000;
    await this._startCast();
    await this.nudge();
  }
  /** Force a repaint so the screencast emits a frame now. */
  async nudge() {
    await this.page.evaluate(() => { const d = document.createElement("div"); d.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:.01;z-index:1"; document.documentElement.appendChild(d); requestAnimationFrame(() => requestAnimationFrame(() => d.remove())); }).catch(() => {});
  }
  mark(label) { this.marks.push({ label, t: Date.now() / 1000 }); console.log(`  [${this.name}] ${label} @ ${(Date.now() / 1000 - this.t0).toFixed(1)}s`); }
  async goto(url, opts = {}) {
    await this.cdp.send("Page.stopScreencast").catch(() => {});
    await this.cdp.detach().catch(() => {});
    await this.page.goto(url, { waitUntil: "load", ...opts });
    await this._startCast();
    await this.nudge();
  }
  async hold(ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) { await this.nudge(); await sleep(250); }
  }
  async stop() {
    await this.nudge();
    await sleep(300);
    await this.cdp.send("Page.stopScreencast").catch(() => {});
    await this.cdp.detach().catch(() => {});
    const end = Date.now() / 1000;
    writeFileSync(join(OUT, "frames", this.name + ".json"), JSON.stringify({ frames: this.frames, t0: this.t0, end, marks: this.marks }, null, 1));
    console.log(`  [${this.name}] ${this.frames.length} frames, ${(end - this.t0).toFixed(1)} s`);
  }
}

/** Glide the fake cursor to an element (or point) and click it. */
export async function glide(page, target, { click = true, steps = 28, offset } = {}) {
  let x, y;
  if (typeof target === "string" || target?.boundingBox) {
    const loc = typeof target === "string" ? page.locator(target).first() : target;
    await loc.scrollIntoViewIfNeeded().catch(() => {});
    const b = await loc.boundingBox();
    x = b.x + (offset?.[0] ?? b.width / 2);
    y = b.y + (offset?.[1] ?? b.height / 2);
  } else [x, y] = target;
  await page.mouse.move(x, y, { steps });
  await sleep(180);
  if (click) { await page.mouse.down(); await sleep(90); await page.mouse.up(); }
}
