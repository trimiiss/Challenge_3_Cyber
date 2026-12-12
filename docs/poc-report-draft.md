# Vula: tamper-evident audit trail anchored on Compellio TARs

**PoC report draft** · BlockJump Open Innovation Challenges 2026 · Challenge 03: Cybersecurity
Budget: 4 pages on Compellio's template (~1,800 words + 1 figure). Section headings below are placeholders until we
paste into the organisers' DOCX template; map them 1:1 to its sections. Numbers in §5 are from the live Etherlink
Shadownet run (27 Nov 2026).

---

## 1. Problem: the admin can rewrite the evidence

IT companies tell customers and auditors that their audit logs are tamper-proof. In practice anyone holding the
database superuser password (a DBA, a compromised admin account, a malicious contractor) can change a record, delete
the matching audit rows and leave no trace. ISO/IEC 27001:2022 control 8.15 and PCI DSS v4.0 requirement 10.3 ask for
logs protected against modification, and NIS2 pushes the same requirement down to IT suppliers. Today the answer is
"restricted access" or WORM storage, which still trusts the account owner and gives an external auditor nothing to
check independently.

**Concrete threat (our demo):** at a university grades system, an insider with the `postgres` password raises a
student's grade from 6 to 10, deletes the audit record the trigger wrote, rewrites the earlier one, and finally edits
the copy in the audit tool's own database, recomputing every hash so it looks consistent.

## 2. Solution

Vula turns an ordinary Postgres/Supabase audit trail into a log whose history can be verified by anyone from the chain:

1. **Capture.** Database triggers and Supabase Auth audit entries are collected every 10 s into an append-only
   **RFC 6962 Merkle tree** (own implementation). Heartbeat events make silence visible.
2. **Seal.** Every minute (5 min on testnet) with new events, the log server signs a **checkpoint** (tree size,
   root, previous root, RFC 6962 consistency proof, hash of the raw batch) with Ed25519 and anchors it as a **new
   version of one Compellio TAR** through the Registry API.
3. **Verify.** An independent auditor, trusting only a chain RPC and the TAR id, runs `vula verify-log` (log vs
   chain), `vula reconcile` (source vs log) and `vula verify-event` (inclusion proof of one event). The dashboard shows
   checkpoints with explorer links, live events and real-time alerts.

**Two independent detection layers:** (1) *source vs log*: evidence altered in the source database; (2) *log vs
chain*: Vula's own stored copy no longer reproduces the roots anchored on-chain. The chain is the only trust anchor.

## 3. How we use the Compellio Registry API

| Step | Registry API call | On-chain effect | How we confirm |
|---|---|---|---|
| TAR profile (once per chain) | `POST /api/v1/TAR` ×2: DCAP's root asset schema, then our `VulaCheckpoint` profile (JSON-LD, `@context[0]` = root TAR id), as in DCAP.Web's "Data initialization" | two TARs that describe the record type; every checkpoint's `@context` is the profile's TAR id | `getChecksum(0)` of both = SHA-256(JCS) of the documents fixed in our code; verifier checks it on every run |
| First checkpoint | `POST /api/v1/TAR` with the JCS (RFC 8785) text of the checkpoint | DCAP.Web deploys the TAR contract; the TAR id `urn:tar:eip155.{chain}:{address}` becomes the log's permanent identity | `totalVersions() = 1`, `getChecksum(0) = SHA-256(JCS(payload))` |
| Every next checkpoint | `PUT /api/v1/TAR/{id}` | `push(checksum)` adds one version: **one TAR version = one checkpoint** (seq = version index) | wait for `hasChecksum` / the `Updated(version, checksum)` event, store the tx hash for the explorer link |
| Verification | none: the verifier reads the contract directly (`totalVersions`, `getChecksum`, `dataUri`) with viem | — | re-hash every payload and compare with the on-chain checksum |
| Threat-intel hand-off | Compellio's **BCBCTI** (TAXII 2.1) registers each alert we publish as a STIX 2.1 `incident` through its own Registry API instance | one TAR per shared incident | `vula verify-cti`: TAR checksum on-chain → artifact hash → STIX object (BCBCTI's verification flow) |

- The checksum rule `SHA-256(JCS(payload))` was confirmed against DCAP.Web's source and in a test that compares our
  own hash with `getChecksum` (milestone M0). DCAP.Web hashes the exact body it receives, so we always send JCS text.
- DCAP.Web is not safe for concurrent writes, so the anchor worker keeps exactly one request in flight, retries the
  *same* payload with backoff, never skips a seq, and always chains from the last **anchored** checkpoint.
