# Vula: outreach kit (internal, not part of the submission)

The kit to get evidence of real conversations before 12 Dec. Record every outcome in `docs/adoption-plan.md` §10. **Nothing below is filled in with results
we don't have:** each row stays "not contacted" until it really happens.

## 1. Tracker (update after every contact; copy the outcome into adoption-plan §10 and the report §2)

| # | Organisation | Route | Contacted | Call held | Outcome (quote, LOI, "no" + reason) |
|---|---|---|---|---|---|
| 1 | UIBM (design partner) | own faculty, warm | ☐ | ☐ | |
| 2 | Kosbit | EEN KosInn partnership request | ☐ | ☐ | |
| 3 | Detay Tech | website / STIKK directory, Stradis case opener | ☐ | ☐ | |
| 4 | Appstellar | website / LinkedIn (UIBM alumni?) | ☐ | ☐ | |
| 5 | CISTCK Group (ISO 27001 consultant, referral) | direct email | ☐ | ☐ | |
| 6 | UBT CERT (friendly tester for verify-cti) | csp.ubt-uni.net contact | ☐ | ☐ | |

Target by 12 Dec: **≥ 3 calls held, ≥ 1 signed letter of intent** (UIBM is the most realistic), and one quote from
an ISO 27001 consultant on whether Vula's evidence would satisfy an auditor for control 8.15.

## 2. First email (English; send the Albanian version to Kosovo contacts)

> **Subject:** Can your DB admin rewrite your audit logs? (15-min demo, BlockJump 2026)
>
> Hello [name],
>
> We're a team from [university] in the BlockJump Open Innovation Challenge (Compellio, cybersecurity track). We built
> Vula: it attaches to an existing Postgres / Supabase database and makes its audit trail tamper-evident. Every few
> minutes the log's Merkle root is anchored on a public blockchain, so even someone with the `postgres` password
> can't delete or edit audit records without an outside auditor seeing it, with no migration and no tokens.
>
> Given [ISO 27001 certification / your clients' audits / your public-sector systems], we think this maps directly
> to logging control A.8.15. Could we show you a 15-minute live demo this week? We're looking for one design
> partner for a free 6-week pilot on a staging database.
>
> Demo and code: [repo link] · [video link]
> Thank you, [name, role, phone]

## 3. Discovery call (15 min: 5 demo, 10 questions)

1. How do you prove to an auditor or customer today that audit logs weren't changed? Who holds the superuser key?
2. Has an auditor ever raised a finding on logging (8.15) or log retention? What did it cost to close?
3. Which databases hold the records an insider would want to change (payments, grades, permissions)?
4. Would an auditor-verifiable log help in tenders or customer security questionnaires? Which ones?
5. Is "public blockchain" a blocker? (Only hashes go on-chain; nothing personal.)
6. Who would sign off a €49–199 / month tool? Which budget line?
7. Would you run a 6-week pilot on staging? What would you need from us?

## 4. Letter of intent (one page, non-binding)

> [Organisation] is interested in piloting Vula, a tamper-evident audit-trail tool, for 6 weeks on a non-production
> database, starting [month 2027]. Purpose: evaluate whether Vula's evidence helps us demonstrate the integrity of
> audit logs to auditors and customers. This letter is not binding and involves no payment. If the pilot meets the
> exit criteria agreed with the team, we will consider a paid subscription.
>
> ☐ [Organisation] agrees that the team may name it as a pilot partner in its BlockJump 2026 submission
> (report, video and repository).
>
> Name, role, signature, date.
