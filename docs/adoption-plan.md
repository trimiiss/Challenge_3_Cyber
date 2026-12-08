# Vula: plan to adoption

> Draft v0.6 (2026-12-08: UIBM discovery conversation → §5.1 integration + cost, §10 first validation row). v0.5 (2026-12-06: aim with dated targets, SME focus, real-life cases → offers). v0.4 2026-11-30. v0.3 2026-11-23. Counts for 30 % of the score: "a real user, a real buyer, and a way to reach them".
> Target companies researched from public sources on 2026-11-23 (listed in §11). Claims marked *(self-reported)* come
> from a company's own or a directory profile and get confirmed in the first call. Prices are hypotheses to test in the
> pilot, not quotes.

## 0. The aim

**Sell Vula to small and mid-sized IT companies (10–250 people) in Kosovo first, then Albania, then worldwide
through self-serve developer and compliance channels (§6.2), starting with the ones whose admins can touch records that matter to someone else: money, grades,
stock, permissions, patient data.** Big corporates and public bodies come later, through partners (§5).

| By | Target | How we know we hit it |
|---|---|---|
| 13 Dec 2026 (submission) | 3 demo calls held, 1 signed letter of intent | Rows in §10 |
| 31 Mar 2027 | 2 pilots running: UIBM + 1 SME from §5 | First anchored checkpoint on the partner's staging DB |
| 30 Jun 2027 | First paying SME (Starter or Team); Supabase Partner Catalog application sent | Invoice; application receipt |
| 31 Dec 2027 | 5 paying SMEs ≈ €10–14k ARR (§3.1); 2 ISO 27001 consultants referring clients | ARR; referral count |
| 2028 | 20 customers, Albania open, first reseller (software house embedding Vula); first self-serve customers outside the region through the Supabase catalog and a Vanta integration (§6.2) | ARR; share of ARR from outside Kosovo / Albania |

## 1. The problem, in one line

Every IT company says "our audit logs are tamper-proof". In practice anyone with the database superuser key can
delete or edit them, and an auditor has no way to check independently that this didn't happen.

Concrete threat for the pitch: an insider with the `postgres` password changes a record (a grade, a payout, a
permission), deletes the matching audit rows, and edits the log copy too. Today that can be undetectable.

## 2. Who uses it, who pays, who influences

| Role | Who | What they get |
|---|---|---|
| **User** | Platform / DevOps lead or security engineer at an IT company running a Postgres (Supabase) backend | Drop-in collector and log server; alerts when audit evidence is altered or goes silent |
| **Buyer** | CTO (SME / startup) or CISO (corporate) | Evidence for ISO 27001 / SOC 2 audits and customer security questionnaires; insider-risk control without buying a SIEM |
| **Influencer** | External auditor / certification body; the customer's own security reviewers | An independent check (`vula verify-log`) that needs only a public chain RPC, not trust in the vendor |

Primary segment, matching the challenge (IT companies: corporates, startups, SMEs): **SaaS SMEs and IT
service companies (10–250 people) that sell to EU customers and are going through ISO 27001 or SOC 2**.

**Why SMEs first:** a CTO who signs alone (no procurement round), sales cycles of weeks not quarters, and a price
(€49–199 / month) that fits a credit card. They also have the problem worst: in a 30-person company two or three
people hold the `postgres` password and nobody watches them, and there is no SOC or SIEM team to notice.

**Qualifying checklist (a prospect needs 3 of 5):**
1. Runs Postgres or Supabase in production (what Vula collects today).
2. Staff or contractors with admin access to data that belongs to someone else (clients, students, patients).
3. Records whose silent change costs money or trust: payouts, balances, grades, stock, permissions, medical entries.
4. Answers customer security questionnaires or is preparing ISO 27001 / SOC 2.
5. Sells to EU clients or to banks (NIS2 / DORA / CBK rules arrive through contracts, §3).

### 2.1 Real cases, and what we would sell against each