- `dataUri(v)` points to a public read-only mirror of every checkpoint payload (Supabase Storage), so an outside
  auditor needs no credentials: `vula verify-log --chain-only` takes only the TAR id and an RPC URL. Payloads are
  treated as untrusted: a rewritten checkpoint store is caught because its payloads no longer hash to the on-chain
  checksums (attack 6).
- The client is switchable (`REGISTRY_MODE=dcap-local | gateway | mock`); Gateway mode adds the session key headers
  and receipt polling. Local: DCAP.Web + Hardhat. Final demo: **Etherlink Shadownet testnet** (chain id 127823).
- One TAR transaction covers every event since the last checkpoint (hundreds or thousands); per-event inclusion proofs
  remain available. This is why we use one TAR per log rather than one TAR per event.

## 4. Architecture

![Figure 1: Vula architecture](figures/architecture.svg)

*Figure 1: everything on the operator side can be changed by an insider; the auditor trusts only the TAR on-chain.*

| Component | Tech |
|---|---|
| Demo app + source of events | "UIBM Grades" on Supabase (Postgres triggers, Auth) |
| Log server | TypeScript, Fastify + Zod; Merkle tree RFC 6962 / RFC 9162 §2.1 (own code, no library) |
| Checkpoints | RFC 8785 canonical JSON, Ed25519 (key only in the log server's env, never in the database) |
| Registry + chain | Compellio DCAP.Web, TAR contract, Etherlink testnet; viem for reads |
| Verifier | `vula` CLI (commander) and the same library inside the Next.js dashboard |
| Least privilege | dedicated Postgres roles: log server, auditor (read-only + alerts), app, and the demo insider |

## 5. Results

**Tests.** 348 automated tests, incl. 216 Merkle tests (all 196 transparency-dev RFC 6962 vectors, exhaustive checks up to 70 leaves, randomised
up to 1,000, tamper/reorder/truncate/fork negatives); verifier unit tests for every attack; live end-to-end suites
`pnpm e2e:attacks` and `pnpm e2e:stretch` against the running stack.

**Every attack detected** (scripted in `/attacks`, one click each in the dashboard's attack lab):

| # | Insider action | Detected by | What the auditor sees |
|---|---|---|---|
| 1 | delete an audit row | reconcile | `deleted_audit_row` |
| 2 | grade 6 → 10, audit rows deleted/rewritten | reconcile | `modified_audit_row`, "grade … is 10 but the last audited value is 6" |
| 3 | delete Supabase Auth audit entries | reconcile | `deleted_auth_entry` |
| 4 | edit Vula's leaf, recompute hashes | verify-log | first broken TAR version + `data.new.grade: 6 → 10` |
| 5 | delete newest leaves | verify-log | `log_truncated`, each deleted leaf listed |
| 6 | rewrite leaves **and** checkpoint store consistently | verify-log | `payload_mismatch`: the chain wins |
| 7 | stolen signing key anchors a forged checkpoint dropping an event | verify-log + log server | `inconsistent` (consistency proof fails); earlier history stays verified; `foreign_tar_version` alarm |
| 8 | stop the collector | watchdog | `heartbeat_gap` alert |

**Alerts become shared, verifiable threat intel.** Each tampering alert is published to Compellio's BCBCTI as a STIX
2.1 incident (no row data, only what happened, where, and a hash of the full alert) and registered as its own TAR.
A partner or KOS-CERT runs `vula verify-cti`: ✅ for the attack 3 incidents (attack 3 re-run live on the Supabase cloud project on 30 Nov 2026: 2 deleted Auth login entries reported as `deleted_auth_entry`, `docs/evidence/attack3-live.txt`); after editing a stored incident to
downplay it (critical → info): ❌ `artifact … was altered`.

**Live numbers (Etherlink Shadownet Testnet):** TAR id `urn:tar:eip155.127823:6a993a937dd8bc469e48dc2bcf327ef5c9d3f927`,
50 anchored checkpoints over 4.1 h, 786 events (68 audit events + 718 heartbeats), median anchor latency 7.1 s
(p95 9.2 s), gas per `push` 844,020 (≈ 0.00084402 XTZ), explorer:
https://shadownet.explorer.etherlink.com/address/0x6a993a937dd8bc469e48dc2bcf327ef5c9d3f927. An outside auditor
with only the RPC URL runs `vula verify-log --chain-only`, or opens the public browser verifier (no install; same
verifier code, ≈ 10 s for 60 checkpoints): ✅ every checkpoint append-only. Locally (Hardhat): anchoring takes 0.5–0.7 s per checkpoint; a dashboard attack produces a
red real-time alert in ≈ 4 s.

## 6. Security analysis and limits

- **Signing-key theft** lets an attacker append, not rewrite: anchored versions are immutable and every checkpoint
  must prove it extends the previous one (attack 7).
- **Window of exposure:** an event is sealed only once its checkpoint is on-chain. Grade and role changes are
  sealed within 15 s (fast path), everything else at the next interval (1–5 min), plus ≈ 7 s anchoring. Editing Vula's
  stored copy inside that window does not help (checkpoints are built from the log server's in-memory tree); the
  unanchored tail is reported and heartbeats expose silence.
- **Known limit: the key holder decides what is sealed first.** Anchored history cannot be rewritten by anyone, but
  the operator holding the signing key could omit or invent events *before* their first anchor. In the PoC the DB
  insider never holds the key and `reconcile` checks the log against the source; in production an independent
  witness re-derives each root from its own collector and co-signs (2-of-2).
- **Not solved:** an insider who disables the triggers or collector *before* acting (mitigated by heartbeat alerts and
  `unexplained_change` checks on table state); compromise of the chain; false data written at the source. Only hashes
  go on-chain; raw events stay in access-controlled storage. Full analysis: `docs/threat-model.md`.

## 7. Plan to adoption

- **User:** platform / security engineer at a SaaS SME or IT service company running Postgres/Supabase.
- **Buyer:** CTO (SME) or CISO (corporate) preparing ISO 27001 / SOC 2 or answering customer security questionnaires.
- **Influencer:** the external auditor, who can verify with the free open-source CLI and a public RPC.
- **Offer:** free verifier; Starter ~€49 / month per source; Team ~€199 / month; self-hosted licence. Every customer
  is a recurring consumer of Compellio Registry API credits.
- **Aim:** SMEs (10–250 staff) first, where the CTO signs alone: 2 pilots by Mar 2027, 5 paying SMEs (≈ €10–14k ARR)
  by end 2027, Albania and a reseller in 2028. Sales calls open with real court cases (Stradis Healthcare, First
  Republic Bank, Ubiquiti, University of Iowa) where an insider changed records or deleted logs.
- **First customers and reach:** Kosbit (managed services with admin access to client systems), Detay Tech (ERP / fintech
  SaaS for EU clients) and Appstellar (fintech / health-tech), reached through STIKK and EEN KosInn; UIBM, whose grades
  in SMU are the demo story, as the first design partner; ASEE and KIT as year-2 larger accounts. 6-week pilot.
- **Kosovo government and worldwide:** MINTI's ICT Innovation Grant Scheme (€15–25k per start-up, with LuxDev) funds
  the pilots; ASHI (e-Kosova, GovCERT XK) as a public-sector pilot after the National Audit Office's 2025 integrity
  findings. Worldwide: self-serve via the open-source verifier and Supabase catalog, then Vanta / Drata compliance
  marketplaces and EU co-selling with Compellio.
  Details: `docs/adoption-plan.md`.
- **Market and alternatives:** ≈ 96,700 ISO 27001 certificates worldwide (ISO Survey 2024), each audited
  on 8.15 yearly; Supabase ~10M developers; Kosovo ICT exports €347M in 2024 (+21 %).
  Amazon QLDB was retired in July 2025, Azure Confidential Ledger (≈ $3 / day) is
  Azure-only and trusts Microsoft's enclave, immudb is a new database to migrate to; Vula attaches to existing Postgres.
- **Validation so far:** an in-person discovery conversation (week of 30 Nov). **Next:** meet the SMU administrators,
  then 15-minute demos to Kosbit, Detay Tech, Appstellar and an ISO 27001 consultant, each with a one-page letter of
  intent (`docs/outreach-kit.md`). Goal: 3 calls and one signed letter of intent. **First result:** a UIBM professor confirmed the problem. SMU runs on the
  vendor's servers, the university pays a monthly maintenance fee it already finds too high, and nobody at the
  university can check who changed a grade or touched personal data. Vula fits that case: the vendor keeps running the
  system, the university verifies from the chain, and a pilot costs ≈ €2 / month in chain fees.

## 8. Next steps

Testnet hardening and Compellio Gateway mode with a real API key; BCBCTI on the Gateway and a real exchange with a
partner CERT; build provenance of the Vula images
(`ci.release` leaves + GitHub attestations); collectors beyond Supabase (plain Postgres, SQL Server for university systems like SMU, cloud audit logs).
