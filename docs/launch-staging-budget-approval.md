# Live testing budget and exposure ledger

**Owner approved 21 December 2026 · GBP 20 total across G1–G7 · GBP 5 initial allocation.** Cumulative across sessions and billing months, including tax. No fixed gate shares. £3 must remain reserved for contingency and cleanup, leaving at most £17 for routine work. No deployment follows from this approval. [One deployment decision](staging-approval.md).

## Workflow startup cost

**Not selected as sole startup protection.** [Google pricing](https://cloud.google.com/workflows/pricing) counts successful, failed and retried steps. Requests to Google APIs under *.googleapis.com are internal. Waiting for a callback is external. Monthly free allowances are shared across the account. The empty staging service list provides no credit evidence.

[Model](../tools/s1_cost_scenarios.py) each category separately in increments of 1,000. With no free allowance assumed, 1,000 internal steps alone cost USD 0.01, or 2p rounded up using the existing illustrative exchange rate and tax. Adding one external callback makes USD 0.035, or 5p total. At 5,000 internal and 2,000 external steps the comparison is USD 0.10, or 12p. These are examples only. Actual step bounds need the reviewed definition including failures and retries. Reserve logging, downstream operations, transfers, cleanup and tax separately.

[Workflows limits](https://cloud.google.com/workflows/quotas) allow 100,000 steps in one execution and a duration of up to one year. Those limits are too large for this trial. For one execution entirely in one billing month, with no free credits and standard rates, 100,000 internal steps would model £1.20. Across all integer splits of those steps the two-category maximum is USD 2.51 (for example, 999 internal and 99,001 external), or £3.02 rounded up. Adding this sensitivity to the existing £3.58 five-scan scenario gives £6.60, above £5. This is a stress case, not a forecast. Multiple executions, downstream charges, nonstandard terms or month boundaries require separate accounting. Even a zero-step-charge scenario leaves the downstream costs.

This option would replace startup supervision only. The figures do not establish a free or protected first action. Hold if any first cost lacks independent coverage. Preserve the £4 routine ceiling and at least £1 cleanup inside £5, £20 overall and £3 protected contingency.

## Independent observer scenario

Use the [consolidated cost decision](gate-1-owner-decision.md#cost-decision) for the updated secret and inert-task illustration. The original figures below are its baseline. Do not add the two totals.

[Reproduce locally](../tools/s1_cost_scenarios.py) with `python3 -B tools/s1_cost_scenarios.py`. The model retains USD 0.089 of earlier non-build quantities including the 1,200-second controller. Replace the fifth build with a trusted externally prepared image. Assume four serial ten-minute [builds](https://cloud.google.com/build/pricing) USD 0.24 plus 0.03 margin. Two additional [Run jobs](https://cloud.google.com/run/pricing) at 1 vCPU and 0.5 GiB for 3,600 and 4,500 seconds model USD 0.08208 and 0.10260 at USD 0.0000228/s. No retries. Budget USD 0.005 for 10,000 [time series returned](https://cloud.google.com/stackdriver/pricing), 0.125 for 0.25 GiB single-copy logs, 0.12 for 1 GiB [transfer](https://cloud.google.com/vpc/network-pricing) and 0.055 for additional storage and operations. No Pub/Sub trial, VM, connector, external address, NAT or paid reviewer.

Subtotal USD 0.84868 plus USD 0.26 per [standard scan](https://cloud.google.com/artifact-analysis/pricing). Illustrative £1 per USD and 20% tax with total rounded up to pence, assuming no prior exposure or free tier.

| Scans | Routine | Including £1 initial cleanup provision | Status |
|---|---:|---:|---|
| 0 | £1.02 | £2.02 | Sensitivity only. Never disable required scans. |
| 5 | £2.58 | £3.58 | £1.42 routine margin if all assumptions hold |
| 9 | £3.83 | £4.83 | Only £0.17 margin |
| 10 | £4.14 | £5.14 | Hold |

**Loss of build supervision sensitivity, 21 December.** [Hosted review](s1-private-run.md#samsung-only-supervision) identified an unverified ten-minute assumption. At the model rate, replacing one ten-minute build with 60 minutes adds 50 × USD 0.006 × 1.20 = £0.36. At five scans that gives £2.94 routine or £3.94 including cleanup. Stop all later submissions on the first failure. A separate conservative price comparison allowing 60 minutes for each of the three managed builds gives £4.66 including cleanup, leaving £0.34 before earlier charges or omitted costs. This comparison does not authorise extending any window. Actual managed defaults, machine, queue expiry, extra storage and independent recovery remain unverified. Keep scans enabled. Preserve the £3 contingency outside these figures.

No approval estimate until actual London GBP rates, tax, billing tier, scanning count, automatic dependencies, prebuilt upload and operator startup, network routes, retained data, audit copies, stable measurement coverage and cleanup are bounded. This excludes later connected testing and does not predict total gate expenditure. A separate paid observer to protect bootstrap would need a revised calculation. Apply a lower stop threshold where cancellation or metering delay could exceed the margin.

## Current ledger

**21 December 2026 · Owner billing overview · planning only.** For 1–21 December 2026 the overview displayed £0.00 cost, £0.00 savings and £0.00 forecast. The top project was Boustio Staging at £0 (whole pounds). Device times 22:24–22:25, time zone unconfirmed. The account also covers another project. No project-only filter, exact project pence or unposted amount was established. Preserve these observations separately from the live spend record. No free allowance or absence of pending costs inferred.

**Reservation decision · HOLD.** At most £4 covers prior posted costs, unposted commitments and new routine costs. Keep at least £1 for cleanup inside £5, £20 total and £3 protected. The illustrative five-scan case at £3.58 including cleanup leaves at most £1.42 for earlier or omitted costs. The longer-build comparison at £4.66 leaves £0.34. Neither establishes a ceiling. Require bounded costs and a staging-only reading no older than 15 minutes before admission.

**21 December 2026 · S1-B1 adopted.** The owner retained £5 initially, £20 overall and £3 protected. No trial, new alert configuration or spend authorised by the governance decision. Current expenditure will be provided separately. Carry prior amounts as historical observations only. Apply gross costs including unposted commitments, reviews at £5/£10/£15 and the independent operational safeguards.

**21 December 2026 · [Billing Support response](owner-verification.md#google-cloud-billing-support-response).** Eligible checks may fit shared free allowances. No new balance, entitlement, threshold or delivery verified. Enquiry complete. No changes, new expenditure or active trial. [S1-B1](owner-verification.md#s1-b1-billing-evidence-sequencing) was subsequently adopted for governance only.

**21 December 2026 · owner sequencing amendment accepted in principle.** Keep Google delivery for G7 and require verified [independent alarm evidence](s1-private-run.md#independent-expenditure-monitor) before S1. No deployment, IAM change or expense. [Current scenario](#independent-observer-scenario) replaces earlier figures for planning.

**21 December 2026 · [Delivery and exposure review](staging-approval.md#delivery-decision-and-owner-action).** No new Cloud activity. The £10 monthly alerts and £20 cumulative authorisation are distinct. Keep the original monthly settings. Trigger receipt remains unverified. No paid enquiry or IAM change. [Google pricing](https://cloud.google.com/build/pricing) lists e2-standard-2 at USD 0.006/min and [standard Pub/Sub throughput](https://cloud.google.com/pubsub/pricing) at USD 40/TiB beyond the shared allowance. No remaining allowance or GBP conversion assumed as fact.

**21 December 2026 · 13:40:38 UTC.** Original notification trial blocked before provisioning. No test resources, temporary grants, budget changes or cleanup obligations created. No trial expenditure initiated. No new billing readback. Preserve £0.01 inside £5 and £3 contingency inside £20. No Deny Admin request.

**21 December 2026 · 13:26:23 UTC.** Read-only grant review only. No trial resources, permissions or notification link created. Cleanup clock has not started. No new expenditure evidence.

**21 December 2026 · staging Pub/Sub baseline.** Owner Cloud Shell showed zero topics and zero subscriptions before setup. No temporary resources created. No timer started. Counts provide no new GBP reading.

**21 December 2026 · 13:20:07 UTC.** Notification trial stopped before creation on inherited allow grants. £0.01 planning allowance untouched by trial. No cleanup window started, no new cost readback and no authority to change project policies.

**21 December 2026 · 13:17:23 UTC.** Read-only preflight completed. No trial names in staging. IAM review pending. No trial resources created, no cleanup clock started and no new billing reading.

**21 December 2026 · expanded Applies to evidence.** Monthly specified-amount Firebase Project boustio-staging explicitly applies to Project “Boustio Staging”. Owner screenshot confirms saved single-project scope. Previous £0.00 report remains unfiltered. No creation time, delivery, cleanup or final cost recorded yet.

**21 December 2026 · owner console readback, device times.** At 12:58 two projects showed the same billing display name. This does not establish account identity or shared remaining allowances. At 13:01 the 1–21 December report displayed £0.00 with no visible project filter or freshness timestamp. At 13:03 the budget editor showed both role email options checked and Monitoring email and Pub/Sub unchecked. No receipt established. Keep the alerts budget intact. Reconcile a staging-only baseline before execution.

[Owner-approved notification test only](staging-approval.md#samsung-actions-now) · £0.01 planning allowance within £5. No resources created or spending initiated here. Staging-only scope required before change. £20 total and £3 reserve unchanged. [Standard Pub/Sub throughput](https://cloud.google.com/pubsub/pricing) first 10 GiB per billing account monthly free, then USD 40/TiB. At 1 MiB aggregate billable throughput after minimums, about USD 0.000038 beyond allowance. This illustration excludes transfer, retention, retries, currency conversion and applicable tax. Check actual rates and usage. Neither this assumption nor a 24-hour manual cleanup target caps spend. No new API, scanning, build or runtime included.

**21 December 2026 · 12:27:24 UTC · owner Cloud Shell evidence.** [Account scope script](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/0491ee7ff83455a6a2c202cffc20e13fdea47571/verification/s1/account_scope.py) checksum OK. Pub/Sub, Logging and Monitoring were listed. Billing Budgets API, Cloud Build, Compute, Run, Artifact Registry, Secret Manager, Container Scanning, Container Analysis and On-Demand Scanning were unlisted. Two active project sinks, zero additional active project sinks and 30 days of global default log retention. No matching proposed notification names listed. No linkage, receipt or charge is established by these results.

Keep the single-copy, standard-retention planning assumption for now. No evidence of extra project sinks or extended global default retention. Retain ingestion and scanning allowances pending actual build configuration and billable volumes. No Pub/Sub service activation is needed. Do not assume account-wide free allowance, current spend or that no other topic is connected. Existing email preferences stay unchanged.

**Operational scenarios, 21 December · HOLD.** Existing base USD 0.389 plus USD 0.03 build margin, 0.25 GiB single-copy [logging](https://cloud.google.com/stackdriver/pricing) at USD 0.50/GiB, 1 GiB [network](https://cloud.google.com/vpc/network-pricing) at illustrative USD 0.12, 1 MiB aggregate basic [Pub/Sub](https://cloud.google.com/pubsub/pricing) at USD 40/TiB and USD 0.005 extra storage operations. [Standard scanning](https://cloud.google.com/artifact-analysis/pricing) at USD 0.26/scan. Using illustrative £1/USD and 20% tax, rounded up, zero scans £0.81, five £2.37, ten £3.93 and eleven £4.24. These are sensitivities only. Do not turn off security scans. Eleven already exceeds the initial routine limit. Even five leaves only £1.63 of routine margin before other charges.

Pending actual GBP SKUs, tax, independent host and producer duration, number of generated images, logging copies, retention, delayed billing and possible additional API effects. Basic Pub/Sub first 10 GiB per billing account per month may be free. No allowance assumed. No deployment approval until conservative exposure fits the ledger. Never use a test alert as a cost cap.

**Temporary controller proposal · HOLD.** No existing host. [Updated session illustration](s1-private-run.md#one-session-cost-model) adds USD 0.0923 to the earlier subtotal, approximately £0.47 in total for modelled quantities. Independent publishers and build supervision remain unpriced. No authorisation or new cloud activity. Existing programme limits unchanged.

**S1 Direct VPC revision · HOLD.** [Model and controls](s1-private-run.md#one-session-cost-model). No cloud charges initiated by this preparation. £0.00 reported 1–21 December is historical with unconfirmed filter. Owner reports £0 current spend and no alert received. Project attribution, pending exposure, unpriced extras and delivery remain unverified. Modelled items about £0.36 for one session. No funds released. The offline template deliberately withholds clearance. No live billing reader or alert receiver is connected here.

**Owner configuration check complete · 21 December 2026, reviewed 10:25 UTC.** The expanded list shows Boustio Staging (`boustio-staging`) as the sole checked project under All projects (1). The fourth row shows £10 at 100% Actual. Combined with earlier observations, the £10 monthly alerts-only budget covers all services with actual triggers at £5, £9 and £10 and a forecast trigger at £8. Both email recipient groups are selected. Recheck scope if billing links change. This account-wide setting could include future projects.

Delivery, an independent stop and the separate cost report’s project filter remain unverified. Do not incur charges to generate an alert. No change to the £20 overall authority, £5 initial allocation or £3 reserve.

| UTC | Work | Known new chargeable operations | Posted cost | Pending usage | Next action | Decision |
|---|---|---|---|---|---|---|
| 21 Dec 2026 09:43 | S1 local preparation | None initiated | Unknown | Unknown | Three-component illustration ≈ £0.12, additional meters unpriced | HOLD |
| 21 Dec 2026 09:48 review | Owner dashboard observation for 1–21 Dec 2026 | None initiated | Unverified, displayed estimate £0.00 GBP | Unknown | View detailed charges filtered to boustio-staging and confirm alerts | HOLD |
| 21 Dec 2026 09:50 review | Detailed billing report for 1–21 Dec 2026 | None initiated | Report displays £0.00 total and £0.00 savings, staging share unverified | Unknown | Confirm Projects filter and budget alert coverage | HOLD |
| 21 Dec 2026 11:12 review | Owner update | None initiated | £0 reported, no metering timestamp | Unknown | No email received. Check delivery evidence without generating spend | HOLD |

**21 December 2026 · 09:51 UTC review.** The owner saw multiple billing accounts and one linked to the selected project. The project ID was outside the screenshot. Use the linked account and confirm boustio-staging in project scope before attributing costs or alerts. Account details withheld.

The detailed report corroborates the dashboard at displayed precision. Neither view shows the active project filter. Do not infer zero usage or exclude delayed charges from the displayed total.

The Samsung dashboard screenshot shows a billing estimate and no project selector or report filter. Capture timezone is unknown. No amount was entered as posted spend. The Cloud Run dashboard shortcut does not establish API availability or a deployed service.

**21 December 2026 · 10:46 UTC planning update.** [Private test job and routing proposal](staging-approval.md#private-route-amendment) increases the illustrative partial subtotal from £0.12 to £0.18. No chargeable operation initiated. No verified upper estimate for additional meters, so the tracker remains on hold.

No live billing feed is connected. Never report a zero balance from a lack of activity here. No background monitor is running. Preserve evidence of each review as a new row with posted, pending, next action and cleanup amounts and a dated redacted reference.

**21 December 2026 · 09:53 UTC review.** Budgets & caps lists a monthly specified-amount budget named Firebase Project boustio-staging with 50%, 90%, 100% and 80% triggers. The scope column is truncated. The amount, selected projects, actual versus forecast triggers and delivery remain unverified. Do not infer the £5 checkpoint or a hard cap from percentages alone.

**21 December 2026 · 09:54 UTC review.** The owner’s Edit Budget view appears consistent with the earlier £10 monthly observation, All projects (1), all services and two enabled email recipient groups. Monitoring email channels and Pub/Sub appear unchecked. The small image does not establish the selected project ID or which triggers use actual versus forecast spend. Confirm both privately. Delivery and independent stop remain unverified. Preserve the existing budget. Raising it to £20 would double a 50% trigger from £5 to £10. The cumulative testing allocation is separate.

**21 December 2026 · 09:57 UTC owner evidence review.** Close-ups confirm a specified £10 target and Alerts only selected. Spend cap enforcement is inactive. The visible rules are 50% (£5 actual), 80% (£8 forecasted) and 90% (£9 actual). The earlier list showed 100%, but its trigger type is outside these close-ups. Confirm that row and project membership without editing. Email delivery and an independent stop are still unverified. Keep the £10 monthly alert target separate from the £20 cumulative programme allowance. The £5 alert may arrive too late for S1. Preserve the pre-dispatch review and £4 routine planning limit.

**21 December 2026 · 10:01 UTC review.** The monthly £10 target covers All projects (1) and All services (1781). Savings programs and Other savings are selected, so applied credits may reduce tracked costs. Email alerts are selected for billing admins and users and for project owners. The fourth row confirms 100% (£10). The project identity and Trigger on 4 value remain out of view. This budget resets monthly and can include future linked projects. Keep the cumulative ledger separate. No delivery or independent stop evidence yet.

## Firestore location and quota

**21 December 2026 · 10:29 UTC review · Resolved.** Owner Cloud Shell returned `freeTier: false` and `locationId: europe-west2` for boustio-synthetic in boustio-staging. No free Firestore allowance applies to this database. Retain synthetic isolation. Never switch to (default) for cost savings.

[London Standard pricing](https://cloud.google.com/firestore/pricing) reviewed 21 December. Per 100,000 documents, US$0.039 for reads, $0.117 for writes and $0.013 for deletes. An example of 1,000 billed reads, 10 writes and 10 deletes (two seeds plus eight booking documents and their cleanup) costs US$0.000403. This is an illustration, not measured usage or an upper bound. Include additional transaction attempts, index reads, storage, networking, backups and taxes separately.

21 December 2026 · 10:27 UTC review. Both staging databases are in London, matching the proposed functions. Keep S1 confined to boustio-synthetic. [Google’s database metadata](https://cloud.google.com/firestore/docs/reference/rest/v1/projects.databases#Database) defines freeTier as a read-only eligibility flag for at most one database per project. Do not infer the recipient from the name or alphabetical list. The owner subsequently confirmed the flag above.

Completed metadata check in Cloud Shell with `gcloud firestore databases describe --project=boustio-staging --database=boustio-synthetic --format='yaml(locationId,freeTier)' --quiet`. No repeat required unless configuration changes. Do not enable APIs or expand access.

## Operating rule

1. Before starting, verify billing account scope, project, currency, starting balance, existing usage and remaining credits. Separate unrelated activity by project and time. If attribution is uncertain include it conservatively or hold. Track gross charges including tax and delayed usage without assuming credits. Carry forward prior months.
2. Independently monitor request counts, builds, start and stop times, telemetry freshness and remaining artifacts. Before every build, new batch or retry, at each checkpoint, after cleanup and when late charges post, reconcile cumulative posted charges and upper estimates for unposted use. Replace a pending estimate only once its corresponding charge posts. Never count the same usage twice. Recheck the next statement.
3. Keep the first exercise within £5 including cleanup. Plan at most £4 of routine work with £1 initial margin. Keep the overall £3 reserve untouched by routine work. Review at £5, £10 and £15, or before the next action would cross each threshold. Record the actuals, outstanding estimates, scope and decision before continuing. A review is not approval for another deployment. Suspend discretionary activity at £15. At £17 routine exposure stop all routine work, earlier if outstanding bills or cleanup require it. Protect containment and cleanup. No authority to exceed £20.
4. Stop immediately on uncertain cost, missing telemetry, unexplained usage or runaway billing. A separately authenticated operator must be able to halt the work and verify exit independently. [Budget alerts](https://cloud.google.com/billing/docs/how-to/budgets) are delayed. Never test alerts by spending. Preserve the existing £10 monthly budget with £5/£9/£10 actual and £8 forecast and require verified delivery. The £5/£10/£15 cumulative reviews and £17 routine boundary apply independently. Do not rescale or edit alerts. Monthly alerts cannot replace cumulative reviews. No budget change has been made.

## Using the tracker

Use a private copy of the [snapshot template](../verification/s1/spend.json). Record integer pence for cumulative posted, estimated pending upper bound, next operation upper bound and remaining cleanup upper bound. Use null for unknowns. The UTC observation is the time of checking billing, not a claim that usage has posted. Set telemetry verified only from independent observations. Record the last completed checkpoint as 0, 500, 1000 or 1500 and a distinct private reference per checkpoint in order. Reconcile references with ledger history before using them.

Run `python3 verification/s1/spend.py PATH_TO_PRIVATE_SNAPSHOT`. It reads no cloud APIs, rejects missing amounts or observations older than 15 minutes and reports the next review or stop. It does not operate the independent stop or authorise deployment. Even a fresh snapshot must account for billing lag. Keep raw billing details and identities private.

## Historical evidence only

Owner approved initial maximum planned staging test spend of GBP 10, with actual spend alert thresholds GBP 5, 9 and 10 (50%, 90%, 100%) and forecast alert required. Scope: boustio-staging only, not SalonBook Pro. This is a spending authorization ceiling, not a guaranteed cloud billing cap. No billing activation or paid test authorized until independent stop controls, bounded workload and alert delivery verification are arranged. Owner configuration evidence is below. Delivery and automatic cutoff remain unverified. All formal launch gates remain open.

## Owner observation — December 2026

The owner followed the Boustio Staging billing link and supplied a £10 monthly budget screen, all projects (one linked) and all services. It showed thresholds of £5, £8, £9 and £10, with email to billing administrators/users and project owners selected. The cropped trigger types do not establish which are forecast and actual. Confirm the planned 50%, 90% and 100% actual alerts and a forecast rule separately. The account overview showed £0 during 1–19 December. A different £5 budget screen cannot establish staging coverage.

No evidence of delivered alerts, automatic cutoff or a verified operator stop. Never spend to trigger a test alert. No paid tests, account linking, permissions, service activation or deployments are authorised by these observations.