These are court cases, not hypotheticals. In each one an insider (or someone with an insider's credentials) changed
or deleted records and tried to hide it. Vula would not have stopped the act; it makes the **cover-up** fail and gives
an outside party evidence it can verify from the chain.

| Real case | What happened | What Vula would have shown | SME that has the same risk → offer |
|---|---|---|---|
| **Stradis Healthcare** (US medical-supply packager, 2020) | A former VP used fake user accounts to **edit 115,000+ and delete ~2,300 electronic shipping records**, delaying PPE deliveries during COVID; pleaded guilty, federal prison and $221,200 restitution | Every edit and delete already captured and anchored; `reconcile` lists each modified / deleted row and the actor within one anchoring interval | ERP, logistics, inventory or health software house (e.g. Detay Tech, Appstellar) → **Team**, one log per client system |
| **First Republic Bank** (cloud engineer, 2020) | After being fired, he used his still-active access to delete code repositories and **ran a script to delete logs**, impersonating colleagues; sentenced to 2 years | Log rows gone from the source → `reconcile` flags them as deleted; their hashes stay in the anchored tree, so the deletion itself is proof | IT outsourcing / managed services with admin rights in client systems (Kosbit, LinkPlus IT) → **Team** + monthly integrity report the MSP hands to its client |
| **Ubiquiti** (senior developer, 2020–21) | Used his admin cloud access to steal data, then **set 1-day retention on logs** to erase evidence and tried to frame a colleague; caught only because a VPN outage leaked his IP; 6 years | Events already anchored can't be made to disappear by shortening retention; a heartbeat gap or missing rows raise an alert. *Honest limit: his logs were AWS cloud logs; Vula collects Postgres / Supabase today, cloud audit logs are next (report §8)* | SaaS startup where a few developers hold production keys → **Starter**, and a line for the security questionnaire: "audit logs anchored publicly, verifiable with an open-source tool" |
| **University of Iowa** (student, 2015–16) | Stole professors' passwords with a keylogger and **changed grades** for himself and five others; found only because staff spotted the keylogger | Our demo story: every grade change is anchored with actor and time; it cannot be deleted later, and `reconcile` shows any row changed outside the app's audit path | Edtech and university systems (UIBM SMU, StarLabs' EdTech) → design partner now, **Starter** per system later |

How to use this in a sales call: open with the case closest to the prospect, ask "who in your company could do this,
and would you know?", then run the attack live on the demo (`vula reconcile` / `verify-log` red, §7 red-team day).

## 3. Why they would buy now

- **Audit requirements already ask for it.** ISO/IEC 27001:2022 Annex A control 8.15 (Logging) expects logs to be
  protected against tampering and unauthorised access. PCI DSS v4.0 requirement 10.3 asks that audit logs be protected
  from destruction and unauthorised modification. Today companies answer with "restricted access" plus WORM storage,
  which still trusts the account owner.
- **EU supply-chain pressure.** NIS2 (EU 2022/2555) and, for finance, DORA (EU 2022/2554) push security requirements
  down to IT suppliers. Vendors outside the EU who sell into it, including in Kosovo, get these requirements through
  customer contracts and questionnaires.
- **Kosovo's own rules point the same way.** The Central Bank of Kosovo's Regulation on ICT and Security Risk
  Management (2024) defines ICT risk to include "failure of integrity of systems and data", and a 2025 Regulation on
  Information Systems and Cyber Risk Management adds an audit section. Law No. 08/L-173 on Cyber Security (2023) set
  up the Cyber Security Agency, which receives incident notifications from operators of essential services and
  digital service providers. Tampering evidence that a third party can verify fits both.
- **What Vula adds that WORM / S3 Object Lock doesn't:** completeness proofs (nothing was dropped or reordered), and
  verification by an outsider without access to the vendor's cloud account.
- **Insider incidents take long to contain.** The Ponemon / DTEX *2026 Cost of Insider Risks* study (large
  organisations, far bigger than our 20–250-person target, so we don't quote its dollar figures) finds an average of
  **67 days** to contain an insider incident. Tampered or missing logs are part of why: you can't scope what you
  can't trust.

### 3.1 Market size (top-down, then the slice we can reach)

| Layer | Number | What it tells us |
|---|---|---|
| Organisations audited on logging integrity | **≈ 96,700 valid ISO/IEC 27001 certificates** worldwide (ISO Survey 2024, ~179,900 sites) | Every one of them is audited on control 8.15 every year; that is our "why now" in numbers |
| Developers on our first integration | **Supabase: ~10M developers** (June 2026, doubled in 8 months; 3.5M databases already in April 2025) | One collector covers a fast-growing installed base; partner-catalog listing is free |
| Beachhead | **Kosovo ICT exports: €347.4M in 2024, +21 % y/y** (Institute GAP); STIKK's IT Barometer surveys ~400 ICT companies, mostly young firms serving clients abroad | Exporters sell into the EU and inherit NIS2 / DORA / ISO 27001 demands through contracts |

*Bottom-up (what we plan on, not a forecast):* 400 Kosovo ICT companies → ~10 % with ISO 27001 or customer security
questionnaires → 40 qualified prospects → 10–15 % close in year 1 = **4–6 customers × ~€2.4k/year (Team tier) ≈ €10–14k
ARR** (all three ratios are our assumptions, to be tested in the pilot), enough to prove the model before Albania and the Supabase Partner Catalog open the wider market. The real
upside is the channel: a listing in front of 10M Supabase developers and ISO 27001 auditors who recommend tools.

### 3.2 Alternatives and why a buyer would pick Vula

| Option today | What it does well | Why it falls short for our buyer |
|---|---|---|
| Restricted DB access + SIEM retention | Already in place | The DB superuser and the SIEM admin are still trusted; nothing for an outside auditor to verify |
| WORM storage (S3 Object Lock, immutable blobs) | Cheap, simple | Trusts the cloud account owner; proves nothing about completeness (dropped events) |
| **Amazon QLDB** | Was the reference "ledger database" | **Retired on 31 Jul 2025**; AWS points users back to Aurora PostgreSQL, i.e. to exactly the stack Vula sits on |
| **Azure Confidential Ledger** | Hardware-backed (TEE) tamper-proof store | ≈ $3 / day per instance (~$90 / month) after the March 2025 price cut, Azure-only, and the verifier still trusts Microsoft's enclave |
| **immudb** (Codenotary, open source) | Immutable DB with built-in audit logging (v1.11, May 2026) | It *is* a new database: the customer must migrate or dual-write; Vula attaches to the Postgres they already run |
| Ledger tables in Azure SQL / SQL Server | Tamper-evident tables | Locked to Microsoft SQL; digests stored where the admin can reach them unless shipped elsewhere |

**Vula's position:** zero migration (attaches to existing Postgres / Supabase), completeness proofs, verification by
anyone with a public RPC, ≈ €2 / month of chain cost per log, and an open-source verifier the auditor can read.

## 4. Offer and pricing (hypotheses to validate in the pilot)

Open-core, so auditors can trust the checker:

| Tier | Price idea | Includes |
|---|---|---|
| **Verifier CLI** | Free, open source | `vula verify-log` / `reconcile`, anyone can audit any Vula log from the chain |
| **Starter** | ~€49 / month per log source | 1 Supabase/Postgres source, 5-min anchoring, dashboard, email alerts |
| **Team** | ~€199 / month | up to 5 sources, 1-min anchoring, real-time alerts, auditor read-only access, monthly integrity report PDF for the auditor |
| **Self-hosted** | annual licence, from ~€3k / year | runs fully in the customer's infra with their own Registry API instance (DCAP.Web) or Compellio Gateway account; SLA |

**Cost per anchor.** Every checkpoint is one Registry API update, which becomes one `push(bytes32)` transaction on the TAR
contract. The cost is per **log**, not per event or per source: one log can take several sources, and one anchor covers
every event since the last one. Heartbeat leaves arrive every minute, so a log anchors at **every** interval even when
nothing else happened. That is the price of making silence detectable.

*Chain cost (measured 2026-11-23).* We ran DCAP.Web's own DCAPv2 bytecode in a local Hardhat EVM:
`push` = **100,020 gas** (36 bytes of calldata), and creating the TAR = 1,451,292 gas (8.9 kB, paid once). Etherlink
charges an execution fee (gas × base fee, floor 1 gwei) plus an inclusion fee for posting the transaction to Tezos L1:
0.000004 XTZ × (150 + calldata bytes). Assuming the base fee stays at the floor:

| | Execution | Inclusion | **Total** | At ~$0.25 / XTZ |
|---|---|---|---|---|
| One `push` (one checkpoint) | 0.000100 XTZ | 0.000744 XTZ | **0.00084 XTZ** | ≈ $0.0002 |
| Creating the TAR (once) | 0.00145 XTZ | 0.0361 XTZ | **0.0376 XTZ** | ≈ $0.01 |
| One log, 5-minute anchoring (8,640 / month) | | | **7.3 XTZ / month** | ≈ $1.80 / month |
| One log, 1-minute anchoring (43,200 / month) | | | **36.5 XTZ / month** | ≈ $9 / month |

The inclusion fee is almost 90 % of the cost. It is fixed per transaction because the calldata is always one 32-byte
root, so a log with 10 events per interval costs the same as one with 10,000. The XTZ price is a mid-November 2026
range ($0.23–0.27) and moves. **Confirmed by the real receipts of the Shadownet run** (`pnpm anchor:report`): 844,020 gas
per `push` at 1 gwei = 0.00084 XTZ (Etherlink reports the L1 inclusion fee as extra gas). Etherlink mainnet's gas price
was also 1 gwei on 2026-11-30, so these figures carry over to production.

*Registry cost (still open).* The Compellio Gateway is a closed alpha with credits, and its pricing isn't public (we
checked compellio.com and docs.compellio.com on 2026-11-23). We ask Compellio for it (§9). For the negotiation we use
a ceiling: anchoring (chain + registry) should stay under 20 % of the tier price.

| Tier | Anchors / month | Chain cost | Max Gateway price per update that keeps anchoring < 20 % |
|---|---|---|---|
| Starter €49, 1 log at 5 min | 8,640 | ≈ €2 | ≈ €0.0009 |
| Team €199, 1 log at 1 min (5 sources share it) | 43,200 | ≈ €8 | ≈ €0.0007 |
| Self-hosted | customer's own DCAP.Web | chain only | n/a |

If the Gateway prices updates above that ceiling, the lever is the interval: Starter at 15 minutes (2,880 anchors) or
anchoring only on new non-heartbeat events plus a fixed hourly liveness anchor. Both widen the exposure window (threat
model), so the customer chooses.

Partner angle for Compellio: every Vula customer is a recurring consumer of Gateway credits. Vula is a
cybersecurity channel for the Registry API.

## 5. First 3 target customers (SMEs) and larger accounts for later

The first three are SMEs where one person (CEO or CTO) can say yes, each matching a real case from §2.1. All are in
Prishtina and reachable through the same ecosystem (STIKK, Enterprise Europe Network KosInn). The contact person's
name goes on each line after the first reply; we don't guess names.

| # | Company | Angle / real case it matches | Why they feel the pain (evidence) | User / buyer | First contact route |
|---|---|---|---|---|---|
| 1 | **Kosbit** (50–249 staff) | Managed services with admin access to client systems · *First Republic Bank case* | Managed services, systems integration, BPO and penetration testing for large telecom clients *(self-reported: approved global vendor of AT&T)*; named among the IAOP World's Best Outsourcing Providers. Their clients' auditors need proof that the provider's admins didn't alter records; Vula turns "trust us" into a verifiable claim | User: service-delivery / operations lead. Buyer: CEO or CTO | Kosbit publishes partnership requests on the Enterprise Europe Network; answer through EEN KosInn, then a 20-minute demo |
| 2 | **Detay Tech** | SaaS: ERP / CRM, fintech, education · *Stradis case (edited records), Ubiquiti case (dev with prod keys)* | *(self-reported)* builds ERP/CRM, fintech and education software for clients in CH, DE, AT and the US, so it answers EU security questionnaires where "how are audit logs protected?" is a standard question | User: lead developer / DevOps. Buyer: CEO or CTO | STIKK directory / website contact → direct email with the Stradis case as the opener; 15-minute demo |
| 3 | **Appstellar** (25+ staff) | Fintech and health-tech projects · *Stradis case, First Republic Bank case* | Builds products for regulated clients (finance, health) where a silently changed balance or patient entry is a legal problem, and a small team means few people hold production access | User: tech lead. Buyer: founder / CEO | Direct email via website / LinkedIn (check UIBM alumni first); 15-minute demo |

**Larger accounts, year 2, through partners and references** (longer cycles, procurement, group CISOs). We keep the
research because they are the upsell once 2–3 SMEs are references:

| Company | Angle | Why they feel the pain (evidence) | User / buyer | First contact route |
|---|---|---|---|---|
| **ASEE SH.P.K**, Asseco SEE in Kosovo (Asseco SEE acquired Pronet, which Kosovo's investment agency called the country's largest IT company) | IT supplier to finance and payments | Certified to ISO/IEC 27001:2022 (MSECB) for internal IT, software development and data storage, so its logging control (A.8.15) is audited every year. The Asseco SEE group serves the financial, payment and public sectors, which fall under the CBK ICT risk rules (§3) | User: ISMS / security team. Buyer: country management with the group CISO | Email through the company's public contact asking for the ISMS owner, framed as "audit-proof evidence for 8.15"; follow up at STIKK events |
| **Kosova Information Technology (KIT)** (since 2004, STIKK member) | Software house building public-sector record systems | *(self-reported)* 25 systems in use across Kosovo, including in ministries and government agencies (eHMS health system, gun management, time attendance). Records like these are insider targets, and disputes need independent evidence | User: KIT's delivery team. Buyer: KIT management, which resells Vula as a feature; end customer: the ministry's IT unit | STIKK member directory → direct email; pitch Vula as an add-on that strengthens their government tenders |

**Design partner for pilot #1: University "Isa Boletini" Mitrovicë (UIBM).** Our demo story is their real process:
exam grades are posted in the university's SMU (Sistemi i Menaxhimit Universitar) within fixed windows set by the
academic calendar. User: SMU administrators. Buyer: the rectorate. Reach: our own faculty (warm). The University
of Prishtina's in-house SEMS, which also has a grading module, is the next university target.

### 5.1 What a UIBM professor told us (in-person conversation, week of 30 Nov 2026)

We talked with a professor at UIBM (name withheld until they agree to be named) and asked how grades and the system behind them are handled today. What
we heard (one person's view, to confirm with the SMU administrators and the rectorate):

| What we heard | Why it matters for Vula |
|---|---|
| **The servers belong to the vendor.** SMU is run and maintained by an outside company; the university has very few servers of its own. | The university doesn't control the machines that hold its grades. Today it has to trust the vendor's word that nothing was changed. |
| **People can change grades**, and it isn't clear who could check afterwards. | This is our demo story (§2.1, University of Iowa case), confirmed by someone on the inside. |
| **The vendor's staff can reach sensitive data** (grades, students' personal data), and the university can't see what they do. | Vula's pitch here: *the vendor keeps running the servers, the university gets proof.* The verifier needs only a public chain RPC and our open-source code, not access to the vendor's servers. |
| **The monthly maintenance fee is already too high.** | Vula can't be another big bill. It has to cost a fraction of the maintenance fee and run on hardware the university already has. |

**How it would integrate with a vendor-run SMU.** Vula needs read access to the grade data and its audit trail. Two
ways, depending on what the vendor allows:

| Option | Who runs what | Trade-off |
|---|---|---|
| **A. Vendor runs the collector** (preferred) | The vendor adds the audit triggers and a read-only database role, and runs the Vula collector next to SMU. Checkpoints are anchored on-chain; the university runs `vula verify-log` and `reconcile` itself, on any laptop. | Needs the vendor's cooperation. The lever is the contract: the university owns the data and can ask for this at the next maintenance-contract renewal ("audit events must go to a log the university can verify"). |
| **B. University pulls a read-only copy** | The vendor gives a read-only replica or a scheduled export of the grade tables; the collector, log server and DCAP.Web run on one of the university's own machines (Docker Compose, §3 of the README). | Less vendor work, but changes between two exports show *what* changed, not always *who*, and the exposure window is the export interval. Snapshot import is **not built yet**. |

**What SMU runs on (public signals, checked 2026-12-08, not confirmed by the vendor).** The footer of smu.umib.net
reads "© Unisoft 2026 - SMU Mitrovicë", and the same Unisoft credit appears on the SMU of the University of Gjakova,
so one vendor seems to serve several public universities (Prizren, Peja and the Kosovo Academy for Public Safety
also run an "SMU"). The site's HTTP headers say `X-Powered-By: ASP.NET` and `X-AspNet-Version: 4.0.30319` (.NET
Framework 4.x behind Cloudflare). That stack almost always uses **Microsoft SQL Server**, but the database itself isn't
visible from outside: we confirm it with the university's IT or Unisoft.

Honest limits for this partner: Vula collects from Postgres / Supabase today. If SMU runs on SQL Server, as the stack
suggests, it needs a SQL Server collector (built-in Change Data Capture or SQL Server Audit as the source, same leaf
format and Merkle log after that; not built, report §8). Upside: one Unisoft integration would cover every university
that runs SMU. Vula doesn't stop anyone from changing a grade. It makes every change permanent and
visible (who, when, old and new value), and it catches the cover-up: a deleted or edited audit row shows up in
`reconcile`, an edited Vula log fails `verify-log`. Only hashes go on-chain; grades and personal data stay in storage
the university controls.

**What it would cost UIBM** (from the measured costs in §4):

| Item | Monthly cost |
|---|---|
| Chain: one log, anchored every 5 minutes on Etherlink | ≈ €2 |
| Registry: DCAP.Web self-hosted on a university machine (no Gateway credits needed) | €0 |
| Hardware: collector + log server + DCAP.Web in Docker on an existing server or VM | €0 extra |
| Vula licence during the 6-week pilot (§7) | €0 |
| **Pilot total** | **≈ €2 / month** |

After the pilot we test the price (§7 week 6): Starter list price is ~€49 / month, and a design-partner / education
price is part of the test. The comparison the rectorate will make is against the vendor's monthly fee, so we ask for
that figure before quoting.

**Open questions for the next meeting:** confirm SMU's database (SQL Server?) and that Unisoft is the vendor; when the
maintenance contract renews; the monthly fee; who has database access today (vendor staff, university IT, both); whether a
read-only replica or export is possible; and whether the rectorate would sign a one-page letter of intent for the pilot
(`docs/outreach-kit.md`).

## 6. How we reach them

1. **Warm network first:** UIBM faculty (design partner above), then UIBM alumni at the companies below (check
   LinkedIn before writing; a warm intro beats a cold email). Outreach list of 10, SMEs first (1–6), larger
   accounts after (7–10). The SME motion is short: 15-minute demo with the closest §2.1 case → 1-day install on
   staging → 6-week pilot (§7) → Starter or Team:

   | # | Organisation | Segment | Hook |
   |---|---|---|---|
   | 1 | Kosbit | Managed services / outsourcing | Prove to clients that your admins didn't touch their records |
   | 2 | Detay Tech | SaaS, ERP/CRM, fintech and education *(self-reported clients in CH, DE, AT, US)* | EU customer security questionnaires |
   | 3 | Appstellar | Fintech and health-tech projects, 25+ staff | Audit-trail integrity for regulated clients |
   | 4 | UIBM (SMU) | University | Design partner: grades are the demo story |
   | 5 | LinkPlus IT | Enterprise apps and application management (Prishtina + Skopje, exporting since 2013) | Admin access to clients' production systems; attends KosICT matchmaking |
   | 6 | StarLabs | Software for international clients since 2015, incl. EdTech | Edtech records (grades, certificates) |
   | 7 | ASEE SH.P.K | IT for finance and payments, ISO 27001 | Independent evidence for logging control A.8.15 and CBK ICT rules |
   | 8 | Kosova Information Technology (KIT) | Public-sector software house | Tamper-evident audit as an add-on in government tenders |
   | 9 | University of Prishtina (SEMS) | University, in-house system | Same grade-integrity story at Kosovo's largest university |
   | 10 | Axians Kosovo Software Development & Consulting | Kosovo unit of VINCI Energies' ICT brand (ISO 9001) | The German side serves the public sector and critical infrastructure (KRITIS), so NIS2 requirements come down the chain |

   **Goal before submission (13 Dec):** 3 demo calls and one signed letter of intent for the 6-week pilot (§7),
   with the partner's written permission to name it in the submission. Status: §10.
2. **Ecosystem channels in Kosovo:** STIKK (Kosovo ICT association) member events, Innovation Centre Kosovo,
   Innovation and Training Park Prizren, and the KosICT B2B matchmaking run by STIKK with EEN KosInn (15-minute
   one-to-one meetings; the 2026 edition was 9–10 Oct, so we register for 2027 and ask STIKK for introductions now).
   Offer a 20-minute "can your admin rewrite your logs?" live demo.
3. **Compellio / BlockJump:** introductions to Compellio's partners and other challenge participants. Ask for
   Gateway credits for the pilots.
4. **Referral partners:** ISO 27001 consultants and certification auditors, who get asked "what tool do you
   recommend?" by every client they audit. Named in Prishtina: CISTCK Group (ISO 27001 consultancy since 2009,
   listed in Advisera's ISO consultant directory), IAL Global Consulting (ISO certification and cybersecurity
   *(self-reported)*), and Be Consulted (PECB partner, ran an ISO 27001 Lead Implementer course in Prishtina in Dec
   2024). MSECB, which certified ASEE SH.P.K, is the certification-body contact. Offer: a free `vula verify-log` run
   on a client's log as part of the 8.15 evidence, and a referral fee on paid tiers.
