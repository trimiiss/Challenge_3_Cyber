# Demo-day runbook: what to do when something breaks

The demo has three layers of fallback. Verification never needs our servers or the Registry API, so even the worst
case still shows a working, independently checkable PoC.

| Symptom | Fallback | Time |
|---|---|---|
| DCAP.Web (Registry API) returns 500s / is down, checkpoints stay `failed` / `pending` | **A. direct-chain anchoring** | 1 min |
| Local stack (Docker, log server, dashboard) won't come up | **B. public browser verifier** on the existing Shadownet TAR | 0 min |
| Network or chain RPC down during a live presentation | **C. recorded demo video**, labelled as a recording | 0 min |

## A. Anchor without DCAP.Web: `REGISTRY_MODE=direct-chain`

The TAR contract's `push(bytes32)` is `onlyOwner`, and the owner is the key DCAP.Web signs with. The log server can
call it directly with the same key and the same checksum rule (SHA-256 of the JCS payload), so the chain, the
verifier and the public payload mirror see exactly the same thing as with DCAP.Web.

1. In `.env` (never commit):
   ```
   REGISTRY_MODE=direct-chain
   DIRECT_PRIVATE_KEY=<the value of DCAP_PRIVATE_KEY in infra/.env>
   ```
2. Restart only the log server: `pnpm stack:down log-server && pnpm stack:up log-server`.
3. Its log shows `registry direct-chain`; the queued checkpoint (same payload, same seq) is pushed and confirmed
   on-chain within seconds. Nothing is skipped: the retry logic is unchanged.
4. Back to normal later: remove the two lines, restart the log server.

Limits: direct-chain cannot **create** a TAR (contract deployment stays with DCAP.Web), so do not run
`pnpm demo:reset` while in this mode; keep the existing TAR. DCAP.Web's local list of versions misses the ones pushed
directly. We never read it for anchoring decisions (confirmation always comes from the chain).

Code: [`packages/compellio/src/direct-chain.ts`](../packages/compellio/src/direct-chain.ts), tests in
[`packages/compellio/test/direct-chain.test.ts`](../packages/compellio/test/direct-chain.test.ts) (the signed raw
transaction is decoded and checked: `push(SHA-256(JCS(payload)))` to the TAR address, signed by the owner, and
nothing is sent if the key is not the owner).

## B. Nothing installed: the public browser verifier

`apps/web-verifier` builds into one static HTML file (`pnpm web-verifier:build` → `apps/web-verifier/dist/index.html`),
published to GitHub Pages by `.github/workflows/pages.yml`. It verifies the Shadownet TAR
`urn:tar:eip155.127823:6a993a937dd8bc469e48dc2bcf327ef5c9d3f927` (60 checkpoints) with nothing but the public
Etherlink RPC, and shows:
- every checkpoint ✅ and the RFC 6962 append-only proof between consecutive versions;
- tab "Verify one event": a real sealed grade event ✅, and the same event with the grade changed to 10 ❌.

The file also works when opened straight from disk (`file://`): the RPC and the payload mirror both allow CORS.

## C. The recorded video

If the network itself is unreliable, play the 2-minute video and say so ("this is a recording of the live run").
Never present a recording as live.

## Before going on stage

- `pnpm test`, `pnpm typecheck` green.
- Laptop on AC, sleep off (`powercfg /change standby-timeout-ac 0`).
- `pnpm stack:status` all up; dashboard Overview shows "Healthy" and a recent anchored checkpoint.
- Click **Verify now** on the live tamper demo card: both roots equal (green). Then rehearse **Edit one sealed grade
  row** → red, and **Undo** → green again (no `demo:reset` needed, no new TAR).
- Open the public verifier link in a second tab as fallback B.
