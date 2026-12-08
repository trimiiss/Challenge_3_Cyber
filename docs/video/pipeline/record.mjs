// Live recording of the real stack (Etherlink Shadownet + Supabase cloud + DCAP.Web + BCBCTI).
// Scenes: s2_capture, s3_anchor, s4_attack, s6_browser, s7_cti (the alerts page). CLI outputs saved to out/cli/.
import { launch, Recorder, glide, env, sleep, OUT, REPO } from "./lib.mjs";
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";

const E = env();
const D = "http://localhost:3000";
const G = "http://localhost:3001";
mkdirSync(OUT + "/cli", { recursive: true });
const { browser, page } = await launch();
const rec = new Recorder(page);
const spot = (loc, pad) => loc.evaluate((el, p) => window.__v.spot(el, p), pad ?? 10);
const unspot = () => page.evaluate(() => window.__v.spot(null));
const zoom = (loc, s) => loc.evaluate((el, s) => window.__v.zoom(el, s), s);
const unzoom = () => page.evaluate(() => window.__v.zoom(null));
const smooth = (loc) => loc.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
const scrollTop = () => page.evaluate(() => scrollTo({ top: 0, behavior: "smooth" }));
function cli(name, cmd, timeout = 300_000) {
  let out;
  try { out = execSync(cmd, { cwd: REPO, env: { ...process.env, FORCE_COLOR: "1" }, timeout, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); }
  catch (e) { out = (e.stdout || "") + (e.stderr || ""); }
  writeFileSync(`${OUT}/cli/${name}.txt`, out);
  console.log(`  cli ${name}: ${out.split("\n").length} lines`);
  return out;
}
const only = process.argv.slice(2);
const want = (s) => !only.length || only.includes(s);

// --- not recorded: auditor sign-in on the dashboard ---
await page.goto(D + "/");
await page.fill('input[type="password"]', E.AUDITOR_PASSWORD);
await page.click("button:has-text('Sign in')");
await page.waitForSelector("text=Events sealed", { timeout: 60_000 });

if (want("s2_capture")) {
  await page.goto(G + "/");
  await rec.start("s2_capture");
  await rec.hold(800);
  rec.mark("login");
  await glide(page, 'input[name="password"]');
  await page.keyboard.type(E.PROF_PASSWORD, { delay: 70 });
  await sleep(300);
  await glide(page, "button:has-text('Sign in')", { click: false });
  await Promise.all([page.waitForNavigation({ waitUntil: "load" }), page.mouse.down().then(() => page.mouse.up())]);
  await rec.goto(page.url());
  await rec.hold(600);
  const row = page.locator("xpath=//*[contains(text(),'CS205: Databases')]/ancestor::*[.//tr][1]//tr[contains(.,'Driton Shala')]");
  await smooth(row);
  await rec.hold(1400);
  rec.mark("row");
  await spot(row, 6);
  await rec.hold(700);
  await glide(page, row.locator("select"));
  await row.locator("select").selectOption("6");
  await rec.hold(400);
  await glide(page, row.locator("button.save"), { click: false });
  await unspot();
  await Promise.all([page.waitForNavigation({ waitUntil: "load" }), page.mouse.down().then(() => page.mouse.up())]);
  await rec.goto(page.url());
  const row2 = page.locator("xpath=//*[contains(text(),'CS205: Databases')]/ancestor::*[.//tr][1]//tr[contains(.,'Driton Shala')]");
  await row2.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await spot(row2, 6);
  rec.mark("saved");
  await rec.hold(1800);
  await unspot();
  // the event shows up in Vula
  await rec.goto(D + "/events");
  await page.waitForSelector("text=grade.create", { timeout: 60_000 });
  rec.mark("events");
  await rec.hold(800);
  let top = page.locator("tbody tr", { hasText: "grade.create" }).first();
  for (let i = 0; i < 30 && !(await top.isVisible().catch(() => false)); i++) await rec.hold(1000);
  await spot(top, 4);
  await rec.hold(2500);
  rec.mark("wait-seal");
  // wait until the row's badge reads "TAR vN" (fast path ~15 s + anchoring)
  for (let i = 0; i < 90; i++) {
    top = page.locator("tbody tr", { hasText: "grade 6" }).first();
    const t = await top.innerText().catch(() => "");
    if (/TAR v\d+/.test(t)) break;
    await spot(top, 4).catch(() => {});
    await rec.hold(1000);
  }
  await spot(top, 4).catch(() => {});
  rec.mark("sealed");
  await rec.hold(2500);
  await unspot();
  await rec.stop();
}

if (want("s3_anchor")) {
  await page.goto(D + "/");
  await page.waitForSelector("text=Events sealed");
  await sleep(2500);
  await rec.start("s3_anchor");
  await rec.hold(1000);
  const kpi = page.locator("div", { hasText: /^Last anchored checkpoint/ }).last().locator("xpath=ancestor::*[contains(@class,'rounded')][1]");
  await spot(kpi).catch(() => {});
  rec.mark("kpi");
  await rec.hold(2200);
  const tarCard = page.locator("xpath=//*[contains(text(),'Compellio TAR (trust anchor)')]/ancestor::*[contains(@class,'rounded')][1]");
  await smooth(tarCard);
  await rec.hold(900);
  await spot(tarCard, 6);
  rec.mark("tar");
  await rec.hold(3200);
  await unspot();
  await scrollTop();
  await glide(page, 'a:has-text("Checkpoints")');
  await page.waitForSelector("text=Checkpoints timeline", { timeout: 30_000 });
  await rec.hold(1200);
  await glide(page, 'button:has-text("last two")');
  await page.waitForSelector("text=append-only extension", { timeout: 60_000 });
  rec.mark("proof");
  await rec.hold(600);
  const ok = page.locator("text=append-only extension").first();
  await spot(ok, 8);
  await rec.hold(2500);
  await unspot();
  const link = page.locator("tbody tr").filter({ hasText: "anchored" }).first().locator("a[href*='explorer']");
  const href = await link.getAttribute("href");
  await spot(page.locator("tbody tr").filter({ hasText: "anchored" }).first(), 4);
  await glide(page, link, { click: true });
  await rec.hold(500);
  rec.mark("explorer");
  await rec.goto(href, { timeout: 60_000 });
  await rec.hold(5500);
  await page.mouse.wheel(0, 300);
  await rec.hold(2500);
  await rec.stop();
}

if (want("s4_attack")) {
  await page.goto(D + "/attacks");
  await page.waitForSelector("text=Change a grade", { timeout: 30_000 });
  await sleep(1500);
  await rec.start("s4_attack");
  await rec.hold(800);
  const card2 = page.locator("xpath=//*[text()='Change a grade and rewrite its audit record']/ancestor::*[contains(@class,'rounded')][1]");
  await spot(card2, 6);
  await rec.hold(1800);
  const btn = page.locator("button", { hasText: "Run attack 2" }).first();
  await glide(page, btn);
  await unspot();
  rec.mark("attack2");
  await page.waitForSelector("text=detected it", { timeout: 180_000 });
  rec.mark("attack2-result");
  const res = page.locator("div.bg-panel-2", { hasText: "☠ done" }).first();
  await smooth(res);
  await rec.hold(700);
  await zoom(res, 1.3);
  await rec.hold(1200);
  await spot(res, 6);
  await rec.hold(3500);
  await unspot();
  await unzoom();
  await rec.hold(900);
  await scrollTop();
  await glide(page, 'a:has-text("Overview")');
  await page.waitForSelector("text=Live tamper demo");
  await rec.hold(1200);
  const card = page.locator("xpath=//*[contains(text(),'Live tamper demo')]/ancestor::*[contains(@class,'rounded')][1]");
  await glide(page, 'button:has-text("Verify now")');
  rec.mark("verify");
  await page.waitForFunction(() => [...document.querySelectorAll("div")].some((d) => d.textContent === "="), null, { timeout: 120_000 });
  rec.mark("equal");
  await rec.hold(2200);
  await glide(page, 'button:has-text("Edit one sealed grade row")');
  rec.mark("tamper");
  await page.waitForFunction(() => [...document.querySelectorAll("div")].some((d) => d.textContent === "≠"), null, { timeout: 180_000 });
  rec.mark("neq");
  await rec.hold(600);
  await zoom(card, 1.18);
  await rec.hold(4500);
  // wait for the Realtime alert (step 4)
  for (let i = 0; i < 60; i++) {
    const t = await card.innerText();
    if (/s after the click/.test(t)) break;
    await rec.hold(1000);
  }
  rec.mark("alert");
  await rec.hold(3000);
  await unzoom();
  await rec.hold(1200);
  const feed = page.locator("xpath=//*[contains(text(),'Alerts · live')]/ancestor::*[contains(@class,'rounded')][1]");
  await smooth(feed);
  await rec.hold(800);
  await spot(feed, 6);
  rec.mark("feed");
  await rec.hold(3500);
  await unspot();
  await rec.stop();
  writeFileSync(`${OUT}/cli/tamper-card.txt`, await card.innerText());
}

if (want("cli")) {
  const tar = readFileSync(`${REPO}/.run/log-server.log`, "utf8").match(/created TAR (urn:tar:\S+)/g)?.pop()?.split(" ").pop();
  writeFileSync(`${OUT}/cli/tar.txt`, tar ?? "");
  writeFileSync(`${OUT}/cli/log-server-tail.txt`, readFileSync(`${REPO}/.run/log-server.log`, "utf8").split("\n").slice(-60).join("\n"));
  cli("reconcile", "pnpm -s vula reconcile");
  cli("verify-log", `pnpm -s vula verify-log --tar ${tar}`);
}

if (want("s6_browser")) {
  const url = "file:///" + REPO + "/apps/web-verifier/dist/index.html#event";
  await page.goto(url);
  await sleep(1500);
  await rec.start("s6_browser");
  await rec.hold(900);
  await glide(page, "#sample-tampered");
  await rec.hold(900);
  rec.mark("loaded");
  await glide(page, "#verify-event");
  rec.mark("verify");
  await page.waitForFunction(() => document.getElementById("event-result")?.innerText.length > 40, null, { timeout: 120_000 });
  await rec.hold(800);
  const r = page.locator("#event-result");
  await smooth(r);
  await rec.hold(900);
  await spot(r, 8);
  rec.mark("result");
  await rec.hold(4000);
  await unspot();
  await rec.stop();
  writeFileSync(`${OUT}/cli/browser-result.txt`, await r.innerText());
}

if (want("s7_cti")) {
  await page.goto(D + "/alerts");
  for (let i = 0; i < 60; i++) {
    if (await page.locator("text=STIX incident · TAR").count()) break;
    await sleep(3000);
    if (i % 5 === 4) await page.reload();
  }
  await sleep(1500);
  await rec.start("s7_cti");
  await rec.hold(1200);
  const b = page.locator("text=STIX incident · TAR").first();
  const row = b.locator("xpath=ancestor::*[contains(@class,'rounded') or self::li][1]");
  await smooth(b);
  await rec.hold(700);
  await spot(row, 6).catch(() => spot(b));
  rec.mark("stix");
  await rec.hold(4000);
  await unspot();
  await rec.stop();
  cli("verify-cti", "pnpm -s vula verify-cti");
}

await browser.close();
console.log("done");
