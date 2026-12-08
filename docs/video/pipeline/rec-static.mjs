// Record the static scenes: title/close cards and terminal replays of REAL CLI output captured in out/cli/.
import { launch, Recorder, sleep, OUT, HERE, REPO } from "./lib.mjs";
import { readFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

const only = process.argv.slice(2);
const want = (s) => !only.length || only.includes(s);
const cliOut = (n) => !existsSync(`${OUT}/cli/${n}.txt`) ? "" : readFileSync(`${OUT}/cli/${n}.txt`, "utf8").replace(/\r/g, "").replace(/\n+$/, "");
const cards = pathToFileURL(HERE + "/cards.html").href;
const term = pathToFileURL(HERE + "/terminal.html").href;
const { browser, page } = await launch();
await page.addStyleTag({ content: "" }).catch(() => {});
const rec = new Recorder(page);

async function card(name, which, ms) {
  await page.goto(`${cards}?card=${which}`);
  await page.evaluate(() => { const c = document.getElementById("__vcur"); if (c) c.style.display = "none"; });
  await rec.start(name);
  await rec.hold(ms);
  await rec.stop();
}
async function terminal(name, script) {
  await page.goto(term);
  await page.evaluate(() => { const c = document.getElementById("__vcur"); if (c) c.style.display = "none"; });
  await rec.start(name);
  await rec.hold(300);
  await page.evaluate((s) => { window.__play(s); }, script);
  await page.waitForFunction(() => window.__done === true, null, { timeout: 180_000, polling: 200 });
  await rec.hold(script.tail ?? 2500);
  await rec.stop();
}
const SCRIPTS = (await import(pathToFileURL(HERE + "/scripts.mjs").href)).default({ cliOut, REPO, existsSync, readFileSync });

if (want("s1_title")) await card("s1_title", "title", 11500);
if (want("s9_close")) await card("s9_close", "close", 10500);
for (const [name, s] of Object.entries(SCRIPTS)) if (want(name)) await terminal(name, s);
await browser.close();
console.log("done");
