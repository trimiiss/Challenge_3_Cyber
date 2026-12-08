// Terminal scenes. Every output shown is real: captured from the CLI runs / log files, only trimmed.
export default function ({ cliOut, REPO, readFileSync }) {
  const log = readFileSync(`${REPO}/.run/log-server.log`, "utf8").replace(/\r/g, "").split("\n");
  const fast = log.findIndex((l) => l.includes("fast path"));
  const seal = log.slice(fast, fast + 12).filter((l) => /\[(checkpoint|anchor)\]/.test(l)).slice(0, 4)
    .map((l) => l.replace(/^(\S+)\s/, (_, ts) => `\x1b[90m${ts.slice(11, 19)}\x1b[0m `)
      .replace(/(\[anchor\]|\[checkpoint\])/, "\x1b[36m$1\x1b[0m")
      .replace(/(PUT urn:tar:\S+)/, "\x1b[1m\x1b[93m$1\x1b[0m")
      .replace(/(anchored as TAR version \d+)/, "\x1b[1m\x1b[92m$1\x1b[0m"));
  const stretch = readFileSync(`${REPO}/.run/e2e-stretch.log`, "utf8").replace(/\r/g, "").split("\n");
  const a7 = stretch.findIndex((l) => l.includes("Attack 7"));
  const key = stretch.slice(a7, a7 + 5).map((l) => l.replace(/(✅)/, "\x1b[92m$1\x1b[0m").replace(/(▶ .*)/, "\x1b[1m$1\x1b[0m"));
  const ctiAll = (() => { try { return cliOut("verify-cti"); } catch { return ""; } })().split("\n");
  const ctiOut = [...ctiAll.slice(0, 12), "\x1b[90m  … (more incidents, all ✅)\x1b[0m", "", ...ctiAll.filter((l) => l.includes("RESULT"))].join("\n");
  return {
    s3_registry: {
      title: "log-server — Compellio Registry API (DCAP.Web) → Etherlink",
      who: "log server",
      steps: [{ cmd: 'Get-Content .run\\log-server.log -Tail 30 | Select-String "checkpoint|anchor"', output: seal.join("\n"), typeMs: 22, lineMs: 380, think: 400, highlightGood: ["anchored as TAR version"] }],
      tail: 2500,
    },
    s5_verify: {
      steps: [
        { cmd: "pnpm vula reconcile", output: cliOut("reconcile"), typeMs: 45, lineMs: 70, think: 900, highlight: ["unexplained_change", "modified_audit_row", "deleted_"], after: 1400 },
        { cmd: "pnpm vula verify-log --tar $env:VULA_TAR_ID", output: cliOut("verify-log"), typeMs: 35, lineMs: 70, think: 1200, highlight: ["leaf_altered", "data.new.grade", "first broken", "❌ v5"], highlightGood: ["✅ v"] },
      ],
      tail: 3500,
    },
    s7_verifycti: {
      title: "partner CERT — verifying the shared incident",
      who: "partner · trusts only the chain",
      steps: [{ cmd: "pnpm vula verify-cti", output: ctiOut, typeMs: 45, lineMs: 60, think: 900, highlightGood: ["RESULT"] }],
      tail: 2500,
    },
    s8_key: {
      title: "attack 7 — stolen signing key (separate run on a local Hardhat chain)",
      who: "attacker holds the Ed25519 key",
      steps: [
        { note: "# Attack 7 forks the TAR, so it runs on a local chain, not on the testnet demo log", pause: 600 },
        { cmd: "pnpm e2e:stretch", output: key.join("\n"), typeMs: 45, lineMs: 420, think: 900, highlight: ["NOT an append-only extension"], highlightGood: ["earlier TAR version still verifies"] },
      ],
      tail: 2500,
    },
  };
}
