// Assemble the final 2:00 video: frames → clips → edited scenes (EDL) → narration + music bed + ASS subtitles/chapters.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { OUT, HERE } from "./lib.mjs";

const require = createRequire(import.meta.url);
const FF = require("ffmpeg-static");
const FP = require("ffprobe-static").path;
const ff = (args, cwd = OUT) => execFileSync(FF, ["-hide_banner", "-loglevel", "error", "-y", ...args], { cwd, stdio: ["ignore", "inherit", "inherit"], maxBuffer: 1 << 26 });
const dur = (f) => Number(execFileSync(FP, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], { encoding: "utf8" }).trim());
const W = 1920, H = 1080, FPS = 30, BG = "0x050b18";
for (const d of ["clips", "scenes", "fonts"]) mkdirSync(join(OUT, d), { recursive: true });
for (const f of ["segoeui.ttf", "segoeuib.ttf", "seguisb.ttf", "CascadiaMono.ttf", "consola.ttf"]) {
  const src = "C:/Windows/Fonts/" + f;
  if (existsSync(src) && !existsSync(join(OUT, "fonts", f))) copyFileSync(src, join(OUT, "fonts", f));
}

// 1. frames → constant-rate clip
function clip(name, force) {
  const out = join(OUT, "clips", name + ".mp4");
  if (existsSync(out) && !force) return out;
  const j = JSON.parse(readFileSync(join(OUT, "frames", name + ".json"), "utf8"));
  const fr = j.frames;
  const lines = [];
  const lead = Math.max(0, fr[0].t - j.t0);
  if (lead > 0.02) lines.push(`file '${fr[0].file.replace(/\\/g, "/")}'`, `duration ${lead.toFixed(4)}`);
  fr.forEach((f, i) => {
    const next = i + 1 < fr.length ? fr[i + 1].t : j.end;
    lines.push(`file '${f.file.replace(/\\/g, "/")}'`, `duration ${Math.max(0.001, next - f.t).toFixed(4)}`);
  });
  lines.push(`file '${fr.at(-1).file.replace(/\\/g, "/")}'`);
  const list = join(OUT, "clips", name + ".txt");
  writeFileSync(list, lines.join("\n"));
  ff(["-f", "concat", "-safe", "0", "-i", list, "-vf", `fps=${FPS},scale=${W}:${H}:flags=lanczos,unsharp=5:5:0.45:3:3:0,format=yuv420p`, "-c:v", "libx264", "-preset", "medium", "-crf", "14", out]);
  console.log(`clip ${name}: ${dur(out).toFixed(2)} s`);
  return out;
}