5. **Developer channel:** open-source verifier and quickstart on GitHub, a Supabase-focused write-up ("tamper-evident
   audit logs for Supabase in 10 minutes"), then an application to the **Supabase Partner Catalog** (Integrations).
   Listing is free and reviewed by Supabase. The product name can't contain "Supabase", which "Vula" already meets.
6. **Second market: Albania.** Law No. 25/2024 on Cybersecurity covers operators of critical and important
   information infrastructure (energy, transport, banking, health, digital), with registration at the national
   authority (now AKSK, formerly AKCESK) and an in-house CSIRT. A draft amendment for closer NIS2 alignment and fines
   up to 10 million lek went to public consultation on 23 Jun 2026. Same language, same pitch, one more regulator
   pushing integrity evidence.
7. **Funding and acceleration after the challenge:** the Western Balkan Accelerator Program (Startup Wise Guys with
   EBRD and the Swiss Entrepreneurship Programme), a 14-week programme for B2B startups from Kosovo and North
   Macedonia with cybersecurity as a focus area and a possible €50k convertible investment. The 2026 call closed
   18 May, so we apply to the next one. On the chain side, Fortify Labs (TZ APAC) funds Tezos and Etherlink startups
   with up to $1.3M. The 2026 cohort is running, so we target the 2027 intake.
8. **CERT angle (working in the PoC):** every tampering alert is shared as a STIX 2.1 incident through Compellio's
   BCBCTI (TAXII 2.1) and registered as its own TAR; KOS-CERT or a sector CSIRT verifies it from the chain with
   `vula verify-cti`, and sees only that tampering happened, not the underlying records. Who to talk to: KOS-CERT
   (hosted by the regulator ARKEP, Trusted Introducer accredited since 2017, constituency = licensed electronic
   communications operators), GovCERT XK (under the Agency for Information Society, for public-sector systems such as
   KIT's), and UBT CERT, Kosovo's first academic CERT (since 2017), as a friendly first tester for the university
   story.

### 6.1 Kosovo public sector: who funds, who uses, who checks

The government plays three different roles. We treat them separately, because a ministry that funds innovation is
not the same as an agency that would run Vula.

| Role | Institution | Why it fits | What we do |
|---|---|---|---|
| **Funder** | **Ministry of Industry, Entrepreneurship, Trade and Innovation (MINTI)** with KIESA, co-financed by Luxembourg (LuxDev) | Its **ICT Innovation Grant Scheme** (launched July 2026, €1.16M total) supports start-ups and MSMEs building innovative ICT products; start-up grants are €15–25k covering up to 80 % of the project. Applications go through e-Kosova and need a registered Kosovo company | Register the company, apply in the next round to fund the 6-week pilots and the Gateway integration. *Check the open call and deadline on minti.rks-gov.net first: the 2026 round may already be closed* |
| **User** | **Agency for Information Society (ASHI)**, which runs e-Kosova and hosts GovCERT XK | In 2025 the National Audit Office found missing application controls in e-Kosova that put **data accuracy and service integrity** at risk (15 recommendations); the diploma-recognition platform under ASHI was offline for months after personal-data breaches | Offer a free pilot on one service's audit trail, with GovCERT XK as the technical contact (the BCBCTI alert hand-off already works). Year 2, through KIT as tender partner, because public procurement is slow |
| **Checker** | **National Audit Office (ZKA)** | It audits exactly this ("is the data accurate, can we trust the records?") | Show auditors that `vula verify-log` needs only a public RPC and our open-source code, no access to the agency's servers. A ZKA auditor saying "we could use this" is a strong reference |

Nice fact for the pitch: Luxembourg co-funds Kosovo's ICT innovation grants, and Compellio is a Luxembourg company.

### 6.2 Worldwide: the same problem everywhere, sold without a sales team

The insider problem isn't local: all four cases in §2.1 are from the US. Outside Kosovo we can't do face-to-face sales,
so the global plan is **self-serve plus partners**, in this order:

| Step | Channel | Who buys | Status |
|---|---|---|---|
| 1 | **Kosovo / Albania exporters** (§5) selling to EU clients | Their EU clients' security questionnaires pull Vula into Germany, Switzerland, Austria, the US | Starts with the pilots |
| 2 | **Open-source verifier + Supabase Partner Catalog** (free listing, ~10M developers) | Any Supabase / Postgres SaaS startup anywhere: sign up, connect the database, pay Starter by card | Code is open; catalog application in 2027 |
| 3 | **Vanta integration marketplace** (free Integration Partner Program; needs a public integration with OAuth that sends evidence into Vanta) and **Drata technology partners** | SaaS SMEs worldwide doing SOC 2 / ISO 27001 through these compliance platforms: they see "audit log integrity: verified on-chain" as evidence next to their other controls | **Not built.** Build after the first paying customer |
| 4 | **EU via Compellio** (Luxembourg) and EU regulation: NIS2 in all 27 member states, DORA for banks' ICT suppliers | EU IT suppliers and fintechs; co-sell with Compellio's network, every customer consumes Gateway credits | Ask at Selection Day (§9) |
| 5 | **EU funding:** EIC Accelerator, with application support from Prishtina REA (Enterprise Europe Network Kosovo) | Pays for scaling, not for the first customers | After the first paid customers |

Who uses it worldwide (same buyers as §2, just more of them): SOC 2 startups in fintech, payroll / HR and health SaaS
where staff can change balances, salaries or patient records; managed-service providers with admin access to client
databases; edtech platforms issuing grades and certificates.

## 7. Pilot plan (6 weeks, 1–2 design partners, free in exchange for feedback and a reference)

| Week | Step | Exit criterion |
|---|---|---|
| 1 | Install collector + log server against the partner's **staging** DB; anchor to Etherlink testnet | First anchored checkpoint |
| 2–3 | Read-only capture from **production** audit tables | 2 weeks with zero false alerts |
| 4 | Partner's auditor (or an external one) runs `vula verify-log` on their own machine | Auditor confirms the evidence is understandable and usable |
| 5 | Red-team day: we run the attack scripts (delete rows, edit leaves, truncate, stop collector) on staging | Every attack detected within one anchoring interval |
| 6 | Review: price test (show the tier table), decide on paid continuation | Signed letter of intent, or a clear "no" with the reason |

Metrics we report: time to detect, false alerts per week, setup time (target < 1 day), cost per source per month,
willingness to pay.

## 8. Risks and how we handle them

| Risk | Mitigation |
|---|---|
| "Blockchain" scepticism | Present it as a public, append-only timestamp. Only hashes go on-chain, no tokens or crypto for the customer. |
| Privacy / GDPR | Raw events stay in the customer's own Supabase/Postgres; the chain only gets Merkle roots and checksums |
| Dependence on one registry | The same client works with the Compellio Gateway or a self-hosted DCAP.Web; the verifier needs only a chain RPC |
| Customer's system is run by an outside vendor (UIBM, §5.1) | Ask the vendor to run the collector (option A); otherwise a read-only replica or export on the customer's own machine (option B). The verifier never needs the vendor's servers |
| Attacker disables collection before acting | Heartbeat gaps raise alerts; documented honestly in the threat model |
| Cost at scale | One anchor covers thousands of events; the interval is configurable; cost is per log and fixed per anchor (≈ 0.00084 XTZ), not per event (§4) |

## 9. What we ask from Compellio

Gateway API key and credits for the PoC and 2 pilots, **Gateway pricing per TAR update** (to fill in the margin table in
§4), a review of our Registry API usage, and introductions to 3 IT companies in their network.

## 10. Validation so far

| Date | Organisation | What happened | Outcome |
|---|---|---|---|
| Week of 30 Nov 2026 | UIBM (a professor; name withheld for now) | In-person discovery conversation (§5.1): SMU runs on vendor-owned servers, the maintenance fee is already high, grades and personal data can be changed or seen by people the university can't check | Interested. Next: meeting with SMU admins / rectorate, ask for a letter of intent |
| | | | |

*(Fill in with real contacts only. Quote a company in the report only with its written permission, given in the
letter of intent.)* The email, call script and letter of intent we use are in `docs/outreach-kit.md`.

## 11. Sources (checked 2026-11-23; §3.1–3.2 added 2026-11-30; §2.1, §6.1–6.2 added 2026-12-06)

- MINTI / LuxDev ICT Innovation Grant Scheme (July 2026): https://luxdev.lu/en/news/luxembourg-and-kosovo-launch-ict-innovation-and-clean-energy-grant-schemes ·
  https://minti.rks-gov.net/en/?p=212194 (call PDF on minti.rks-gov.net, not reachable from our network on 2026-12-06; check deadline)
- National Audit Office on e-Kosova (2025): https://periskopi.com/en/2025/9/zka-kosovo-kosovo-platform-risks-integrity-data-accuracy ·
  diploma platform breaches: https://prishtinainsight.com/kosovos-diploma-recognition-platform-offline-for-months-after-personal-data-breaches-mag/ ·
  GovCERT XK as a unit of ASHI: https://govcert.rks-gov.net/assets/docs/GovCERT-XK_RFC2350_v1.0.pdf
- Vanta Integration Partner Program: https://developer.vanta.com/docs/guides/become-partner · Drata technology partners: https://drata.com/partners/technology
- EIC Accelerator support via EEN Kosovo: https://eenkosovo.eu/wp-content/uploads/2026/08/EEN_Kosovo_Quarterly_Newsletter_Issue_5_PUBLISHING_LAYOUT-1.pdf
- Compellio based in Luxembourg: https://corporatenews.lu/en/archives-shortcut/archives/article/2024/06/issuing-tokenized-credentials-with-compellio-s-new-service-almamint

- Real cases (§2.1): Stradis Healthcare (AJC): https://www.ajc.com/news/ex-vp-at-gwinnett-health-care-company-sentenced-to-federal-prison/YMASCF7UTNHWVMJLZ5LGGO4N3A ·
  First Republic Bank (US Attorney ND Cal, Dec 2023): https://www.justice.gov/usao-ndca/pr/disgruntled-cloud-engineer-sentenced-two-years-prison-intentionally-damaging-his ·
  Ubiquiti (US Attorney SDNY, May 2023): https://www.justice.gov/usao-sdny/pr/former-employee-technology-company-sentenced-six-years-prison-stealing-confidential ·
  University of Iowa (US Attorney SD Iowa, Aug 2018): https://www.justice.gov/usao-sdia/pr/former-student-sentenced-causing-damage-university-iowa-computer-network

- ASEE SH.P.K ISO/IEC 27001:2022 certificate: https://asee.io/asee_sh-p-k_-iso_certificate_2701_2022
- Pronet acquisition by Asseco SEE, Kosovo IT sector overview (KIESA): https://kiesa.rks-gov.net/desk/inc/media/BEDE5030-9831-4C90-942B-F17DC45D09CB.pdf
- Kosbit profile: https://clutch.co/profile/kosbit · IAOP Global Outsourcing 100: https://www.prweb.com/releases/kosbit-named-to-the-2019-best-of-the-global-outsourcing-100-r--875389729.html
- KIT member profile (STIKK): https://stikk.org/en/?p=7720
- SMU UIBM (footer "© Unisoft 2026 - SMU Mitrovicë"; HTTP headers checked 2026-12-08): https://smu.umib.net/ ·
  SMU Gjakova (Unisoft credit): https://smu.uni-gjk.org/ · SMU Prizren: https://smu.uni-prizren.com/ · SMU Peja: https://smu.unhz.eu/
- UIBM academic calendar 2024–2025 (grade posting in SMU): https://umib.net/wp-content/uploads/2024/09/Kalendari-akademik-2024-2025.pdf
- University of Prishtina SEMS: https://fim.uni-pr.edu/page.aspx?id=2%2C22
- LinkPlus IT: https://clutch.co/profile/linkplus-it · Axians Kosovo ISO 9001: https://www.axians.de/app/uploads/sites/72/2025/11/Axians-Kosovo-Software-Development-Consulting-9001-EN_03.08.2023_Z-IMS-00206-EN_1.00.pdf
- Detay Tech: https://www.goodfirms.co/company/detay-tech · Appstellar: https://therecursive.com/?p=21334
- CBK Regulation on ICT and Security Risk Management: https://bqk-kos.org/wp-content/uploads/2024/12/15_REGULATION-ON-ICT-AND-SECURITY-RISK-MANAGEMENT.pdf
- CBK Regulation on Information Systems and Cyber Risk Management (2025): https://bqk-kos.org/wp-content/uploads/2025/09/ENG-Rregullore-per-sistemet-e-informacionit-1-1.pdf
- Law No. 08/L-173 on Cyber Security: https://cybilportal.org/publications/kosovo-law-no-08-l-173-on-cyber-security
- KosICT 2026 B2B matchmaking (STIKK + EEN KosInn): https://www.b2match.com/e/kosict-2026
- Etherlink fees (execution + inclusion fee formula, 1 gwei floor): https://docs.etherlink.com/network/fees
- Gas figures: DCAPv2 creation bytecode from DCAP.Web `Contracts/ContractDefinition/DCAPv2Definition.cs`, run in Hardhat
  2.29.1 (in-process EVM), 4 pushes measured. XTZ price: mid-November 2026 range from CoinMarketCap / bitcoin.com
- Compellio (no public Gateway pricing): https://compellio.com/ · https://docs.compellio.com/
- Supabase Partner Catalog: https://supabase.com/docs/guides/integrations/supabase-marketplace
- Albania Law No. 25/2024 on Cybersecurity: https://www.pwc.com/al/en/Publications/Law_On_Cybersecurity.html · draft
  amendment: https://albaniandailynews.com/news/albania-proposes-cybersecurity-fines-of-up-to-10-million-lek-for-critical-infrastructure-operators
- Western Balkan Accelerator Program: https://stikk.org/call-for-applications-western-balkan-accelerator-program-opens-for-startups-in-kosovo-and-north-macedonia/
- Fortify Labs 2026 cohort: https://coinpaper.com/11975/fortify-labs-opens-applications-for-2026-cohort-offering-high-touch-support-and-up-to-1-3-m-in-funding-to-web3-builders
- KOS-CERT (Trusted Introducer): https://www.trusted-introducer.org/directory/teams/kos-cert.html · GovCERT XK:
  https://govcert.rks-gov.net/contact.php · UBT CERT: https://csp.ubt-uni.net/en/contact/
- ISO 27001 consultants: https://marketplace.advisera.com/albion-bikliqi · https://pecb.com/de/partnerEvent/84718
- Insider incidents, 67 days to contain (Ponemon / DTEX 2026, large organisations):
  https://ponemon.org/news-updates/blog/security/lessons-learned-from-the-2026-global-cost-of-insider-risks.html ·
  https://www.dtex.ai/blog/2025-cost-insider-risks-takeaways/
- ISO Survey 2024, ISO/IEC 27001 ≈ 96,700 certificates (via SGS brochure; official data on IAF CertSearch):
  https://www.sgs.com/-/media/sgscorp/documents/corporate/brochures/sgs-iso-iec-27001-information-security-management-systems-overview-en.cdn.en-NG.pdf ·
  https://www.iso.org/the-iso-survey.html
- Supabase developers (~10M, June 2026): https://techcrunch.com/2026/06/05/supabase-doubles-valuation-to-10b-in-8-months/ ·
  3.5M databases (Apr 2025): https://fortune.com/2025/04/22/exclusive-supabase-raises-200-million-series-d-at-2-billion-valuation/
- Kosovo ICT exports 2024 (€347.4M, +21 %): https://www.institutigap.org/news/3433 · STIKK IT Barometer 2023–2024:
  https://stikk.org/en/stikk-publishes-the-kosovo-it-barometer-2023-2024/
- Amazon QLDB end of support (31 Jul 2025): https://www.infoq.com/news/2024/07/aws-kill-qldb ·
  https://www.dolthub.com/blog/2024-08-12-qldb-deprecated-alternatives/
- Azure Confidential Ledger price cut (~$3/day per instance from 1 Mar 2025): https://mc.merill.net/message/AZ483402 ·
  https://azure.microsoft.com/pricing/details/confidential-ledger/
- immudb 1.11 audit logging + PostgreSQL compatibility (May 2026):
  https://www.businesswire.com/news/home/20260505298955/en/Open-Source-Tamper-Proof-Database-Adds-Immutable-Audit-Logging-And-Expands-PostgreSQL-Compatibility
