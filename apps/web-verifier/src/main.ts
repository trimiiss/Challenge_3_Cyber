/**
 * Vula public verifier: runs in the browser, trusts only a public chain RPC.
 * Same verification code as `vula verify-log --chain-only` (verifyLogChainOnly) and the proof-bundle check
 * (verifyProofBundle) from @vula/verifier; node:crypto is replaced by @noble primitives at build time.
 */
import { chainById, createTarReader, explorerAddressUrl, isTarId, parseTarId } from "@vula/compellio";
import { jcsSha256, type CheckpointPayload } from "@vula/core";
import { consistencyProofTrace, fromHex, toHex } from "@vula/merkle";
import {
  dataUriPayloadSource,
  dataUriProfileSource,
  prefetchingChain,
  verifyLogChainOnly,
  verifyProofBundle,
  type BundleReport,
  type ChainOnlyReport,
  type ChainSource,
  type PayloadSource,
} from "@vula/verifier";

declare global {
  interface Window {
    VULA_DEFAULT_TAR: string;
    VULA_SAMPLE_PROOF: unknown;
  }
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Tiny DOM builder: h("div.class", {attr}, ...children). */
function h(tag: string, attrs: Record<string, string | null | undefined> | null = null, ...children: (Node | string | null | undefined | false)[]): HTMLElement {
  const [name, ...classes] = tag.split(".");
  const el = document.createElement(name || "div");
  if (classes.length) el.className = classes.join(" ");
  for (const [k, v] of Object.entries(attrs ?? {})) if (v != null) el.setAttribute(k, v);
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}
const short = (s: string | null | undefined, head = 12, tail = 8) => (!s ? "—" : s.length <= head + tail + 1 ? s : `${s.slice(0, head)}…${s.slice(-tail)}`);
const mono = (s: string, title?: string) => h("code", { title: title ?? s }, s);
const link = (href: string | null, text: string) => (href ? h("a", { href, target: "_blank", rel: "noreferrer" }, text) : mono(text));

function defaultRpc(chainId: number): string {
  return chainById(chainId)?.rpcUrls.default.http[0] ?? (chainId === 42793 ? "https://node.mainnet.etherlink.com" : "");
}

/** Chain source that reads every checksum in parallel (shared @vula/verifier helper) and reports progress. */
function prefetchingChainFor(rpcUrl: string, tarId: string, onProgress: (done: number, total: number) => void) {
  const reader = createTarReader({ rpcUrl, tarId });
  const chain = prefetchingChain(reader, { concurrency: 6, onProgress });
  return { chain, reader };
}

/** Remembers every payload the verifier fetched (to draw consistency proofs afterwards). */
function recording(src: PayloadSource) {
  const seen = new Map<number, unknown>();
  const payloads: PayloadSource = {
    get name() {
      return src.name;
    },
    async getPayload(v) {
      const p = await src.getPayload(v);
      seen.set(v, p);
      return p;
    },
  };
  return { payloads, seen };
}

// ============================================================================ verify a log (TAR)
async function verifyLogUi(): Promise<void> {
  const out = $("log-result");
  const tarId = $<HTMLInputElement>("tar").value.trim();
  let rpc = $<HTMLInputElement>("rpc").value.trim();
  out.replaceChildren();
  if (!isTarId(tarId)) return void out.append(h("p.bad", null, `Not a TAR id: ${tarId || "(empty)"}. Expected urn:tar:eip155.<chain>:<address>.`));
  const { chainId, address } = parseTarId(tarId);
  if (!rpc) rpc = defaultRpc(chainId);
  if (!rpc) return void out.append(h("p.bad", null, `No public RPC known for chain ${chainId}: enter one.`));
  $<HTMLInputElement>("rpc").value = rpc;
  history.replaceState(null, "", `?tar=${encodeURIComponent(tarId)}${rpc === defaultRpc(chainId) ? "" : `&rpc=${encodeURIComponent(rpc)}`}`);

  const status = h("p.muted", null, "Connecting to the chain…");
  const bar = h("div.bar-fill");
  out.append(status, h("div.bar", null, bar));
  const btn = $<HTMLButtonElement>("verify-log");
  btn.disabled = true;
  const t0 = performance.now();
  try {
    const reader = createTarReader({ rpcUrl: rpc, tarId });
    await reader.assertChain();
    if (!(await reader.exists())) throw new Error(`no TAR contract at ${address} on chain ${chainId}`);
    const { chain } = prefetchingChainFor(rpc, tarId, (d, n) => {
      status.textContent = `Reading checksums from the chain: ${d} / ${n} TAR versions`;
      bar.style.width = `${Math.round((100 * d) / n)}%`;
    });
    const { payloads, seen } = recording(dataUriPayloadSource(reader));
    const report = await verifyLogChainOnly({
      chain,
      payloads,
      profile: dataUriProfileSource((id) => createTarReader({ rpcUrl: rpc, tarId: id })),
    });
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    const onchain = new Map<number, string>();
    for (const c of report.checkpoints) onchain.set(c.version, await chain.getChecksum(c.version).catch(() => "?"));
    out.replaceChildren(renderLogReport(report, { rpc, address, secs, payloadHost: payloads.name, seen, onchain }));
  } catch (e) {
    out.replaceChildren(h("div.verdict.bad", null, h("div.big", null, "❌ Could not verify"), h("p", null, (e as Error).message)));
  } finally {
    btn.disabled = false;
  }
}

function renderLogReport(
  r: ChainOnlyReport,
  ctx: { rpc: string; address: string; secs: string; payloadHost: string; seen: Map<number, unknown>; onchain: Map<number, string> },
): HTMLElement {
  const explorer = explorerAddressUrl(r.chainId, ctx.address);
  const chainName = chainById(r.chainId)?.name ?? `EIP-155 chain ${r.chainId}`;
  const crit = r.findings.filter((f) => f.severity === "critical");
  const verdict = r.ok
    ? h("div.verdict.ok", null,
        h("div.big", null, `✅ ${r.verifiedVersions} anchored checkpoints verified: history is append-only`),
        h("p", null, `Every TAR version read from ${chainName}: payload hash = on-chain checksum, Ed25519 signature, seq, link to the previous checkpoint and the RFC 6962 consistency proof. ${r.anchoredTreeSize.toLocaleString()} events covered, checked in your browser.`))
    : h("div.verdict.bad", null,
        h("div.big", null, `❌ Verification FAILED${r.firstBroken ? ` at TAR version ${r.firstBroken.version}` : ""}`),
        h("p", null, r.firstBroken?.reason ?? crit[0]?.message ?? "see the findings below"),
        h("ul", null, ...crit.slice(0, 6).map((f) => h("li", null, h("span.tag.bad", null, f.code), " ", f.message))));

  const facts = h("dl.facts", null,
    ...fact("TAR", h("span", null, mono(r.tarId), " ", explorer ? link(explorer, "explorer ↗") : null)),
    ...fact("Chain RPC (the only trusted input)", mono(ctx.rpc)),
    ...fact("Payloads (untrusted, re-hashed)", mono(short(ctx.payloadHost, 40, 20), ctx.payloadHost)),
    ...fact("Signer key (pinned from version 0)", mono(short(r.signerPublicKey, 16, 8), r.signerPublicKey ?? "")),
    ...fact("TAR profile (@context)", r.profile ? h("span", null, r.profile.ok ? "✅ " : "❌ ", mono(short(r.profile.tarId, 30, 8), r.profile.tarId)) : "—"),
    ...fact("Events anchored", r.anchoredTreeSize.toLocaleString()),
  );

  const rows = [...r.checkpoints].reverse();
  const detail = h("div.detail");
  const table = h("table", null,
    h("thead", null, h("tr", null, ...["TAR version", "Events", "New", "Root hash", "On-chain checksum", "Issued", "Checks", ""].map((t) => h("th", null, t)))),
    h("tbody", null, ...rows.map((c) => {
      const p = ctx.seen.get(c.version) as CheckpointPayload | undefined;
      const failed = c.checks.filter((x) => !x.ok);
      const tr = h(`tr${c.ok ? "" : ".bad-row"}`, null,
        h("td", null, `v${c.version}`),
        h("td", null, c.treeSize?.toLocaleString() ?? "—"),
        h("td.muted", null, p ? `+${p.treeSize - p.prevTreeSize}` : ""),
        h("td", null, mono(short(c.rootHash, 10, 6), c.rootHash)),
        h("td", null, mono(short(ctx.onchain.get(c.version), 12, 6), ctx.onchain.get(c.version))),
        h("td.muted", null, c.issuedAt ? new Date(c.issuedAt).toLocaleString() : ""),
        h("td", { title: c.checks.map((x) => `${x.ok ? "✅" : "❌"} ${x.name}${x.detail ? ` (${x.detail})` : ""}`).join("\n") },
          c.ok ? `✅ ${c.checks.length}` : `❌ ${failed.map((x) => x.name).join(", ")}`),
        h("td", null, c.version > 0 && p ? h("button.small", { "data-v": String(c.version) }, "Show append-only proof") : null),
      );
      return tr;
    })),
  );
  table.addEventListener("click", (e) => {
    const v = (e.target as HTMLElement).closest("button")?.getAttribute("data-v");
    if (!v) return;
    detail.replaceChildren(renderConsistency(Number(v), ctx));
    detail.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  // Show the newest proof right away: it is the strongest single picture of "no history rewriting".
  const newest = rows.find((c) => c.ok && c.version > 0 && ctx.seen.get(c.version));
  if (newest) detail.append(renderConsistency(newest.version, ctx));

  return h("div", null, verdict, facts, detail, h("h3", null, "Every anchored checkpoint"), h("div.scroll", null, table));
}

function fact(label: string, value: Node | string): HTMLElement[] {
  return [h("dt", null, label), h("dd", null, value)];
}

/** RFC 9162 §2.1.4: the proof inside checkpoint v that its tree extends checkpoint v-1's tree. */
function renderConsistency(v: number, ctx: { seen: Map<number, unknown>; onchain: Map<number, string> }): HTMLElement {
  const p = ctx.seen.get(v) as CheckpointPayload;
  const tr = consistencyProofTrace(p.prevTreeSize, p.treeSize, fromHex(p.prevRootHash), fromHex(p.rootHash), p.consistencyProof.map(fromHex));
  const node = (label: string, hash: string, cls: string) => h(`div.node.${cls}`, null, h("div.lbl", null, label), mono(short(hash, 14, 10), hash));
  return h("div.card", null,
    h("h3", null, `Append-only proof: TAR version ${v - 1} → ${v}`),
    h("p.muted", null,
      `Checkpoint v${v} carries an RFC 6962 consistency proof (${p.consistencyProof.length} hashes) that its tree of ${p.treeSize} events contains, unchanged, the ${p.prevTreeSize} events anchored in v${v - 1}. `,
      `Both roots are inside payloads whose SHA-256 is on-chain, and the proof itself is part of the anchored v${v} payload, so nobody can rewrite or drop an old event without breaking this check.`),
    h("div.cons", null,
      h("div.col", null,
        h("div.colhead", null, `Old tree · v${v - 1} · ${p.prevTreeSize} events`),
        node("anchored root", p.prevRootHash, "anchor"),
        h("div.muted.small", null, `on-chain checksum ${short(ctx.onchain.get(v - 1), 12, 6)}`),
        node("rebuilt from proof", tr.rebuiltOld ? toHex(tr.rebuiltOld) : "—", tr.rebuiltOld && toHex(tr.rebuiltOld) === p.prevRootHash ? "good" : "badn")),
      h("div.col.steps", null,
        h("div.colhead", null, "Proof nodes (in verification order)"),
        ...tr.steps.map((s, i) => h(`div.step.${s.role}`, null,
          h("span.k", null, s.role === "seed" ? (tr.seededWithOldRoot && i === 0 ? "start = old root" : "start") : s.role === "both" ? "old + new" : "new only"),
          mono(short(toHex(s.hash), 12, 8), toHex(s.hash)))),
        h("div.legend.muted.small", null, "old + new = shared history, hashed into both roots · new only = events appended after v" + (v - 1))),
      h("div.col", null,
        h("div.colhead", null, `New tree · v${v} · ${p.treeSize} events`),
        node("anchored root", p.rootHash, "anchor"),
        h("div.muted.small", null, `on-chain checksum ${short(ctx.onchain.get(v), 12, 6)}`),
        node("rebuilt from proof", tr.rebuiltNew ? toHex(tr.rebuiltNew) : "—", tr.rebuiltNew && toHex(tr.rebuiltNew) === p.rootHash ? "good" : "badn"))),
    h(`div.result.${tr.ok ? "ok" : "bad"}`, null, tr.ok
      ? `✅ Consistent: v${v} is an append-only extension of v${v - 1} (both rebuilt roots equal the anchored roots)`
      : `❌ Inconsistent: ${tr.reason}`),
  );
}

// ============================================================================ verify an event (proof bundle)
async function verifyEventUi(): Promise<void> {
  const out = $("event-result");
  const text = $<HTMLTextAreaElement>("bundle").value.trim();
  out.replaceChildren();
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch (e) {
    return void out.append(h("p.bad", null, `Not valid JSON: ${(e as Error).message}`));
  }
  const tarId = (input as { tarId?: unknown })?.tarId;
  if (typeof tarId !== "string" || !isTarId(tarId)) return void out.append(h("p.bad", null, "The proof has no valid tarId."));
  const chainId = parseTarId(tarId).chainId;
  const rpc = $<HTMLInputElement>("rpc").value.trim() && parseTarId($<HTMLInputElement>("tar").value.trim() || tarId).chainId === chainId
    ? $<HTMLInputElement>("rpc").value.trim()
    : defaultRpc(chainId);
  if (!rpc) return void out.append(h("p.bad", null, `No public RPC known for chain ${chainId}.`));
  const btn = $<HTMLButtonElement>("verify-event");
  btn.disabled = true;
  const status = h("p.muted", null, `Verifying against ${rpc}…`);
  out.append(status);
  try {
    const { chain, reader } = prefetchingChainFor(rpc, tarId, (d, n) => (status.textContent = `Reading checksums from the chain: ${d} / ${n}`));
    await reader.assertChain();
    const report = await verifyProofBundle(input, {
      chain,
      payloads: dataUriPayloadSource(reader),
      profile: dataUriProfileSource((id) => createTarReader({ rpcUrl: rpc, tarId: id })),
    });
    out.replaceChildren(renderBundle(report, reader.address));
  } catch (e) {
    out.replaceChildren(h("div.verdict.bad", null, h("div.big", null, "❌ Could not verify"), h("p", null, (e as Error).message)));
  } finally {
    btn.disabled = false;
  }
}

function renderBundle(r: BundleReport, address: string): HTMLElement {
  const ev = r.event;
  const verdict = h(`div.verdict.${r.ok ? "ok" : "bad"}`, null,
    h("div.big", null, r.ok ? "✅ This exact event is in the log anchored on-chain" : `❌ ${r.status === "not_included" ? "Proof FAILED: the event does not match what was sealed" : r.status.replace(/_/g, " ")}`),
    h("p", null, r.message));
  const facts = h("dl.facts", null,
    ...(ev ? fact("Event", h("span", null, `${ev.action} `, mono(ev.target ?? ""), ` at ${ev.occurredAt}`)) : []),
    ...(ev ? fact("Actor", mono(ev.actor ?? "—")) : []),
    ...fact("Leaf", r.leafIndex === null ? "—" : `#${r.leafIndex}`),
    ...fact("Leaf hash = SHA-256(0x00 ‖ JCS(event))", mono(short(r.leafHash, 16, 10), r.leafHash ?? "")),
    ...(r.anchor ? fact("Anchored in", h("span", null, `TAR version ${r.anchor.version} · ${r.anchor.treeSize} events · ${r.anchor.issuedAt} `, link(r.chainId ? explorerAddressUrl(r.chainId, address) : null, "explorer ↗"))) : []),
    ...(r.anchor ? fact("On-chain checksum of that checkpoint", mono(short(r.anchor.onchainChecksum, 16, 10), r.anchor.onchainChecksum)) : []),
    ...fact("Checkpoints verified on the way", `${r.checkpointsVerified} (v0…v${Math.max(0, r.checkpointsVerified - 1)})`),
  );
  const data = ev?.data as { new?: Record<string, unknown>; old?: Record<string, unknown> } | undefined;
  const grade = data?.new && "grade" in data.new ? h("p.muted", null, `Grade in this event: ${data.old && "grade" in data.old ? `${String(data.old.grade)} → ` : ""}${String(data.new.grade)}`) : null;

  const path = h("div.card", null, h("h3", null, `Proof path · ${r.steps.length} hashes (RFC 9162 §2.1.3)`));
  if (r.anchor && r.computedRoot) {
    const match = r.computedRoot === r.anchor.rootHash;
    path.append(h(`div.node.${match ? "good" : "badn"}.wide`, null,
      h("div.lbl", null, match ? "computed root = root anchored on-chain ✅" : "computed root ≠ root anchored on-chain ❌"),
      mono(short(r.computedRoot, 24, 12), r.computedRoot),
      match ? null : h("div.small", null, "anchored: ", mono(short(r.anchor.rootHash, 24, 12), r.anchor.rootHash))));
    for (const s of [...r.steps].reverse()) {
      path.append(h("div.arrow", null, "↑"), h("div.pair", null,
        h("div.node.sib", null, h("div.lbl", null, `sibling (${s.side})`), mono(short(s.sibling, 12, 8), s.sibling)),
        h("div.muted", null, "H(0x01 ‖ left ‖ right) →"),
        h("div.node", null, h("div.lbl", null, `level ${s.level}`), mono(short(s.parent, 12, 8), s.parent))));
    }
    path.append(h("div.arrow", null, "↑"), h("div.node.leaf.wide", null, h("div.lbl", null, `leaf #${r.leafIndex}`), mono(short(r.leafHash, 24, 12), r.leafHash ?? "")));
  } else {
    path.append(h("p.muted", null, "No proof path: the anchor could not be established."));
  }
  return h("div", null, verdict, grade, facts, path);
}

function loadSample(tamper: boolean): void {
  const sample = structuredClone(window.VULA_SAMPLE_PROOF) as { event?: { data?: { new?: { grade?: number } }; dataSha256?: string } } | null;
  if (!sample) return void $("event-result").replaceChildren(h("p.muted", null, "No sample proof was bundled into this page."));
  if (tamper && sample.event?.data?.new && typeof sample.event.data.new.grade === "number") {
    // A careful forger: change the grade AND recompute dataSha256, so the event still looks self-consistent.
    sample.event.data.new.grade = sample.event.data.new.grade === 10 ? 6 : 10;
    sample.event.dataSha256 = jcsSha256(sample.event.data);
  }
  $<HTMLTextAreaElement>("bundle").value = JSON.stringify(sample, null, 2);
  void verifyEventUi();
}

// ============================================================================ wiring
function tabs(): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-tab]")) {
    b.addEventListener("click", () => {
      for (const x of document.querySelectorAll("[data-tab]")) x.classList.toggle("active", x === b);
      for (const p of document.querySelectorAll<HTMLElement>(".panel")) p.hidden = p.id !== b.dataset.tab;
    });
  }
}

function main(): void {
  tabs();
  const q = new URLSearchParams(location.search);
  $<HTMLInputElement>("tar").value = q.get("tar") ?? window.VULA_DEFAULT_TAR;
  $<HTMLInputElement>("rpc").value = q.get("rpc") ?? "";
  $<HTMLInputElement>("tar").addEventListener("input", () => ($<HTMLInputElement>("rpc").value = ""));
  $("log-form").addEventListener("submit", (e) => {
    e.preventDefault();
    void verifyLogUi();
  });
  $("verify-event").addEventListener("click", () => void verifyEventUi());
  $("sample").addEventListener("click", () => loadSample(false));
  $("sample-tampered").addEventListener("click", () => loadSample(true));
  if (!window.VULA_SAMPLE_PROOF) {
    $("sample").hidden = true;
    $("sample-tampered").hidden = true;
  }
  const sample = q.get("sample");
  if (location.hash === "#event" || sample) (document.querySelector('[data-tab="event-panel"]') as HTMLButtonElement).click();
  if (sample) loadSample(sample === "tampered");
  else if (q.get("tar") || q.get("run") === "1") void verifyLogUi();
}

main();