// 2. scene = segments of clips, retimed to exactly `dur` seconds
const edl = JSON.parse(readFileSync(join(HERE, "edl.json"), "utf8"));
const forceClips = process.argv.includes("--clips");
let t = 0;
const timeline = [];
for (const sc of edl.scenes) {
  const segs = sc.segs;
  const files = [...new Set(segs.map((s) => s.clip))];
  files.forEach((c) => clip(c, forceClips));
  for (const s of segs) s.to = Math.min(s.to, dur(join(OUT, "clips", s.clip + ".mp4")) - 0.02);
  const raw = segs.reduce((a, s) => a + (s.to - s.from) / (s.speed ?? 1), 0);
  const fit = sc.fit ? raw / sc.dur : 1; // uniform extra speed so the scene fills dur exactly
  // low-memory: cut + retime each segment on its own (input seeking), then join the small pieces
  const pieces = segs.map((s, i) => {
    const p = join(OUT, "scenes", `${sc.id}.seg${i}.mp4`);
    ff(["-ss", String(s.from), "-to", String(s.to), "-i", join(OUT, "clips", s.clip + ".mp4"), "-vf",
      `setpts=(PTS-STARTPTS)/${((s.speed ?? 1) * fit).toFixed(4)},fps=${FPS}`, "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "12", p]);
    return p;
  });
  const segList = join(OUT, "scenes", sc.id + ".segs.txt");
  writeFileSync(segList, pieces.map((p) => `file '${p.replace(/\\/g, "/")}'`).join("\n"));
  const vf = `fps=${FPS},tpad=stop_mode=clone:stop_duration=${sc.dur},trim=duration=${sc.dur},setpts=PTS-STARTPTS,` +
    `fade=t=in:st=0:d=${sc.fadeIn ?? 0.35}:color=${BG},fade=t=out:st=${(sc.dur - (sc.fadeOut ?? 0.35)).toFixed(3)}:d=${sc.fadeOut ?? 0.35}:color=${BG},format=yuv420p`;
  const out = join(OUT, "scenes", sc.id + ".mp4");
  ff(["-f", "concat", "-safe", "0", "-i", segList, "-vf", vf, "-r", String(FPS), "-c:v", "libx264", "-preset", "medium", "-crf", "15", out]);
  console.log(`scene ${sc.id}: raw ${raw.toFixed(1)} s → ${sc.dur} s (x${fit.toFixed(2)})`);
  timeline.push({ ...sc, start: t, file: out });
  t += sc.dur;
}
const TOTAL = t;
console.log(`total ${TOTAL.toFixed(2)} s`);

// 3. subtitles + chapter chips (ASS)
const narr = JSON.parse(readFileSync(join(HERE, "narration.json"), "utf8"));
const ts = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = (s % 60).toFixed(2).padStart(5, "0"); return `${h}:${String(m).padStart(2, "0")}:${x}`; };
const ev = [];
for (const sc of timeline) {
  const n = narr.find((x) => x.id === (sc.narration ?? sc.id));
  if (n?.chapter) ev.push(`Dialogue: 1,${ts(sc.start + 0.25)},${ts(sc.start + sc.dur - 0.25)},Chapter,,0,0,0,,{\\fad(300,300)}${n.chapter}`);
  for (const nt of sc.notes ?? []) ev.push(`Dialogue: 2,${ts(sc.start + nt.at)},${ts(sc.start + nt.at + nt.dur)},Note,,0,0,0,,{\fad(200,250)}${nt.text}`);
  if (sc.badge) ev.push(`Dialogue: 1,${ts(sc.start + 0.25)},${ts(sc.start + sc.dur - 0.25)},Badge,,0,0,0,,{\\fad(300,300)}${sc.badge}`);
  if (!n || sc.audioAt == null) continue;
  const words = JSON.parse(readFileSync(join(OUT, "tts", n.id + ".words.json"), "utf8"));
  // chunk into subtitle lines of <= 46 chars, breaking after punctuation when possible
  const chunks = [];
  let cur = [];
  for (const w of words) {
    const text = [...cur, w].map((x) => x.w).join(" ");
    if (cur.length && text.length > 46) { chunks.push(cur); cur = []; }
    cur.push(w);
    if (/[.,:;!?]$/.test(w.w) && cur.map((x) => x.w).join(" ").length > 22) { chunks.push(cur); cur = []; }
  }
  if (cur.length) chunks.push(cur);
  // re-attach punctuation from the source text (word boundaries drop it)
  const src = n.text.split(/\s+/);
  let k = 0;
  chunks.forEach((c, i) => {
    const txt = c.map(() => src[k++] ?? "").join(" ");
    const a = sc.start + sc.audioAt + c[0].t;
    const nextStart = chunks[i + 1] ? sc.start + sc.audioAt + chunks[i + 1][0].t : Infinity;
    const e = Math.min(sc.start + sc.audioAt + c.at(-1).t + c.at(-1).d + 0.35, nextStart - 0.02);
    ev.push(`Dialogue: 0,${ts(a)},${ts(e)},Sub,,0,0,0,,${txt}`);
  });
}
const ass = `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,Segoe UI Semibold,46,&H00FFFFFF,&H00FFFFFF,&H6A170B05,&H6A170B05,0,0,0,0,100,100,0.3,0,3,16,0,2,160,160,46,1
Style: Chapter,Segoe UI,30,&H00FCD37D,&H00FFFFFF,&H30281805,&H30281805,1,0,0,0,100,100,3,0,3,12,0,7,34,34,30,1
Style: Note,Segoe UI Semibold,34,&H00FFFFFF,&H00FFFFFF,&H40A06A0E,&H40A06A0E,0,0,0,0,100,100,0.5,0,3,14,0,8,40,40,90,1
Style: Badge,Segoe UI,24,&H00E2E8F0,&H00FFFFFF,&H30281805,&H30281805,0,0,0,0,100,100,1,0,3,10,0,9,34,34,32,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${ev.join("\n")}
`;
writeFileSync(join(OUT, "subs.ass"), "\ufeff" + ass);

// 4. concat scenes + burn subtitles
const list = timeline.map((s) => `file '${s.file.replace(/\\/g, "/")}'`).join("\n");
writeFileSync(join(OUT, "scenes.txt"), list);
ff(["-f", "concat", "-safe", "0", "-i", "scenes.txt", "-vf", "ass=subs.ass:fontsdir=fonts", "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", "-r", String(FPS), "video_noaudio.mp4"]);

// 5. audio: narration at scene offsets + soft synth pad + low impact on the reveal
const aIn = [], aF = [];
let idx = 0;
for (const sc of timeline) {
  if (sc.audioAt == null) continue;
  const n = narr.find((x) => x.id === (sc.narration ?? sc.id));
  aIn.push("-i", join(OUT, "tts", n.id + ".mp3"));
  const ms = Math.round((sc.start + sc.audioAt) * 1000);
  aF.push(`[${idx}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms}[n${idx}]`);
  idx++;
}
const nN = idx;
const pad = `aevalsrc='0.5*(0.6+0.4*sin(2*PI*0.06*t))*(0.30*sin(2*PI*110*t)+0.22*sin(2*PI*164.81*t)+0.16*sin(2*PI*196*t)+0.13*sin(2*PI*261.63*t)+0.08*sin(2*PI*329.63*t+sin(2*PI*0.2*t)))':s=48000:d=${TOTAL}`;
aF.push(`${pad},lowpass=f=900,aformat=channel_layouts=stereo,volume=0.11,afade=t=in:d=2.5,afade=t=out:st=${TOTAL - 3}:d=3[pad]`);
const impacts = (edl.impacts ?? []).map((x) => {
  const sc = timeline.find((s) => s.id === x.scene);
  return sc.start + x.at;
});
impacts.forEach((at, i) => {
  aF.push(`aevalsrc='0.9*exp(-3.2*t)*(sin(2*PI*52*t)+0.5*sin(2*PI*78*t))':s=48000:d=1.6,aformat=channel_layouts=stereo,volume=0.55,adelay=${Math.round(at * 1000)}|${Math.round(at * 1000)}[i${i}]`);
});
const mixIn = [...Array(nN).keys()].map((i) => `[n${i}]`).join("") + "[pad]" + impacts.map((_, i) => `[i${i}]`).join("");
aF.push(`${mixIn}amix=inputs=${nN + 1 + impacts.length}:normalize=0:duration=longest,atrim=duration=${TOTAL},loudnorm=I=-15:TP=-1.5:LRA=9,aresample=48000[a]`);
ff([...aIn, "-filter_complex", aF.join(";"), "-map", "[a]", "-c:a", "pcm_s16le", "audio.wav"]);

// 6. mux
const final = join(OUT, "Vula_demo_2min.mp4");
ff(["-i", "video_noaudio.mp4", "-i", "audio.wav", "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", final]);
console.log(`\nFINAL ${final}  ${dur(final).toFixed(2)} s`);
