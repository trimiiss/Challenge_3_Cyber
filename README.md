# Vula: tamper-evident audit trail anchored on Compellio TARs

[![ci](https://github.com/trimiiss/Challenge_3_Cyber/actions/workflows/ci.yml/badge.svg)](https://github.com/trimiiss/Challenge_3_Cyber/actions/workflows/ci.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

*"Vula" = "seal" in Albanian.* BlockJump Open Innovation Challenges 2026, Challenge 03: Cybersecurity.

Even someone with full admin rights on the database cannot secretly delete, edit, reorder or backdate audit records.
Every minute the audit log's Merkle root is signed and anchored as a new version of a **Compellio TAR** (Tokenized
Asset Record) on a blockchain, and an independent verifier checks everything straight from the chain.

**▶ Demo video (2 min):** [watch it](https://drive.google.com/file/d/1JeijAlbuIlPFBkZTXe42KyyHiRZcWTnQ/view) · **🔎 Verify it yourself, nothing to install:**
the browser verifier, one HTML file (`pnpm web-verifier:build`, then open `apps/web-verifier/dist/index.html`;
`?sample=tampered` shows a forged grade being caught)

[![The public browser verifier checking 60 checkpoints anchored on Etherlink Shadownet, with the RFC 6962 append-only proof between the last two](docs/figures/web-verifier-log.png)](docs/figures/web-verifier-log.png)

```
UIBM Grades app ─► Supabase (triggers → app_audit.events) ─► collector ─► log server (RFC 6962 Merkle tree)
                                                                              │ signed checkpoint
                                                                              ▼
                                       Compellio Registry API (DCAP.Web) ──push(checksum)──► TAR contract
auditor:  vula verify-log (log vs chain) · vula reconcile (source vs log) · vula verify-event (one event's proof) · live alerts
anyone:   public browser verifier (chain RPC only)
```

## Try it live

**https://vulaseal.vercel.app**

| | |
|---|---|
| Email | `auditor@vula.test` |
| Password | `41qMPiZFvcCL5KTrbPzhhseZ` |

This is a shared demo account on synthetic data: it can run the scripted insider attacks, so what you see may
include someone else's test. Please don't change its password. You can also **Sign up** with your own email for
read-only access. The log server and collector are not hosted, so new events are only captured while the team runs them.

## Live on Etherlink Shadownet testnet

60 checkpoints of the demo log anchored as 60 versions of one TAR (50 of them in the measured 4.1 h run of 27 Nov
2026; the last two on 30 Nov, anchored with the DCAP.Web fallback): `urn:tar:eip155.127823:6a993a937dd8bc469e48dc2bcf327ef5c9d3f927`, explorer:
https://shadownet.explorer.etherlink.com/address/0x6a993a937dd8bc469e48dc2bcf327ef5c9d3f927

Anyone can verify it with no credentials (payloads come from the public mirror the TAR's `dataUri` points to):

- **In the browser:** run `pnpm web-verifier:build` and open
  `apps/web-verifier/dist/index.html` straight from disk (no server needed). It runs the same `@vula/verifier`
  code as the CLI and trusts only the public Etherlink RPC. Tab *Verify one event* checks a portable **Vula proof**
  (an event + its Merkle inclusion proof, exported with `vula verify-event --bundle` or from the dashboard).
- **From the command line:**
  ```sh
  pnpm install
  pnpm vula verify-log --chain-only --tar urn:tar:eip155.127823:6a993a937dd8bc469e48dc2bcf327ef5c9d3f927     --rpc https://node.shadownet.etherlink.com
  ```

## What the demo shows

| | Where |
|---|---|
| **The tamper moment:** one click edits one sealed grade row; the root recomputed from Vula's database turns red next to the root anchored on-chain; the alert arrives over Supabase Realtime. **Undo** restores it. | Dashboard → Overview, *Live tamper demo* card |
| **No history rewriting:** the RFC 6962 consistency proof between any two anchored checkpoints (old root rebuilt from shared history, new root extended by appended events) | Dashboard → Checkpoints; browser verifier |
| **One event, proven:** RFC 9162 inclusion proof path from the event to the root on-chain | Dashboard → Verify; browser verifier |
| **Every insider attack and the check that catches it** (attacks 1–8) | Dashboard → Attack lab, `pnpm e2e:attacks` |
| **Known limits, named:** the window before the next anchor, and what the signing-key holder can still do | [threat model](docs/threat-model.md#known-limits-and-what-we-do-about-them) |

## Cost and path to mainnet

Measured from the real Shadownet receipts (`pnpm anchor:report`): one checkpoint = one `push(bytes32)` =
**844,020 gas ≈ 0.00084 XTZ** (Etherlink charges 1 gwei per gas; mainnet's gas price was also 1 gwei when we checked
on 30 Nov 2026). One anchor covers every event since the previous one, so the cost is per log and interval, not per
event: **≈ 7.3 XTZ / month at 5-minute anchoring, ≈ 36.5 XTZ at 1 minute** (about $1.80 and $9 at ~$0.25/XTZ). Creating
the TAR is a one-off ≈ 0.04 XTZ. Details: [adoption plan §4](docs/adoption-plan.md).

For production on **Etherlink mainnet** (chain 42793, already known to the code), only configuration changes:
`DCAP_BLOCKCHAIN_URL=https://node.mainnet.etherlink.com`, `DCAP_BLOCKCHAIN_ID=42793`, `CHAIN_RPC_URL` the same, and a
funded owner key kept in an HSM/KMS instead of an env file (or the hosted Compellio Gateway with `REGISTRY_MODE=gateway`,
which holds the key for you). Operationally: a separate team holds the signing key, and an independent witness
co-signs checkpoints (threat model L2).

## If something breaks on the day

The anchoring path depends on Compellio's DCAP.Web (pinned to `v0.0.9`; v0.0.6/v0.0.7 had a PUT bug that Compellio fixed in v0.0.8,
[compellio-notes §1.6](docs/compellio-notes.md)). Fallback: `REGISTRY_MODE=direct-chain` pushes the same checksum
straight to the existing TAR contract with the owner key, without the Registry API. Verification never needs our
servers at all. Steps: [docs/runbook.md](docs/runbook.md).

## Quickstart

Prerequisites: Node ≥ 22, pnpm 9 (`npm i -g pnpm@9`), Docker Desktop, a Supabase project with the migrations in
[`supabase/migrations`](supabase/migrations) + [`supabase/seed.sql`](supabase/seed.sql) applied, and `.env` filled
from [`.env.example`](.env.example).

```sh
pnpm install
pnpm infra:up                                     # Hardhat chain :8545 + Compellio DCAP.Web Registry API :6060
pnpm --filter @vula/dashboard build               # once
pnpm stack:up                                     # log server :4000, collector, UIBM Grades :3001, dashboard :3000
pnpm vula verify-log && pnpm vula reconcile       # the auditor's two checks
```

Then: sign in to UIBM Grades (http://localhost:3001) as the professor and enter grades; open the dashboard
(http://localhost:3000) as the auditor: **Live events** shows every captured event and the TAR version that sealed it,
**Verify** draws an event's Merkle proof path up to the root anchored on-chain, and the **Attack lab** runs each
insider attack and the verifier that catches it (red alert in real time). `pnpm stack:down` stops the services,
`pnpm demo:reset` returns to a clean demo (new TAR).

| Command | What it does |
|---|---|
| `pnpm test` | unit tests: Merkle (RFC 6962 + 196 transparency-dev vectors), core, registry client, verifier |
| `pnpm testnet wallet\|status\|use\|local` | testnet-only wallet for DCAP.Web, its Shadownet balance, switch the whole stack to Etherlink Shadownet (5-min checkpoints) or back to Hardhat |
| `pnpm anchor:report` | live numbers of the current anchoring run (checkpoints vs chain, latency, gas per `push`, explorer links) and the report's "Live numbers" sentence; exit ≠ 0 until ≥ 50 checkpoints are anchored |
| `pnpm web-verifier:build` | builds the public browser verifier into one static file, `apps/web-verifier/dist/index.html` |
| `pnpm m0:smoke` | Registry API round trip: create TAR, push version, read both checksums on-chain |
| `pnpm vula verify-log [--tar <id>] [--rpc <url>] [--json]` | walk every TAR version on-chain, verify payload hash, signature, links, consistency proofs, stored leaves vs anchored roots |
| `pnpm vula reconcile [--json]` | captured events vs Supabase today: deleted / modified / unexplained rows |
| `pnpm vula verify-event --id <leaf\|app_audit:id> [--event file.json] [--bundle proof.json]` | inclusion proof of one event against the latest anchored root, prints the proof path; `--bundle` exports it as a portable Vula proof |
| `pnpm vula verify-cti [--bcbcti <url>] [--json]` | partner / CERT view: every alert shared through Compellio's BCBCTI as a STIX incident, verified from the chain |
| `pnpm vula watch` | both every 60 s; new findings become dashboard alerts |
| `pnpm attack <1..8>` | scripted insider attacks ([attacks/README.md](attacks/README.md)); 7 forks the demo TAR |
| `pnpm e2e:attacks` | runs every MVP attack against the live stack and asserts each detection |
| `pnpm e2e:stretch` | verify-event + attacks 7, 6, 3 against the live stack (then `pnpm demo:reset`) |

## Layout

```
apps/        log-server · collector · grades-demo · dashboard · cli (vula) · web-verifier (public, static)
packages/    merkle (RFC 6962) · core (events, checkpoints, Ed25519, JCS) · compellio (Registry API client, TAR ABI, viem reader)
             verifier (verify-log, reconcile, verify-event) · db (least-privilege Postgres roles)
attacks/     insider attacks + expected detections
supabase/    migrations (schema, triggers, RLS, roles, storage) + synthetic seed
infra/       docker-compose.yml (Hardhat + DCAP.Web)
docs/        architecture · threat-model · compellio-notes · adoption-plan · demo-script · poc-report-draft · progress
```

## Docs

- [Architecture](docs/architecture.md): components, anchoring flow, the two detection layers, trust boundaries
- [Compellio notes](docs/compellio-notes.md): how the Registry API and the TAR contract really behave (incl. a DCAP.Web bug we work around)
- [Threat model](docs/threat-model.md): attackers, what is detected, known limits, what is not solved
- [Runbook](docs/runbook.md): demo-day fallbacks (direct-chain anchoring, browser verifier, recording)
- [Attacks](attacks/README.md): what each attack does and what the verifier reports
- [Demo script](docs/demo-script.md): the 2-minute video, second by second
- [PoC report draft](docs/poc-report-draft.md): the 4-page report, before it goes into Compellio's template
- [Adoption plan](docs/adoption-plan.md): user, buyer, pricing, first customers, pilot
- [Progress](docs/progress.md)

## License

[MIT](LICENSE). Compellio's DCAP.Web and BCBCTI run as their official, unmodified container images under their own licenses.
