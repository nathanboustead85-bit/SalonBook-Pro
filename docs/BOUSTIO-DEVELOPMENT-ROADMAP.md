# Boustio development roadmap

Owner target for total completion **24 January 2027**. This is a planning target. It grants no launch approval. Follow the [permanent commercial requirements](BOUSTIO-PAYMENT-ARCHITECTURE.md).

## Launch decision · NO-GO

Prioritise the [seven-gate evidence checklist](phase78-8-review-handover.md#seven-launch-gates) before the feature backlog. Record the candidate revision, qualified findings, fixes and independent retests. Keep pilot consent and launch approval separate. The target date grants no authority to spend or activate services.

| Priority | Isolated work | Evidence still required |
| --- | --- | --- |
| 1. Stripe Billing | Reuse the commercial policy and lifecycle. Exercise hosted subscription requests, trial, invoice failure, recovery, renewal and cancellation locally. | Test-mode price and portal configuration, real test-mode subscription and invoice mapping, authentic signed deliveries, dunning and trial clock tests, payment method changes and entitlement reconciliation. |
| 2. Provider freedom | Test registration preference storage and the Android local profile. Default to setup later. | Authenticated Android synchronisation, audited manual payment entry and correction, device and accessibility checks. |
| 3. Stripe Connect | Exercise direct account routing, idempotent retries, refunds and event isolation with local fixtures. | Test account onboarding and capabilities, hosted checkout, remaining balances, tips, partial refunds, disconnected recovery, durable webhook inbox and settlement reconciliation across multiple businesses. |
| 4. Business reporting | Keep practice orders separate from money received. | Date filters, product costs and profitability, trends, financial exports and fee reconciliation. |
| 5. Mandatory pre-launch work | Continue [Smart Import and individual Boustio Shop](pre-launch-commercial-features.md) and the approved responsive website. | Import recovery and tenant isolation, order fulfilment and stock, provider sandbox evidence, complete security and regression review. |
| 6. Further native providers | Evaluate after Billing, choice and Connect. | Independent provider verification before advertising any integration. |

Local fixtures do not establish provider readiness. Keep all seven launch gates OPEN. Firebase Support's staging permission response remains a dependency. Continue isolated work while waiting. Review the January forecast weekly against test evidence, provider access and remaining integration work.

## Premium recovery checkpoint · 12 December 2026

The isolated hosting emulator stores one initial Premium attempt per synthetic business in its private preview collection. The owner can prepare or read the attempt through the authenticated `/api/premium-billing` POST route. The original trial deadline and server price are retained. A retry returns the recorded state. Only the internal fixture runner binds provider identifiers and processes signed test events. A paid fixture cannot grant access or affect customer payments.

The regression suite uses two Firestore clients, concurrent deliveries, failure followed by recovery, stale and conflicting events, an independent second business and unchanged trial data. Persistence is limited to the lifetime of the emulator data. No provider network request or real webhook endpoint is enabled.

Next, verify Stripe test-mode Checkout, portal and invoice metadata against a pinned API version. Exercise separate renewal cycles, out-of-order reconciliation, cancellation and interrupted provider requests before connecting any entitlement changes.

## Owner subscription controls · 12 December 2026

In the local business setup dashboard, choose **Manage practice subscription**. The view shows the current period and the initial invoice's activity. The owner can prepare the billing record, request one recovery review per failed invoice, schedule cancellation at period end and reverse it before expiry. Refresh after an interrupted request. Updates use a version check and write an audit entry. Requests for recovery are recorded locally. No automatic retry, provider portal, live charge or paid entitlement is enabled. Multiple invoice cycles and provider reconciliation remain outstanding.

## Recurring Premium simulation · 13 December 2026

The internal emulator clock advances one settled invoice at a time. The calendar anchor is the original trial end in UTC. Short months clamp to their last day without changing later anniversaries. Cancellation blocks the next cycle. Unresolved invoices pause advancement. Only verified test settlement closes a recovery request. The owner view groups activity by cycle and displays the latest state for each invoice. Test activity timestamps reflect processing time, separate from the simulated cycle date.

No background scheduler, real payment collection, entitlement extension, Stripe sandbox delivery or live credentials are involved. Provider test clocks, automatic retries and reconciliation against actual Stripe invoices are still required.

## Manual receipts · 13 December 2026

The test business dashboard records a single current receipt per confirmed appointment or fulfilled practice order. The server checks order totals. Appointment amounts are manually attested because preview services lack agreed prices. External methods are unverified. No collection, provider call or refund occurs. Do not add these totals to sales as the underlying transactions can overlap.

Owners can void an entry with a reason and re-enter it. The private revision history preserves the actor, method, amount and timestamp. Employee API access requires active membership and PAYMENTS_READ, with PAYMENTS_RECORD for recording. Corrections are owner-only. The preview fails closed above 500 documents in any input collection. Pagination, split payments, partial refunds and provider settlement matching remain outstanding.

## Owner financial reporting · 13 December 2026

Run a practice report from the test business dashboard. Inclusive UK dates filter active manual entries by their latest recording date and shop sales by fulfilment date. A matching manual receipt may have been entered outside that period. Matching is by business, order and amount. Manual receipts and sales overlap, so never sum the two. An unmatched order is a review item, not proof of non-payment. No bank settlement is verified.

Optional owner-only unit costs are captured at checkout. Gross profit is sales less product cost, before fees and overheads. Missing costs suppress affected profit figures. The CSV includes the same date range and breakdowns. The 500-document preview limit still applies. Live settlement reconciliation, tax calculations and production accounting exports remain outstanding.

## Expense and monthly reporting · 13 December 2026

The isolated owner dashboard accepts dated gross expenses, categories and optional recoverable VAT in GBP. Use zero for no recovery and leave unknown amounts blank. Each submission has a retry key. Voiding retains the original amount, owner, dates and reason. The 500-document limit includes voided entries. Record product costs only once at checkout, net of recoverable VAT.

Monthly comparisons use the selected date range and show months with activity. Income includes recorded appointment receipts and fulfilled orders once. Estimated net profit before income tax deducts product costs, gross expenses and the estimated VAT balance. VAT is a single-rate scenario on VAT-inclusive sales rounded to pennies per receipt or order. The non-registered option ignores recoverable VAT. Unknown treatment, missing costs or missing relevant input VAT suppress the affected estimate. This does not support mixed rates, tax adjustments or VAT filing. No payment or tax service is connected.

## Smart Import web practice · 13 December 2026

In the local owner dashboard choose a UTF-8 CSV or single-sheet values-only XLSX with up to 100 synthetic rows, 32 columns and 1 MiB. Suggested headers are Name, Email, Date, Start, Service and Staff. Use @example.test addresses. Leave the last four blank for contacts. Use future ISO dates, 24-hour quarter-hour starts and exact existing service and staff names for appointments. The browser parses the file locally. Only mapped fields are submitted. Never upload real personal data here.

Review the preview and approve within ten minutes. The emulator keeps a digest, rechecks conflicts and permissions, and commits the whole batch in one transaction. Retrying an approved batch with its token returns the original result. Imported practice contacts remain separate from authentication accounts. Owner calendar entries block overlapping slots. No messages or live bookings are created.

Outstanding work includes verified provider export formats, additional customer fields, preview metadata cleanup, larger batches and production privacy review. The existing Android import path is independent.

## Migration history and scheduling profiles · 13 December 2026

Download the customer or catalogue CSV from the import type selector. The catalogue also accepts values-only XLSX. Map service, minutes (15–480), price in GBP (up to two decimals) and staff. Use one row per pairing. Each new professional inherits business hours. The booking preview uses those profiles without granting accounts, membership or permissions. Existing service names require identical pricing and duration. Existing professionals are protected from edits. Preview limits are 100 records, 100 services and 100 staff per practice business catalogue.

The owner can review the latest 50 approved batches and explicitly confirm undo. Older batches without a record snapshot remain read-only. Undo runs in one transaction and keeps the batch history. It refuses changes to imported records, linked receipts including voids, later dependent bookings and staff references. Undo dependent batches first. These checks cover isolated practice data only.

## Smart Import practice batches and interrupted approvals

The owner workflow now accepts up to 400 mapped rows including at most 150 appointments. A batch must also fit the transaction and business limits. Legacy requests retain the 100-row limit. Use synthetic example.test contacts and fictional UK numbers in the 07700 900000–900999 range only. Contacts can include a preferred name, telephone and single-line notes. Separate first and last name columns are supported.

After a lost response, reselect the file with the same mapping. A business-scoped digest identifies the preview or completed approval. Recovery preserves the original ten-minute preview deadline and cannot restore an undone import. The browser does not persist the file for recovery.

Remaining work includes provider-specific formats, larger staged migrations, recovery record cleanup and review before any real data use. All seven launch gates remain OPEN.

## Customer directory exports

Practice imports support UTF-8 comma and semicolon CSV, tab-separated TSV and values-only XLSX. Quote header labels containing delimiters. Review inferred column choices before preview. Duplicate matches require manual selection. A synthetic Square-style directory fixture exercises first and last name, email address, phone number, nickname and notes. Unmapped reference IDs stay out of the request. Verification against current provider exports and larger staged migrations remain outstanding. This file reader does not connect to any provider.

## Staged practice directories

For 401–1,000 customer-only rows, the browser checks mapped emails and fictional phone numbers for duplicates across the file. Select groups of up to 250 contacts. Each group requires its own server preview and owner approval. Changing group or mapping clears the pending approval. Reselect the same file, mapping and group for recovery. Clear the file when finished.

The practice business limit is 1,000 total contacts including previously imported contacts. Capacity and existing records are checked per batch. A later rejection leaves earlier batches in place. Review history and undo individual batches if needed. The 400-row request limit, 150-appointment limit, 100-row catalogue limit and 1 MB file limit still apply. Larger mixed imports and real data remain outside this workflow.

## Subscriber storefront browsing

Within each isolated subscriber shop, search the listed product names and descriptions, filter by availability or sort by name and price. Clearing filters restores the business's catalogue order. Browsing uses the current shop response in memory and preserves basket quantities. The checkout server still checks price and stock. Live ordering and payments remain disabled.

## Individual storefront presentation

The practice business owner can save or clear a plain-text welcome message of up to 160 characters. Authorised product editors can assign a single optional category of up to 32 characters per product. Existing untagged items remain available under All categories. The storefront builds its filter from visible products only. Filters combine with stock and search without modifying the basket. The shop revision protects against concurrent edits. No live publication, payment or cloud permission changes are part of this stage.

## Featured products and packaging illustrations

Practice product editors can choose a pump bottle, dropper, tube or tin with the business initial. Leaving the illustration blank preserves text-only cards. Featured items appear first within the filtered results in catalogue order. Explicit name and price sorting override featured placement. Visibility and stock rules still apply. The server accepts only the four illustration identifiers. User photo uploads and external image links remain unsupported.

## Isolated product photos

Owners may add, replace or remove up to eight synthetic product photos per practice shop. The browser checks JPEG or PNG headers, file size (4 MiB), dimensions (8,192 per side) and area (16 million pixels). It fits the decoded image into a white 128 × 128 square and sends only RGB pixels. The emulator accepts fixed-length base64 pixels under the existing shop revision and ownership checks. The file, metadata and filename stay local. A photo overrides the illustration until removed.

Only listed products in an available practice storefront expose their thumbnails. Hiding a product retains its saved thumbnail for the owner. Clearing a photo takes effect on product save. This bounded emulator feature does not provision storage or enable production uploads. Production media storage, access review and retention remain outstanding.

## Practice collection, delivery and reservations

Collection is the default in the subscriber storefront. Owners can enable simulated delivery for their own shop. No address, charge, dispatch or payment is involved. The order method is recorded at checkout and appears on the owner's pending list and the customer's practice receipt. Older orders retain their original history.

A retry of the same order keeps its original method even if the owner later disables delivery. Changing the method under an existing order key is rejected. Available units exclude pending reservations. The owner sees reserved units across all pending orders. Fulfilment consumes the reservation and cancellation returns the units. Production shipping, rates and address handling remain outstanding.

## Practice inventory

The shop owner sees in-page alerts at three or fewer available units, including sold-out products. This initial threshold is fixed. Record deliveries as positive units, damage as negative units and count corrections in either direction. Available plus reserved units cannot exceed 9,999 per product.

The emulator records stock changes in the same transaction as product saves, adjustments, checkout and resolution. Fulfilment releases the reservation without deducting available stock again. Cancellation restores available units. The owner sees the latest 50 movement events, newest first. Earlier shop activity is not backfilled. No external notifications are sent.

## Product alerts, inventory valuation and margins

Owners can override the initial three-unit alert per product. The alert uses available units and includes the threshold itself. Zero alerts only when sold out. Clearing the field restores the default. Threshold-only changes leave stock history untouched.

The practice inventory panel includes hidden products and separates available and reserved units at current unit cost. A missing cost makes the displayed amount a known-cost subtotal. An explicit zero is a known cost. This is an operational estimate.

The date-filtered finance report uses fulfilled sales and costs captured at checkout. Product gross margin is gross profit divided by sales, rounded to two percentage decimal places. Missing costs or zero sales leave the margin unavailable and the CSV field blank. Fees and overheads are excluded.

## Financial period comparison

Select both UK dates to compare with the immediately preceding equal number of calendar days. Current and previous figures use the same VAT assumption. Income combines appointment receipts and fulfilled shop sales. Shop receipts never count twice. Changes are current less previous. Unknown values remain unavailable and percentage changes require a positive prior value.

The shop chart pairs up to eight intervals using one scale, including dates without sales. The final interval may be shorter. CSV exports include both windows and their paired sales amounts. Open-ended reports continue without comparison. These estimates use isolated practice data.

## Business performance

The isolated owner report counts active appointment receipts and fulfilled shop orders. Shop receipts are excluded from combined income to prevent double counting. Average transaction value uses total income divided by the combined count, rounded once to the nearest penny. It can include deposits. Revenue shares use combined income. Shop gross margin uses fulfilled sales and checkout costs. Estimated net margin uses the existing VAT and expenses calculation. Unknown margins and empty averages remain unavailable. CSV fields are blank for unavailable figures.

## Outstanding website security verification

An owner-supplied screenshot reports incomplete protection for the Boustio Website reCAPTCHA key. The sender and key status remain unverified. Before launch, verify the alert independently in the official console, check approved domains, review Firebase App Check separately and test server-side enforcement for sign-up and booking abuse in isolation. Track Firebase Support's staging permission response separately. This entry changes no key, permission, deployment or launch gate.

## Transaction activity and margin comparisons

For a complete date range, the owner report compares counts and average values separately for appointment receipts and fulfilled orders. This helps distinguish changes in transaction volume from changes in spend. A receipt can be a deposit. Counts do not represent unique customers. Gross and estimated net margin changes use percentage points (pp). The CSV identifies each unit, preserves losses and leaves unavailable figures blank. Both periods use the same business records and VAT assumption.

## Appointment receipts by service and professional

The owner report groups the same receipts in two ways. Never add the two breakdowns. At recording time the server looks up service and professional IDs and names from the business's own booking and catalogue. Earlier receipts without attribution remain unassigned. Previous-period comparisons match IDs and include groups with no current receipts.

Owners can enter a direct cost in pounds when recording a practice appointment payment. The owner-only analysis shows receipts less recorded costs. Missing costs make the group's contribution unavailable. Deposits, overheads, payroll and tax limit what this estimate represents. It does not change net profit or create expenses. Continue recording actual expenses separately. Voids remove receipts from both views.

## Appointment activity by professional

Owner-only practice reports use appointment dates independently of receipt dates. For inclusive ranges up to 366 days, booked utilisation estimates the share of current scheduled minutes covered by non-cancelled appointments. Breaks and leave are excluded. Overlaps count once. Schedules are not historical timesheets. Missing capacity produces no rate.

Cancellations use all appointments as the denominator. Owners may mark confirmed visits from earlier UK calendar days attended, missed or unmarked. Only marked outcomes enter the no-show rate. Corrections are versioned and audited separately from booking and financial data. Rescheduling invalidates earlier marks for that visit. CSV exports contain aggregates only for this section.

## Customer retention and recorded value

Owner reports count distinct customers with marked attendance. A returning customer has an earlier attended visit before the selected start. Retention divides the number who attended in both adjacent equal periods by the visitors in the previous period. Both dates are required. Rebooking counts a later calendar day after the first attended visit in the period, either attended or confirmed for today or later. It can include bookings beyond the range and can change with cancellations.

Average recorded lifetime value divides cumulative linked appointment receipts and fulfilled shop sales through the end date by customers with either type of income in the selected period, including only those customers' history. Shop receipts are excluded to avoid double counting. This historical measure can include deposits and does not forecast future profit. Identity is business-scoped. Separate imported and registered identities are never matched by name. Unlinked visits and amounts are disclosed separately. No customer identifiers appear in these aggregate results or CSV rows.

## Owner loyalty preview

The isolated website uses sample rules only. A linked, confirmed appointment marked attended on a previous UK date earns one point. By default, five points can be exchanged for one simulated reward. By default, ten qualifying appointments confer practice VIP status regardless of spending. The authenticated business owner sees business-specific member references and the latest 20 redemptions. The ledger accepts up to 500 practice redemptions per business.

Balances reflect attendance corrections. Negative balances show a shortfall and prevent redemption. No customer account, discount, consent, subscription, payment or message is changed. This preview does not synchronise Android's local loyalty plan. Real benefits remain outstanding.


Owners can set the points per reward and visits required for VIP independently from 1 to 100 in the practice website. Each business has its own revision and audit history. VIP status updates immediately against historical attendance. A new cost applies only to future redemptions. Refresh after a conflicting edit or an interrupted save before retrying.

### Customer practice membership

In each practice shop, open My orders & receipts and sign in with the test account used for bookings. Joining reveals that account’s balance and VIP status for this business. Leaving hides the balance. Owner practice calculations continue independently, including past spending and corrected attendance. This is a visibility preference only. It grants no marketing permission or monetary benefit. Closing the panel, editing sign-in fields, leaving the page or reaching the two-minute timeout clears the view. Production enrolment, consent and retention policies remain open.

### Smart Import contact checks

For staged contact files of 401–1,000 records, preview and recovery check the complete mapped file locally before sending a batch. The first ten issues appear on screen. Download the full CSV for contact positions, fixed issue descriptions and first matches. Positions exclude the header and refer to parsed contacts, not physical spreadsheet lines. Correct the original file and reselect it. No automatic merging or deletion occurs. Existing business records and remaining field rules are still checked on the server per batch.

### Interrupted practice checkout

If the order response is lost, the subscriber storefront keeps the basket, method, account and order key together in memory. Re-enter the test password and choose Check order status. The emulator checks the signed-in customer's exact order in this shop without reserving stock or submitting a new order. A missing match returns the basket for review. An unchanged retry reuses the original key. After navigating away, sign in under My orders & receipts before reordering. This provides no payment or settlement confirmation.

### Connect partial refund simulation

The in-memory contract permits one outstanding refund per payment. Reuse the operation ID and amount after a lost response. A signed successful fixture changes the refunded amount. A failed or cancelled outcome releases the reservation and a deliberate new attempt needs a new operation ID. The Connect report separates pending, refunded and remaining refundable pennies from gross payments and net before fees. Subscription invoices remain separate.

### Isolated restart recovery

The default simulation remains in memory. The optional persistentSimulation fixture uses Node SQLite with a private local file per synthetic business. Initialise a fresh file explicitly and supply a separate 32-byte integrity key on every open. A transaction saves requests, reservations, audit history, event digests and balances together before returning. Retry with the original operation ID after an interruption. A missing or invalid file requires investigation. Never initialise a replacement as an automatic recovery step.

The fixture authenticates snapshots but does not encrypt them or detect rollback to an older valid copy. Use synthetic data only. This local test does not establish production durability. Provider sandbox deliveries, durable webhook intake for out-of-order events, settlement reconciliation and connection to the shop order ledger remain outstanding.

### Early Connect events and shop order review

For a prepared payment awaiting an intent ID, the simulator accepts up to 32 verified Connect payment outcomes. The SQLite option retains these across restarts. Binding the exact intent applies matching outcomes once. Mismatches and superseded failures remain in the audit history. An unknown reference or full queue rejects delivery for retry. The simulation does not queue unknown payments, refunds or Billing notifications.

Use prepareShop and reconcileShop only with trusted synthetic order snapshots including the parent business ID and document ID. The fixture recalculates line totals and uses the existing business-specific order reference. Review amount mismatches, pending refunds, cancelled orders with funds and fulfilled orders lacking simulated receipts. No order, stock or manual payment record changes. Reading Firestore directly, receiving real Stripe sandbox events and matching settlement fees remain outstanding.

### Practice order settlement review

The emulator-only reviewOrder adapter verifies the signed-in owner, business and subscription before reading a practice order directly from Firestore. It passes the document ID, business, status, total and lines to the isolated simulation. It does not update orders or record receipts.

A signed synthetic cumulative statement supplies the fee in GBP pennies. Net settlement equals gross payment less confirmed refunds and the fee. Missing statements, a pending refund or changed refund totals suppress the affected settlement and aggregate totals. The fixture event is internal. It does not establish Stripe fees, bank payouts or production webhook support. No browser endpoint is exposed.

### Owner settlement dashboard

The emulator report and CSV show simulated shop settlements by UK fulfilment date. A server-side test can explicitly save a reviewed snapshot for a fulfilled order. No browser input supplies payment outcomes. Figures show the last saved review, not live provider activity. Refresh snapshots after refunds or statement changes. Missing, invalid or unmatched reviews suppress totals across the selected period. Gross payments, refunds, fees and net settlement stay separate from income and profit. No bank payout is verified.

### Appointment payment simulation

Use prepareAppointment and reconcileAppointment with trusted synthetic appointment terms in GBP pennies. The balance request covers the full service price or the remainder after a confirmed deposit. Retry an unresolved deposit with the same reference before opening a balance request. A failed intent can still succeed. A change to the agreed price or deposit requires separate review.

For this fixture, a single optional tip follows full service payment. Service refunds flag review without automatically reopening a debt. Tip refunds leave service income unchanged. Cancelled appointments show no collectible balance and require review. These are provisional simulation decisions. No booking price is inferred from a manual receipt. Database-backed booking terms, hosted checkout, customer tip selection and provider sandbox verification remain outstanding.

### Owner appointment payment reviews

In the emulator, provision private synthetic price and deposit terms against the exact booking version. The owner-authorised review saves a payment snapshot without changing the appointment. Refresh reviews after payment changes. A changed appointment requires fresh terms and a new review. Do not reuse appointment IDs for different customers.

The dashboard and CSV group confirmed and cancelled bookings by scheduled date. Figures cover reviewed bookings only. Missing or stale reviews are excluded. Pending or failed attempts, cancellations and service refunds require review. Tips and service refunds are separate. Outstanding amounts exclude manual receipts and do not authorise collection. No totals are added to income. Automated review refresh, real booking terms and provider verification remain open.

### Business deposit policy

The owner practice website supports whole percentages from 0 (no deposit) through 100 (full payment), defaulting to 25. The isolated server records the rate when it creates test terms, rounds half pennies up and preserves existing terms. Stale edits require a reload. The owner may choose a fixed amount in pounds and pence instead. A service override takes priority over customer rules, then the business default applies. Returning means a linked appointment marked attended on an earlier date at this business. Unlinked customers use the new customer rule. Fixed amounts are capped at the booking price. Saved terms keep their original calculation. Real checkout remains outstanding.

### Subscriber booking payment preview

On the local emulator, signed-in customers selecting a subscriber appointment can review the server-calculated deposit and remainder or choose full payment. A zero deposit permits payment at the appointment. A zero catalogue price displays as unavailable. The server verifies availability, account, subscription, price and policy again before recording the selection on the synthetic booking. Changes require a fresh review. Confirmation records a preference only. It does not create a charge, provider session or paid receipt. Existing clients without the preview continue through the legacy test booking path. Live checkout, optional post-payment tips and real provider testing remain outstanding.

### Customer appointment payment summary

In the isolated subscriber booking flow, My appointments retains the selected business. The signed-in booking customer can view the latest version-matched practice review, including the service price, payments, refunds, outstanding amount and net tips. An optional tip preference requires an earlier UK day marked attended, full service payment, no refund, no pending review and no prior tip. Leaving the amount blank and closing skips tipping. An accepted choice is stored once per appointment, separately from payment totals. Reopening reads the saved selection. No checkout session, card data, transfer or tip income is created. Provider confirmation and automated review refresh remain outstanding.

### Practice receipts and review updates

The signed-in customer's payment summary offers a plain-text practice receipt with a scoped reference, service amounts, refunds, net tips and review time. Net paid excludes uncollected tip choices. Open summaries recheck every five seconds while visible and signed in. A refreshed download reflects the latest review. Previously downloaded files remain local snapshots.

The isolated receiveAppointment adapter verifies and applies simulated Connect payment and refund deliveries, then updates the Firestore review. Replaying a delivery can repair an interrupted review write. Unchanged outcomes preserve the review version. This adapter requires an authorised test owner and is not a public Stripe endpoint. Real receipts, provider deliveries and automatic background recovery remain outstanding.

### Printable appointment receipts (isolated practice)

Signed-in booking owners can print or save a branded PDF for the selected visit. The history lists confirmed simulated deposits, balances, tips and refunds in server recording order with UK times. Earlier snapshots without history show that detail is unavailable. Printing excludes account controls and unrelated bookings. These documents are simulations only and cannot serve as tax receipts. Provider sandbox verification remains outstanding.

### Appointment reconciliation report

Practice dashboards and CSV exports group payments by appointment date. Net receipts include net tips and deduct service refunds once, before fees. Missing, stale and inconsistent reviews are excluded and counted separately. Component refund amounts require complete transaction histories for all matched reviews. Shop settlements and manual receipts remain separate.

### Booking reconciliation details

The practice report lists exceptions by appointment date and time with a shortened receipt reference. Only verified flagged or cancelled reviews display amounts. Excluded entries show the reason and a suggested check. The view is read-only and keeps individual references out of aggregate CSV exports.

### Boustio Shop settlement details

The owner report groups fulfilled orders by UK fulfilment date within the selected business. Matched orders show gross payment, refunds, processing fees and net settlement. Unresolved orders show a short reference and guidance without statement amounts. Period totals remain unavailable until every order matches. This read-only simulation does not verify bank payouts or initiate payment or refund requests.

### Customer shop receipts

Signed-in customers can print one practice order or download itemised text. Current matched statements show simulated payments, cumulative refunds and the amount paid after refunds. Individual refund dates appear only when confirmed events reconcile to the refund total. Older statements may lack that history. Merchant fees and internal payment identifiers remain private. These simulations provide no proof of real payment or tax invoice.

### Shop returns and refund reviews

In the isolated shop a customer can request a whole-order return or refund review once per fulfilled order. Only the shop owner can approve or decline. Each transition records the authenticated actor and server time in a separate create-only event. Equivalent retries return the current case. Decisions do not initiate refunds, change sales or restock items. Item-level requests and provider sandbox refund execution remain outstanding.

### Item returns and isolated refund processing

One case per fulfilled order may cover a subset of quantities and a reason. Original line prices determine the amount. Approval permits separate owner actions to confirm receipt of saleable returns and to queue a simulated refund against a matched statement. Only the isolated fixture runner processes that queue. A signed matching refund outcome establishes the result and a fresh statement is required for updated receipt amounts. No live provider calls or automatic restocking.

### Shop return activity in financial reports

Owner reports use the UK fulfilment date to select orders and show current case outcomes. Requested value includes declined requests. Reconciled values require a matched statement with a unique matching confirmed event and a complete refund total. They are already included in settlement figures. Restored quantities and dates come from the recorded return case. CSV exports include aggregate figures only for this section.

### Shop profitability after refunds

The owner dashboard and CSV show product revenue after matched refunds and gross profit before fees, VAT and overheads. Returned inventory reduces cost only after restocking, using original unit costs. Unallocated partial refunds on multi-product orders suppress affected revenue and margins. Missing costs leave profit unavailable, and zero revenue has no percentage margin. These estimates do not alter sales, settlements or tax calculations.

### Shop performance and stock planning

The owner inventory panel ranks current products by fulfilled units in the last 30 days, less confirmed restocks from those orders. Estimated sell-through uses net units divided by net units plus available and reserved units. Under 20% flags visible stocked products for review. Recommendations use 14 days of net sales rounded up or one above the configured alert, capped by inventory capacity. Hidden products and products without net sales receive no suggested purchase. No automatic ordering occurs.

### Appointment date and time migration

Practice CSV, TSV and values-only XLSX imports accept explicit day-first or month-first dates using slash, dot or hyphen separators with four-digit years. The default accepts ISO calendar dates and Excel serials. Local 12-hour and 24-hour times are normalised before preview, with optional zero seconds. Changing the format invalidates approval. Recovery requires the same mapping and date order. Use one date order per file. Time zone conversions and live provider connections remain outside this workflow.

### Smart Import column recognition

Practice imports suggest exact customer, appointment and service catalogue labels after normalising case and common separators. Duplicate candidates and competing full and split names require explicit choices before preview or recovery. Only mapped fields enter the request. Synthetic exports exercise these conventions. Current provider exports still require independent verification.

### Smart Import readiness checks

Practice appointment previews identify incomplete mappings, missing customer details, partial appointment rows and invalid quarter-hour starts. The server checks availability again at approval. Same-file conflicts refer to record numbers excluding the header. Existing diary conflicts disclose no competing customer details. Correction downloads contain only record numbers and fixed guidance. Changing the mapping or file clears the report.

Staged appointment previews check the entire file before slicing it into batches. For each email, use consistent names and put optional contact details on the first visit. Later visits may omit those details. A phone number shared by different emails needs review. Corrections identify the source records without exporting personal values. Server checks remain authoritative for existing records and approval.

### Migration progress

The practice dashboard counts source rows confirmed by approval or recovery during the current file selection. Each batch counts once. Previews, corrections and unconfirmed saves do not advance the count. Changing the mapping, reselecting a file, undoing a batch or signing out resets the local display. History remains the source of earlier approvals. No extra customer data or files are stored.

The practice session report lists confirmed, recovered and already matched batches once per batch number. Exact matches count towards accounted rows and remain separate from new records. The downloadable CSV contains only batch numbers, fixed outcome labels and counts. Use history to check other sessions and later changes.

### Opt-in exact contact matching

Practice files of up to 400 rows can skip contact-only duplicates within a batch or against the business’s imported synthetic contacts. Names and all optional details must match after standard import normalisation. The same email with conflicting data still blocks approval. Appointment checks remain mandatory. Preview lists skipped rows, and a batch with no new records needs no approval. Recovery requires the same choice. Undo only covers newly created records. Larger staged files default to strict duplicate checks.

### Staged exact contact matching

For practice contact files of 401–1,000 rows, owners can choose exact matching across batches. The browser checks all mapped rows for conflicting details before sending a batch of up to 250. Source order and batch boundaries stay fixed. The server compares each batch with saved contacts and checks again on approval. Recovery includes the batch position and exact-match choice. A batch containing only saved matches needs no write or approval. Preview it again after reloading. Undo removes only records created by the approved batch.

### Staged appointment migrations

The Appointments option accepts 151–500 synthetic appointment rows in batches of up to 150. Before preview, the browser compares all mapped start times using active service durations, customer emails and staff names. Existing diary, availability, identity and capacity checks still run per batch. The 500-record diary limit includes existing appointments. Each approval is independent. Recovery uses the same file, mapping and batch position. Use history to undo individual approvals if a later batch cannot proceed.

### Service and staff matching for appointment imports

Owners can load unique active names from their own practice catalogue and map each source label across the selected file. Matching ignores case and surrounding spaces. Unrecognised names need manual selection. The preview checks staff eligibility and uses mapped names for scheduling. The server independently validates the current catalogue, diary and approval. Choices stay in memory. Repeat mappings when recovering a preview. No services or employee profiles are created by matching.

### Reusable appointment matching templates

Owners can save up to ten named templates of up to 200 service and staff matches per practice business. Source labels are hashed with the business slug and field type in the browser. The server stores references derived from catalogue IDs and names. It omits inactive, renamed, replaced and ambiguous matches on reuse. Applying a template resets preview and local progress. Preview and approval still verify eligibility and scheduling. Templates do not contain uploaded files or customer rows. Use a non-sensitive template name.

### Smart Import recovery across browser sessions

After signing back into the same practice business, reselect the original staged contact or appointment file and reproduce its mappings and matching settings. Check saved batches queries the existing owner-scoped recovery index for each unconfirmed batch. Only saved approvals advance progress. A preview or missing match still requires review. Check import history before approving anything again. An interrupted check retains confirmed counts in the current session. Changing the file or mappings resets those counts. This feature stores no source rows, files or approval tokens in browser storage.

### Owner reporting · expense trends and profit changes

The practice report API now compares non-voided spending across the same UK calendar intervals as sales, including days without receipts. A zero previous amount has no percentage change. The profit breakdown shows the signed effect of income, cost of sales and overhead changes in pennies before VAT. Missing costs leave the cost effect and total profit change unknown. The owner dashboard and CSV include these comparisons. Blank CSV changes correspond to unavailable values.

### Reconciliation exceptions · owner report API

Practice reports count bookings requiring review across eligible bookings and unmatched shop statements across fulfilled orders. Fee checks use matched appointments only and can overlap booking exceptions. Never sum the three counts as unique cases. Equal-length comparisons show count differences and percentage-point changes from unrounded rates. A missing denominator leaves the rate and corresponding point change unavailable. The existing payment completeness rules still apply. The owner report and CSV now separate the three rates. With no eligible records, the report explains the gap and the CSV leaves the rate blank.

### Subscriber shops · maximum product price

Customers can set an inclusive per-product maximum in GBP on each practice shop. Prices use integer pennies and accept a decimal point or comma. Clearing filters keeps saved products and basket items. The limit stays on the current page and leaves order validation, stock and checkout unchanged.

### Smart Import · Unicode text exports

The practice website accepts UTF-8 CSV and TSV, plus UTF-16 little-endian and big-endian text with a byte order mark. The existing byte limit applies before decoding. Reject malformed sequences and embedded nulls. Apply the same column, row and formula checks after decoding. Workbook and Android readers are unchanged.

### Smart Import · Excel shared text safeguards

The practice website rejects missing, malformed or out-of-range shared text references and conflicting cell values before preview. Formatted text uses the displayed runs and excludes phonetic annotations. Only the supported 1900 date system is accepted, including workbooks that use Excel's default by omitting the setting. The file stays local during parsing.

### Smart Import · simultaneous appointment conflicts

The practice appointment preflight now shows a staff conflict and a separate customer conflict together when they involve different earlier rows. Each correction uses only record numbers and fixed guidance. The same earlier appointment is reported once. Adjacent time slots remain valid. Server-side scheduling and approval checks are unchanged.

### Subscriber shop · saved product comparison

Save two or more products in one practice shop to compare unit prices and availability. The comparison includes saved items hidden by filters. It lists in-stock products first and calculates differences in pennies against the lowest available saved price. Open product details from the comparison without changing the basket. Saved items remain in page memory only and clear on reload.

### Subscriber shop · editing saved comparisons

Remove a saved item directly from the comparison even when filters hide its product card. Undo restores the most recent comparison removal until the next change to saved items or a reload. Filters, basket and checkout remain untouched. Keyboard focus moves to Undo removal and returns to the comparison heading on restore.

### Smart Import · Excel CSV separator declarations

Practice CSV imports recognise an optional first line of `sep=;` or `sep=,` before the column names. The declaration does not count towards the 1,000-record limit. The header must match the declared separator and contain at least two columns. Quoted values, Unicode decoding and formula checks use the existing import rules. TSV and XLSX formats remain unchanged.

### Smart Import · Excel appointment dates and times

Practice imports accept five-digit Excel date serials with an optional all-zero decimal part. A non-zero fraction in the date column requires correction so time information cannot be silently discarded. Start times accept zero for midnight and fractions of a day using a decimal point or comma. Quote decimal commas in comma-separated CSV files. Existing whole-minute checks, quarter-hour scheduling rules and server availability checks still apply.

### Subscriber shop · adjusting quantities in product details

A customer can remove one unit at a time from a product's details without leaving their comparison. The item subtotal and basket update together. Removing the last unit returns keyboard focus to Add to basket. The same quantity limits and pending order protections apply throughout the practice shop.

### Subscriber shop · checking practice receipts

The storefront checks the receipt ID against the signed-in emulator account and the original order key. A different account cannot look up the pending order. Unknown statuses, contradictory lookup results and mismatched receipts leave the basket locked for another status check. A clean missing-order response releases it for review. No payment or dispatch occurs.

### Smart Import · Excel row consistency

The practice workbook reader checks that cells in a row refer to the same Excel row number and match any explicit row label. It rejects duplicate, descending and out-of-range row numbers before preview. Blank gaps between records and empty columns remain valid. Correction messages continue to use record numbers excluding the header.

### Payment reporting · incomplete channel amounts

Combined practice payment totals require valid integer pennies from each active channel. A missing refund amount or unsafe aggregate triggers review. A channel with no records contributes zero. A pending appointment fee leaves fees and net unavailable while confirmed sales remain visible. Period comparisons omit differences outside the safe integer range.

### Expense changes across categories

The practice owner report and CSV show category increases, category decreases as negative amounts, and the net change in gross spending against the previous period. The summary includes new and discontinued spending. Both sets of category totals must match their respective expense totals in pennies. Incomplete comparisons leave CSV amounts blank.

### 15 December 2026 · Firebase signing evidence and execution priorities

The local case 10480510 collector tests cover both SignBlob method names, failed calls, invalid times, incomplete pages and redaction. All 11 passed locally. [Owner evidence and rollback timing](firebase-case-10480510.md) remain separate from synthetic tests. Signing delivery and runtime isolation remain unverified. Do not change permissions or close launch gates.

Continue with website to Android integration, Smart Import, individual subscriber shops, Stripe sandbox readiness, recovery and isolated 1,000-user capacity testing. Verify each branch revision in Actions, retain the workflow links and record blocked dependencies separately. The 24 January 2027 target does not authorise launch.

### Website and Android · cross-day diary recovery

The shared emulator scenario moves a website booking to a later Monday, reuses the original slot from Android, repeats that request with the same key and checks a conflicting move back. Website history, Android calendar and stored appointment revisions must agree. Use the shared booking Android workflow for execution evidence.

Previous revision [61ee06e](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/61ee06edb91008793570122e417b68a583bf77b4) passed [offline readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49526740563) and [writer prerequisites](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49526740627). The protected cloud job was skipped. Next review import recovery and capacity under synthetic workloads.

### Smart Import · check all contact batches before submission

The browser now flags invalid preferred names and restricted notes using the server rules before sending a contact or appointment batch. Errors contain record numbers and fixed guidance. Both skip modes blocked a synthetic issue in row 1,000 before batch one. All 16 local import tests passed. The 1,000-row test does not measure concurrent user capacity.

Cross-day booking verification for [b73f21d](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b73f21d84fb909eac91404760ad6fd1b9f41d539) is tracked in [shared Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49527044522), [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49527044504) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49527044507). Check all results before treating it as complete. Next inspect shop recovery across interruptions.

### Subscriber shop · refresh after an interrupted catalogue load

Retry loading shop fetches only the current shop's catalogue. A confirmed practice receipt stays visible if the refresh fails. A retry cannot resubmit the order, and a late response from an older page view is ignored. Local Chromium at 375, 820 and 1440 pixels verified that the checkout request count stayed fixed and keyboard focus returned to search.

[Smart Import c423cf4](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c423cf45c71a525bff83bb974844491ec69055ae) passed [dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49527464175) and [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49527464172) checks. Track [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49527464107) independently. Next validate sandbox webhook input and recovery. Live processing stays disabled.

### Billing and Connect · signed fixture validation

15 local payment tests passed. Even with a valid test signature, malformed UTF-8, non-string event types, inconsistent object mode or failed invoices reporting a non-zero paid amount cannot consume a delivery ID. Partial payment handling needs separate reconciliation. These tests use generated local keys. Authentic provider sandbox events, hosted checkout and account capabilities still require independent verification.

[Smart Import backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49527464107) passed. [Subscriber shop 36eedd6](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/36eedd6ab588577ef7092a269de57f74da30db07) is tracked by [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49528105037), [dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49528104636) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49528104668). Next measure isolated account history reads across 1,000 synthetic users and report actual concurrency.

### Capacity baseline for subscriber shops

Exercise the post-authentication shop history handler for 1,000 distinct synthetic customers across 20 businesses with 20 concurrent requests, then check every business for a cross-shop leak. Record latency percentiles and throughput separately from fixture setup. The in-memory rehearsal passed. The Firestore emulator run is pending. This excludes authentication, network entry and production capacity. All seven gates remain OPEN.

All three subscriber shop runs above passed. [Stripe fixtures 5dbd2c9](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5dbd2c96bd782618d4289da48242e8961ef0acbf) passed 15 local tests and [payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49528399775). The Android device job passed with Samsung packaging pending. Next review the measured baseline and failure recovery for concurrent requests.

### Recovery when a booking worker cannot release an expired lock

Two new tests failed against the original worker. All four local recovery tests pass after the change. A missing version prevents deletion. A failed stale lock cleanup stops repeated reads and writes. A worker losing a cleanup race must acquire a fresh lease. Final cleanup preserves the operation's result or original error.

The earlier [Android and Samsung workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49527044522) passed, including packaging. For [capacity 7908fa3](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7908fa39128ba76d1ce39d14ca23dd656ce6754f), the isolated customer and employee step passed. Retrieve SHOP_HISTORY_EMULATOR from the completed [backend log](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49528937362) and follow [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49528937358) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49528937334). Next check all recovery runs and identify gaps in end-to-end load coverage. G1 through G7 remain OPEN.

### Shop history through the website API

[Firestore emulator job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49528937362/job/152487794473) passed 41 backend tests and measured 1,000 histories in 2.615 seconds with peak concurrency 20. Throughput was 382 histories/s, p50 50.95 ms, p95 79.52 ms and p99 101.14 ms. All 20 cross-shop checks passed. The sample excluded sign-in and HTTP. Readiness passed. Android verification remained in progress.

[Booking recovery 571abd3](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/571abd3f94490f167fd0178a4e7997afde1e3e5c) passed the access step. Check [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49529377757), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49529378054) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49529377704) for final outcomes.

The new separate route sample uses 20 Auth emulator sessions, one per shop. Check invalid credentials, no-store responses, concurrent reads and cross-shop privacy via Hosting. Measure the authenticated batch separately from sign-in and fixture creation. The in-memory harness passed and a deliberately leaked synthetic result failed as intended. Next retrieve route evidence, investigate any failures and plan mixed booking and browsing tests. Production scaling remains unverified. All seven launch gates stay OPEN.

### Simultaneous website bookings and browsing

[Booking recovery backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49529377757) passed 45 backend tests with zero failures. Its readiness workflow passed. [Authenticated shop revision 61e789d](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/61e789d2f9ded4fd8d799e97b7ea607d8e0b7b9c) passed the customer and employee access step. Follow [Hosting](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49529802666), [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49529803148) and [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49529802710) through completion.

Five disposable businesses each receive two competing booking requests alongside two shop history reads. Both winner orderings passed locally with an in-memory adapter. Expect five bookings, five conflicts, five successful retries and five rejections of a different customer reusing the winning key. Check persisted history for both parties. Retrieve the emulator metrics and investigate failures before expanding the workload. Full capacity, real signing dependencies and live readiness remain unverified. G1–G7 stay OPEN.

### Firebase case 10480510 · ambiguous signing records

A malformed delegation chain produced a false positive in a new offline fixture. The collector now rejects that evidence, unexpected log sources and conflicting targets. All 12 local tests passed. The monitoring window and permission boundaries are unchanged. Keep actual signing dependencies unverified until sufficient runtime evidence exists.

[Mixed traffic 44d8bab](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/44d8babd0ead1b64e89f3ed3cd80993c22c43f8a) is tracked by [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49530298362), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49530298303) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49530298352). Next record both authenticated and mixed test results and inspect recovery for interrupted import batches. All seven gates remain OPEN.

### Smart Import · interrupted preview recovery

A missing expiry returned HTTP 200 in a local reproduction. Diary, customer and catalogue previews must have a safe integer deadline inside the original ten-minute window for recovery and approval. Reject malformed recovery pointers. Preserve completed receipts after preview expiry and keep undone imports closed. The new recovery test and 16 existing local import tests passed. Check both malformed approval paths in the emulator next.

[Case 10480510 revision b527e09](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b527e0995736ed9cbf6b866abc0d8b6e9403a404) passed [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49530584772) and [offline prerequisites](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49530584764). The cloud job was skipped. [Website API test](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49529802666/job/152490850192) passed 45 backend tests. The batch of 20 authenticated website history requests took 2.342 seconds excluding login. All 20 cross-shop checks passed. The separate 1,000-user handler run measured 344 histories/s at 20 concurrent requests. Mixed workload access step passed with final results pending. Keep all seven gates OPEN.

### Billing · repeat collection failures

The signed local Billing fixture now records each distinct failed collection event before recovery. Replayed events cannot add history twice, inconsistent attempt counts are rejected and a late failure cannot reopen paid revenue. The new test reproduced rejection of a second collection failure before the correction. All 16 payment tests passed locally. Actual Stripe delivery, provider retries and hosted recovery still need sandbox evidence.

[Mixed workload backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49530298362/job/152492540619) passed 45 tests. Ten competing bookings and ten history reads took 1.790 seconds together. Five appointments were confirmed, five conflicts returned and all five winner retries and five foreign-key denials behaved as expected. Readiness passed. [First capacity Android run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49528937358) passed.

[Smart Import 3e7298b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/3e7298b82a987bd650c020864325823467dcfcca) awaits [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49531013514), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49531013280) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49531013307). Next inspect remaining workflow outcomes, then review interrupted subscription recovery across process restarts. No approval or gate changes.

### Billing · reopen the payment store between deliveries

[Repeated failures e14f7cc](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e14f7cc216390e105e79080d02647dac8e07e51d) passed [16 payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49531284211). A seventeenth local regression now reopens the SQLite fixture after two failures, collects once, retries from an older handle and checks the stored audit history after rejected deliveries. The trial is unchanged, Billing receives £24.99 once and Connect receives zero. No external services used.

Follow pending Android and Smart Import runs above through completion. Next examine appointment and shop payment reconciliation for inconsistent settlement evidence. Keep real payment verification and all seven launch gates open.

### Appointment settlement after a tip or service refund

[Reopen test 9a4ae77](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9a4ae77fe74555a410ca1342bd690ef92da1aad3) passed [17 contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49531482284). The isolated appointment report now lists paid parts awaiting current signed fixture statements and withholds fees and net settlement until all match. A pending tip refund requires review. Regression coverage checks £68.45 before refunds, £63.45 after the tip refund and £53.50 following a partial service refund and updated fees. All 17 local tests passed. Actual provider balances remain unverified.

[Booking recovery Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49529378054) passed. Smart Import passed the access step and readiness. Next check remaining browser and device results and review cumulative settlement totals across shop orders. All seven gates remain OPEN.

### Shop settlement · independent statements across orders

[Appointment settlement 7d84514](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7d8451451ccf831df23e7f09dc6d7ad280781971) passed [payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49531853370). A new two-order test rejects reused statement IDs without consuming the corrected event. Totals stay unavailable until both orders reconcile and while a refund is pending. A confirmed refund failure restores the original settlement. All 18 payment tests passed locally.

[Import backend job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49531013514/job/152495010101) passed 46 tests. Mixed traffic took 4.461 seconds versus 1.790 in the earlier run with the same correctness results. The separate 1,000-shopper measurement was 304 histories/s with p95 of 98.01 ms. These are separate single-run emulator observations. No production capacity conclusion. Next compare repeated samples, distinguish cold starts from sustained throughput and check pending Android workflows for authenticated browsing, mixed traffic and import expiry. All seven gates remain OPEN.

### Repeated shop history measurements

[Multi-order evidence 63a4eb2](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/63a4eb2b76816bd7fa8d2ec9d989c3b404dc78a5) passed [18 contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49531972636). The five earlier single-pass observations ranged from 304 to 448 histories/s with median 353. Keep the first sample comparable and measure two additional passes on the same 1,000 identities, 20 shops and concurrency limit of 20. Recheck every order on all passes. Capture the p95 of each pass's first 20 requests separately. Fixture writes precede the first pass, so a true cold start remains unmeasured.

Both orderings of the competing bookings passed the local in-memory rehearsal including six total passes. Retrieve emulator samples next, review Android runs and check how large order histories affect bounded reads. All seven gates remain OPEN.

### Subscriber order history · bounded page reads

With cursor null, return the newest 25 orders and an optional continuation ID. A continuation must belong to the current customer and shop. Limit settlement lookups to displayed orders. Legacy requests without a cursor retain their response shape. The in-memory rehearsal read 51 orders with identical timestamps in pages of 25, 25 and 1 without duplicates or gaps. Cross-shop and cross-customer markers returned 404. Validate using the emulator next. A deployed query index is outside this isolated exercise.

[Authenticated shop Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49529802710) passed. Track [repeated samples 7f36ba6](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7f36ba68126e4b8f0d496aa1b6d365849bd198a8) in [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532385831), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532385884) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532385816). Next connect the website, test interruptions and capture mobile, tablet and desktop evidence. All seven gates remain OPEN.

### Subscriber website · older receipts and failed page recovery

Show 25 orders at a time. Retain displayed receipts and the outstanding filter across failed loads. Retry the same cursor and reject duplicate order IDs. Closing history clears the visible records. Mocked Chromium passed at 375, 820 and 1440 pixels including a 503, retry and a final count of 26. The older-order button must disappear at the end.

[Repeated handler samples](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532385831/job/152499791883) passed 49 backend tests. Three passes measured 286, 449 and 541 histories/s with p95 of 100.89, 64.16 and 47.21 ms. [Mixed Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49530298303) and [import Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49531013280) passed.

[Paging 6657a05](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6657a05c6859f269a3bc16818916f5177588f71e) passed the emulator access step. Check [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532737637), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532737555) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532737670). Next verify late response suppression after closing the account view. All seven gates remain OPEN.

### Receipt privacy and responsive test correction

[Subscriber page bbcfffe](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/bbcfffe3012543e917acfc2aafc9f4fd55301480) passed the [browser workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49533362945) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49533363116) access step. [Dashboard failure](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49533362952/job/152503173882) at line 1484 came from the old fixture's exact request shape. Require the first cursor to be null and return an explicit null nextCursor on the last page. The existing subscriber scenario passed locally at 1280, 768, 390 and 320 pixels. A delayed older page after closing and reopening the panel displayed no receipts at 375, 820 and 1440 pixels.

[Paging backend evidence](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532737637/job/152500998558) confirmed 51 paged orders and 49 tests passed. Verify replacement dashboard and remaining Android runs next. Keep real services disabled and G1 through G7 OPEN.

### Customer receipt privacy · explicit public fields

A synthetic line containing an extra internal cost reproduced unintended disclosure in the previous emulator response. Project only public product, quantity, price and return fields in customer history and repeat return requests. Both in-memory runs passed for 51 paged and legacy receipts, the retry path, competing bookings and repeated history reads. No live data was inspected.

The original website [backend workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49533363116) passed. Track the [responsive fixture correction c06fa31](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c06fa310976e48a17b8c7e230c32c1c00f2e0059) via [dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49533961833) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49533961743). Next confirm all replacement checks, review refund timeline exposure and retain all seven gates OPEN.

### Verification record · 15 December 2026

The replacement [responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49533961833) passed and uploaded [screenshots](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49533961833/artifacts/16876857600). [Repeated workload Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532385884) passed including Samsung packaging. Review [six handler samples and two website batches](BOUSTIO-SHOP-CAPACITY-2026-12-15.md) separately.

[Receipt privacy 71ffbd5](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/71ffbd5f41ee609f63806ce316e1446053243fbe) passed the isolated access step and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49534316120). Check the remaining [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49534315996), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49534316014) and earlier [paging Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532737555) outcomes. The refund timeline exposes only event times and amounts. Next exercise pagination during a concurrent purchase and verify historical receipt consistency. Signing coverage and real sandbox evidence remain outstanding. All seven launch gates remain OPEN.

### Subscriber receipt continuity across newer purchases

The new isolated regression inserts a newer synthetic order after the first page, replays the original continuation, verifies all 51 prior receipts exactly once and confirms the new order leads a refreshed first page. Both in-memory runs passed. Scope is inserts with a later timestamp. Deletion and timestamp mutation are outside this observation.

[Responsive fixture backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49533961743) passed. The [capacity evidence record](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/51545f27762a9d423ed6384138eeb190a496c464) was documentation only. Next check emulator results and review security evidence for website requests without activating services. All seven gates stay OPEN.

### Website credentials · isolated sign-in and booking requests

The customer booking page accepted a non-numeric expiry in a mocked sign-in response. Both booking and setup now require a non-empty token and a positive whole-second lifetime within one hour. Booking also requires an account identifier and clears prior session state before a new attempt. Login, quote, confirmation, business setup and initial calendar requests reject redirects, avoid implicit cookies and bypass caches. Browser assertions capture request policies only. Booking checkout and provider choice passed at 320, 390, 768 and 1280 pixels. Real reCAPTCHA, App Check and staging identity verification are still independent requirements.

[Receipt privacy](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49534315996/job/152506484776) passed 49 backend tests. [Paging Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532737555) passed. [Continuity 5fa922b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5fa922b6054ec2b24d01fa3b55dd6cc7d4375306) passed [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535014214) and the [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535014544) access step. Check [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535014369) and the remaining browser results. Next review account transitions during in-flight booking requests. All seven gates remain OPEN.

### Booking session expiry during final availability

The original page submitted the simulated booking after its session expired during slot lookup. Recheck the deadline before saving an attempt or sending a request. Ignore a response body that finishes decoding after session invalidation. A mocked one-hour clock advance at final availability produced zero booking submissions, a disabled confirmation and a working sign-in retry at all four widths. Captured expiry screenshots in the responsive suite.

[Receipt continuity](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535014544/job/152508921850) passed 49 backend tests including stableAfterInsert. [Sign-in guards 5efa29b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5efa29b7223962a69c2452daa96675c3f16d71c5) passed [release backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535562177) and [HTTP](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535562258). Track [dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535562191), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535562199), [emulator](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535562094) and [disabled staging package](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535562143). Next validate interruption after submission and sign-in recovery with a pending attempt. Keep all seven gates OPEN.

### Recovery after submission and account change

At four widths, a mocked response was lost after sending the booking. Following reload, another identity could neither confirm nor consume the pending attempt. The original identity retried the identical request including the key. Confirmation cleared the pending state. No email, password or ID token appeared in the stored fixture. The [sign-in dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535562191) and [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535562199) passed.

[Expiry guard 9555562](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9555562b43537f1a19ffed62d642fdf317494d51) passed [backend contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535912743) and [HTTP](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535912522). Follow [dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535912441), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535912334), [emulator](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535912601) and [disabled package](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535912417). Next inspect recovery when stored attempts are malformed or stale, preserving valid older bookings. External evidence and the seven launch gates remain open.

### Malformed pending bookings

A synthetic pending selection with an unexpected field and a matching local fingerprint previously enabled retry. Validate the field list, service and staff identifiers, date and time shape, booking key, active business and optional checkout format before offering a retry. A local fingerprint is a consistency check only. Server-side validation remains authoritative. Keep uncertain state for review and do not resend automatically. The valid request still recovers after the test restores the original fixture. All four Chromium widths passed locally.

[Account transition aab838f](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/aab838f2914cf2a178295629e70866e5a77129dd) is tracked by [dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49536236964). The earlier [expiry dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535912441), [expiry browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535912334) and [sign-in emulator](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535562094) passed. Next inspect server-side idempotency and recovery for concurrent retries and review pending SDK checks. All seven gates remain OPEN.

### Booking retries · cancellation and replacement

A replay after cancellation returned HTTP 200 in the original emulator transaction. Require confirmed status for a successful retry. Only an exact matching owner and booking can receive the 410 cancellation result. Different accounts and altered slot requests still receive generic conflicts. The website checks the cancellation response before clearing pending state and never automatically submits a replacement.

Two local runs verified a single creation for simultaneous retries, one cancellation revision, safe slot reuse and rejection of the old key. Chromium verified the cancellation message and recovery at 320, 390, 768 and 1280 pixels. Next check live CI results from the isolated emulators and inspect the corresponding Android recovery path.

[Sign-in SDK package](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535562143), [receipt privacy Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49534316014), [transition dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49536236964) and [expiry backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535912601) passed. [Stored selection guard 51f6d1e](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/51f6d1eae529f986b3d7d4ba6b82d477feb4f081) passed [dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49536558804), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49536558855), [HTTP](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49536558880) and [backend contract](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49536558862). Follow [Hosting](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49536558896) and [disabled staging package](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49536558922). All seven gates remain OPEN.

### Android preview · require the corresponding booking receipt

Missing and mismatched booking IDs must never become confirmations. Capture the key before invoking the isolated transport and match the returned synthetic ID. A new regression failed before the change. Kotlin compilation and all six isolated preview JUnit tests passed locally. The shared runtime scenario also checks that cancellation from the website survives a native retry and that a changed slot receives a conflict. Run that scenario in the shared emulator workflow.

[Continuity Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49535014369), [selection SDK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49536558922) and [selection backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49536558896) passed. [Cancellation af3eee2](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/af3eee2546e55dda94ff525055071093ca511d3f) passed [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537251460), [release backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537251160), [HTTP](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537251530) and the isolated access step. Track [Hosting](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537251445), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537251255), [dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537251481), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537251104) and [SDK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537251303). Next check corresponding website receipt identity validation and retain all seven gates OPEN.

### Customer website · match the returned identifier

A wrong receipt produced a false confirmation in the original browser test. Now compare the synthetic receipt with the exact submitted booking key and retain the pending attempt unchanged after an unrelated response. Recovery with the matching receipt passed in Chromium at 320, 390, 768 and 1280 pixels. The recovery sequence covers an interrupted submission, a different account, a malformed pending selection, an unrelated receipt and the correct reply.

[Cancellation backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537251445) passed 49 tests including simultaneous same-key creation and blocked cancellation replay. [Dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537251481) and [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537251255) passed. Track [Android receipt 2a14293](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2a14293c26e496d2980175e891423c7831de8fa8) via [shared Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537874526) and [isolated Samsung APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537874529). Next verify all browser and Android results and review management receipts for stale revisions. All seven gates remain OPEN.

### Website to Android · validate booking changes

The native preview now requires HTTP 200 and a positive integer revision for a booking change. Rescheduling must advance exactly once. Repeat cancellations can report the existing cancelled revision. Both new regression tests failed before the correction. All eight local JVM tests passed afterwards. The emulator suite also checks the revision after a move and after a repeated cancellation across clients.

The [isolated APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537874529) and [cancellation SDK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537251303) passed. [Website 5dc8515](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5dc85150a1a9a3ee4a567951ecb06f15acd16987) passed [HTTP](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49538226928) and [release backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49538226920). Track [dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49538227025), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49538227040), [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49538227102) and [SDK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49538227034). Next review customer history change handling and native runtime evidence. All seven gates remain OPEN.

### Loopback gateway · align the web receipt with the emulator contract

[SDK run 49538227034](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49538227034/job/152520138450) failed in LoopbackGatewayTest at line 36 during the first Android refresh after the customer submission. The adapter returned the internal Android fixture ID to a browser expecting the synthetic request key. Keep the internal appointment ID assertion and duplicate transaction check, return the web identifier from the submitted key and surface the original bridge failure on child process errors. Node syntax and three local adapter checks passed for a matching response, a foreign internal ID and an empty key. Verify the entire transaction in the next SDK workflow.

[Website dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49538227025) and [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49538227040) passed. Track [native revision c4490ae](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c4490aeb3eab56c21ae34d16bbc09a161c575374) in [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49538782276) and [isolated APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49538782600). Customer history confirmation regression reproduced separately. All seven gates remain OPEN.

### Customer history · confirm changes against the refreshed appointment

A failed history refresh showed “Test appointment rescheduled” before the fix. Confirmation now requires a valid change revision and exactly one matching appointment with the returned revision and intended status, date and time for a move, or cancelled status for a cancellation. Preserve the history error on refresh failure. Chromium passed all 24 isolated combinations of failed refresh, wrong time, unrelated appointment, stale revision, success and cancellation across 320, 390, 768 and 1280 pixels. Responsive evidence uses synthetic appointments only.

[Website backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49538227102), [native receipt runtime job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537874526/job/152518898574) and [revision APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49538782600) passed. Track the [gateway correction dce37c4](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/dce37c4369af6be78d7782c040e94e2183f15bf7) through the [SDK run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49539124329). Next inspect the gateway, browser and device runs and check Smart Import recovery after an interrupted confirmation. All seven gates remain OPEN.

### Smart Import · verify approval totals before counting saved batches

A malformed approval previously advanced a 501-contact recovery to 251 confirmed rows and displayed “undefined new customers”. Validate approved totals against the mapped batch before changing progress, including during bulk recovery. Account for repeated visits, permitted exact matches and catalogue totals. Never infer a successful save from missing counts.

A Chromium regression now interrupts the final save and supplies four inconsistent replies before a valid recovery. Confirmed progress stayed at 250 until that valid reply, then advanced to 251 with only one save. Passed at 320, 390, 768 and 1280 pixels plus 13 local receipt checks. The [cancellation Android run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537251104) passed. [History 9f6e23b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9f6e23bafa30f37b13074653d1c3f459a26796f7) passed [dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49539287625) and [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49539287609). Track [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49539287617) and [gateway](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49539124329). Next check server recovery records and interrupted bulk recovery. All seven gates remain OPEN.

### Smart Import · reject partial approval records

The server now compares stored approval results to the original reviewed summary on both recovery and approval retry. A missing receipt previously returned HTTP 200 with a recovery flag. Return conflict if only one part of the save exists, totals or business differ, or the approval time is malformed. Keep completed saves recoverable after preview expiry. Two isolated Node tests passed, including 24 rejected cases across catalogue and diary receipts. Added emulator transactions for interrupted records on both routes. Full emulator results pending.

[History backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49539287617) and [Android receipt verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49537874526) passed. Track [Smart Import 6308c46](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6308c46a410a5850d33a2a46224c6e126da392fd) via [dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49539954148), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49539954291) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49539954222). Next verify emulator logs and bulk recovery progress. All seven gates remain OPEN.

### Android authentication · align both isolated web adapters

[Gateway rerun](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49539124329/job/152523264766) passed the customer booking transaction. The following authentication instrument returned 503 instead of 200. Its separate browser adapter still returned the Android fixture identifier, preventing confirmation. Both tests now use one response helper that checks the internal receipt before returning the synthetic request ID. Keep duplicate submissions, ownership checks, reconnect assertions and the intentional 503. Log only the read number for unexpected failures. Both scripts parsed and 12 local adapter assertions passed. Full device confirmation pending.

[Smart Import browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49539954291) passed. Track [server a20edc4](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a20edc46e2bc7c2cfa5e793f69458daaec84a3a1) in [hosting](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49540291780), [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49540291863) and [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49540291708). Next inspect the device rerun and verify recovery of bulk imports after inconsistent responses. All seven gates remain OPEN.

### Smart Import · preserve progress when bulk recovery is incomplete

An out-of-range skip previously counted a one-row batch as matched. Validate row positions, uniqueness and permission to skip in previews and approvals. Require zero new customers and appointments before marking an entire batch as already matched. An incomplete bulk response now pauses recovery without discarding earlier confirmed totals. An active preview remains unapproved.

Chromium at 320, 390, 768 and 1280 pixels rejected an impossible skip, preserved 250 of 501 confirmed rows through connection loss and an incomplete response, then restored the final row after a retry. Thirteen receipt assertions passed again. [Smart Import hosting](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49539954222), [dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49539954148), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49539954291) and [server readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49540291863) passed. Track [adapter 46ae888](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/46ae88868b360abfeed40aa500f716a3dd9f25db) via [SDK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49540563317). Next inspect the server, mobile and SDK logs and review individual Shop order recovery. All seven gates remain OPEN.

### Subscriber Shop · confirm negative order lookups before retrying

An incomplete negative lookup unlocked the basket after a lost response. The emulator now returns the lookup identifier derived from the authenticated buyer and order key for a missing order. The subscriber page checks it and the shop slug before allowing a manual retry. Missing and unrelated identifiers keep the basket locked for status checks. A matching negative lookup releases it and a manual retry reuses the original key. No automatic second checkout.

Eight local read-only cases across two shops, buyers and keys passed. Chromium passed the complete synthetic subscriber flow at 320, 390, 768 and 1280 pixels. [Import server](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49540291780/job/152527399272) passed 50 backend tests including partial approval rejection and isolated history reads for 1,000 synthetic shoppers. [Android revisions](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49538782276) passed. Track [bulk recovery a444f0b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a444f0b5c1b0a51369523d2773497d5634a89cf7) via [dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49540942815), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49540942781) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49540942797). Next verify the gateway rerun and shop tests and review account changes during order recovery. All seven gates remain OPEN.

### Subscriber Shop · reject invalid sessions during order recovery

The isolated browser sent an order lookup with a boolean credential. Require non-empty string credentials without whitespace for checkout and history. Switching buyers or returning an invalid credential leaves the original order pending without another API call. The complete subscriber flow passed locally at 320, 390, 768 and 1280 pixels.

[Shop 74de7a6](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/74de7a6087d61c82fae3f4fa898b9983eff23e17) passed [dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49541580365), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49541579996) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49541580094). Its [price-filter test](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49541580057/job/152531882134) still supplied an unbound negative lookup. The corrected fixture now tests both unbound and matching responses. Local rerun passed at 375, 820 and 1440 pixels. Track [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49541579998) and recheck hosting on this commit.

The [SDK rerun](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49540563317/job/152528311862) passed both the gateway and authenticated Android calendar tests. All three bulk recovery workflows passed. Next review signed payment retry and reconciliation fixtures. No provider accounts connected. All seven gates remain OPEN.

### Connect simulation · reconcile appointment totals across restarts

The isolated Connect report now counts distinct paid visits separately from paid deposits, balances and tips linked to those visits. It separates service and tip proceeds after confirmed refunds and withholds aggregate fees and net settlement when any paid part lacks a current statement. Unresolved shop statements are tracked independently. Billing receives no appointment totals. Aggregate amounts outside safe integer precision are rejected.

All 20 local payment tests passed with generated fixture secrets. The new two-visit scenario exercised duplicate deliveries, restarts, a partial tip refund and a replacement statement. Final simulated net settlement was £130.25 after £2.75 fees and a £2 refund. Provider sandbox evidence and hosted checkout are still outstanding.

[Import Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49540291708) passed. Track [shop sign-in 8e2a2c1](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8e2a2c1704133d0083be9242eb7306a9e2a2386e) via [dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49542315063), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49542315076) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49542315012). Next verify the reruns and review refund reconciliation exceptions. All seven gates remain OPEN.

### Subscriber Shop · separate refund attempts from funds returned

The authorised local reconciliation report now shows each refund request once and pairs it with its terminal outcome. The projected history includes amount, status and timestamps only. Failed and cancelled attempts do not reduce proceeds. A new isolated restart test replays each signed delivery and repeats each request. Three £5 attempts produced exactly one £5 refund against a £24.99 practice payment, leaving £19.99 before fees. The other order stayed empty and unauthorised access was denied. All 21 local tests passed.

[Appointment settlement 150465a](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/150465abd94d153fae339b41301f826b6b0076cc) passed [20 payment contract tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49542837256). [Shop dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49542315063) and [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49542315076) passed. Next inspect hosting and refund workflow results and exercise equivalent appointment refund review. Fixtures only. All seven gates remain OPEN.

### Appointment reconciliation · separate concurrent refund attempts

The authorised visit report now links each refund attempt to its deposit, balance or tip. It shares the internal event matching used for shop orders and keeps request keys out of the attempt list. Customer transactions continue to reflect successful movements only. In a restart test two £5 refund requests used the same operation label for different payment parts. The tip completed first and was replayed. The balance refund failed. The resulting visit retained £65 in service proceeds and £0 in tips with one negative receipt entry. Another visit had no attempts and employee access without read permission was rejected.

All 22 isolated payment tests passed locally. [Shop refund 371a539](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/371a5394091fc94c2d812e798b750742e777d620) passed [payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49543099625). The [corrected shop backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49542315012/job/152534468847) passed the price filter and 50 backend tests. Next verify the visit contracts, check Android results and review payment persistence during interrupted processing. No live payments or cloud changes. All seven gates remain OPEN.

### Payment reliability · read committed state during interrupted writes

Both reconciliation paths previously took an SQLite write reservation and rewrote the simulation even when only reading. A second connection holding an unfinished write reproduced a database lock. Shop and appointment reconciliation now use the same read transaction as reporting. State authentication and actor permission checks remain in place, and mutations retain immediate transactions.

Local payment suite passed 23 tests. The new two-connection regression verifies that an uncommitted invalid payload is invisible, rollback preserves the previous results, reports do not change SQLite data version, unauthorised access fails and a fresh refund survives reopening. This evidence covers local SQLite fixtures only.

[Concurrent refund 3f94600](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/3f9460082d571c0dd3539921eb4603b55711542e) passed [payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49543341943). Next inspect the payment and Android runs and evaluate isolated capacity under mixed reads and retries. All seven gates remain OPEN.

### Capacity · mixed subscriber order recovery

After the three unchanged history samples, each of 1,000 synthetic customers across 20 shops now checks a saved order, retries the same checkout, attempts a conflicting change and checks another shop. Rotate the action order with 20 active workers. Require exact scoped receipts, HTTP 409 for a changed basket and no order details from a different business. The handler receives only transaction reads in this pass. Record p50, p95 and p99 by operation. These are handler checks after authentication, separate from the 20 authenticated route sessions.

Two local in-memory runs passed 4,000 recovery operations each with opposite booking race schedules. Firestore emulator timing is pending. This does not establish 1,000 simultaneous sessions or production capacity. [Read-only payment 01213c9](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/01213c9631aec2f7ffcf9e2bbb4d90714718f5a8) passed [23 contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49543522494) and [Shop Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49541579998) passed. Next extract emulator metrics and inspect authenticated recovery through the local HTTP route. All seven gates remain OPEN.

### Capacity · authenticated order recovery route

Extend the 20 synthetic sign-ins with an independently counted set of 100 local HTTP requests. For each customer check a saved order, replay the exact checkout, reject a changed fulfilment method, verify that another customer receives only a scoped negative lookup and confirm a single original order remains. Each HTTP response must prevent caching. No token or customer identifier is included in the aggregate evidence.

Both local in-memory route simulations passed 100 requests with opposite booking race schedules. Actual Firebase Auth and Firestore emulator results remain pending. Track [mixed recovery cdb9bd4](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/cdb9bd4624841ca120f4b3aba92fdbd1d135273c) through [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49543885685), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49543885632) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49543885675). Next compare both emulator samples and document outstanding simultaneous capacity evidence. All seven gates remain OPEN.

### Capacity · one simultaneous history wave and recovery

Keep the three 20-worker history baselines and mixed retries, then launch all 1,000 synthetic history handlers in one wave. Measure each completion from the same start, including launch time. Follow immediately with another full 20-worker pass. Keep the receipt, tenant, amount and privacy assertions on every response. Concurrent handler calls may queue behind the SDK and do not represent 1,000 authenticated browser sessions.

Two in-memory runs reached 1,000 outstanding handler calls and completed the recovery pass. They provide functional evidence only. Firestore emulator performance, production traffic and capacity acceptance remain unverified. The earlier [mixed readiness run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49543885675) passed. Track [HTTP recovery bbddaad](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/bbddaad6a2eed2800e0827e3fd631bb11e26a52f) via [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49544124128), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49544124046) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49544124160). Next inspect the raw job metrics, compare burst, recovery and baseline, and keep all seven launch gates OPEN.

### Firebase case 10480510 · caller and delegate attribution

An offline regression reproduced a false positive when the administrator email conflicted with the principal subject. The collector now requires consistent identity evidence for the caller and each delegate. All 13 offline tests passed, including malformed or mismatched subjects, valid prefixed identities and redaction. No cloud job was dispatched. Actual audit delivery, dependency coverage and runtime isolation remain unverified. Monitoring and restoration stay with the owner.

[HTTP readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49544124160) passed. Track [burst f39265a](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/f39265a42a1fb066c89e8352461401c7d9765605) via [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49544419137), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49544419147) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49544419138). Next retrieve the isolated capacity evidence and verify the offline IAM workflow. All seven launch gates remain OPEN.

### Booking contention · verify a conflict after a blocked lease

[Hosting 49544419137](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49544419137/job/152541797826) failed the competing-booking status assertion after two requests exceeded 11 seconds. HTTP outcomes were absent from the original diagnostics. The exact cause is unconfirmed. Record numeric statuses only on mismatch. The strict one-create and one-conflict assertion remains. On an explicitly aborted lease acquisition or occupied lease deadline, booking operations now recheck the original rules on a fresh read-only snapshot. Only a confirmed 409 may replace that error. Never retry an uncertain write. Six local lease tests and two in-memory capacity rehearsals passed. Burst emulator evidence remains pending.

[Mixed emulator](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49543885685) passed 4,000 operations in 6,418 ms. [Authenticated emulator](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49544124128) repeated the handler sample in 4,016 ms and separately completed 100 HTTP checks in 823 ms across 20 sessions. [Firebase attribution e7ccef3](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e7ccef35c1b12e9664a0ede9a0a36e660fc47010) passed [offline prerequisites](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49544824104) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49544824010). The protected cloud job was skipped. Next inspect burst retry logs and record measured capacity. All seven gates remain OPEN.

### Premium ledger · repeated failed collections for one renewal

The Firestore fixture rejected a second failure on an unpaid invoice. It now retains distinct signed failures and optional validated attempt counts on the same invoice. Duplicate events remain idempotent. A failed retry keeps recovery open and blocks the next cycle. After payment a replay preserves paid status and a new failure is rejected. No entitlements are extended.

The fourth-cycle regression failed on the previous ledger and passed with the change in a local in-memory transaction harness. Two failures, one replay and one success leave four settled £24.99 invoices worth £99.96. All 23 local payment contract tests passed. Provider test-clock and hosted sandbox evidence remain outstanding.

[Contention 620f4de](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/620f4de6735ce1c8e1745fe5fbe96eefbcc490d2) passed the isolated access step. Track [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49545279660), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49545279650) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49545279540). Next inspect the capacity metrics and the full ledger emulator run. All seven launch gates remain OPEN.

### Premium invoice activity on phones and tablets

Show provider attempt numbers and UK dates within one invoice. An unnumbered event keeps its original label. The new assertion failed on the old page. The isolated Chromium Premium checks passed at 320, 390, 768 and 1280 px with two failures, one invoice amount and an older unnumbered event. Screenshots use synthetic records.

[Ledger d28ae79](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d28ae7942e49d0d416dfd6c2fd13ed2a6526997c) passed [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49545803381). Track [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49545803285) and [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49545803307). The [contention regression](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49545279660/job/152544797951) passed. A 1,000-handler history burst took 1,965 ms with p95 of 1,958.86 ms. The following 1,000 reads at concurrency 20 had p95 of 39 ms. Separate HTTP coverage used 20 authenticated emulator sessions. Full 1,000-session capacity remains unverified.

Next check expired trial retries and recovery. All seven launch gates remain OPEN.

### Premium trial expiry and cancellation evidence

The local Stripe contract now rejects checkout replays at the provider's whole-second expiry. It still permits the owner's billing portal and renewal invoice handling. Opening cancellation after the trial has expired no longer records a cancellation that never occurred. The regression reproduced the old behaviour. All 24 payment architecture tests passed locally including expiry, staff denial and unchanged audit history. Hosted Stripe sandbox behaviour is still unverified.

[Ledger emulator](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49545803285/job/152546644131) passed the 57-test group. The repeated 1,000-handler burst took 1,671 ms and 4,000 mixed recovery calls took 3,589 ms. [Invoice UI 2b2aca6](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2b2aca64014e1023e9b1b72ebc5fd43cf350b18e) checks to follow up include [responsive](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49546628534), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49546628661) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49546628613). Next verify integration workflows and recovery evidence. All seven gates remain OPEN.

### Isolated website to Android response integrity

The loopback HTTP harness checks the actual byte count against Content-Length when supplied and rejects malformed UTF-8 before parsing booking, management, calendar or customer responses. A truncated body can still contain valid JSON. The extracted old reader failed that case. All nine JVM preview tests passed after the fix, including multibyte text, missing length, size mismatch and the 1 MiB ceiling. No production transport changes.

[Expiry 96e9e10](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/96e9e10bfc9a618194450b706d4186ebb79108b5) passed [24 payment tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49546951529). The [responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49546628534) and [hosting browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49546628661) passed for the invoice UI. Next verify Android integration, device and Samsung builds and check interrupted import recovery. All seven launch gates remain OPEN.

### Smart Import recovery across two open tabs

Previewing identical rows twice could leave recovery pointing at a pending review after the first tab saved successfully. Catalogue and diary approvals now write the recovery pointer in the same transaction as the approved receipt. The index still stores only a session ID. Replays remain read-only and undo checks still apply. Both scenarios failed before the change and passed in a local in-memory harness. Two existing recovery checks also passed. Emulator coverage now includes the catalogue and 400-contact paths with a second preview before approval.

[Android c5d1feb](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c5d1feb4c7124987c40b6ec5e8cab03c3865f531) has [integration](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49547517223) and [Samsung](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49547517180) checks. The [invoice UI backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49546628613) and [lease recovery Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49545279650) passed. Next verify both tabs against the Firestore emulator and review subscriber Shop recovery. All seven gates remain OPEN.

### Subscriber Shop recovery checks against the original basket

A stored receipt with an inconsistent total returned HTTP 200 in the previous isolated handler. Read-only lookup and checkout retry now require the buyer, signature, fulfilment method, status, line items and amount to agree with the original request. Price changes in the current catalogue do not affect a legitimate replay. The synthetic capacity fixture now includes the product ID stored by checkout.

All 36 local checks passed across two shops and both request types. Two in-memory 1,000-shopper exercises passed. Emulator regression coverage checks that mismatches return conflict without changing the saved order. Full simultaneous authenticated capacity remains unverified.

[Smart Import 1c69169](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/1c691695e018ea72f336a9e36ca37814eb1c77da) checks include [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49547985454), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49547985395) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49547985373). The [isolated Samsung APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49547517180) and [ledger Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49545803307) passed. Next review the Firestore emulator runs and authenticated recovery coverage. All seven launch gates remain OPEN.

### Shop history with 1,000 distinct emulator identities

Extend the isolated qualification run to create and sign in all 1,000 synthetic shoppers in groups of 20 across 20 independent shops. Each authenticated history response must contain exactly the expected pending order, correct amount and business, with customer IDs and cost details excluded. Keep the existing invalid-token check, competing bookings, cross-shop checks, retry traffic and concurrent handler burst. Separate identity preparation from HTTP history timings. Record only aggregate timings and counts.

Three local adapter runs passed with simulated authentication and HTTP. The new test requires Firebase emulator results before claiming authenticated evidence. This measures bounded traffic and does not establish 1,000 simultaneous users or production capacity.

[Receipt validation 16084a9](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/16084a9748e48001410918419282917a8af30f1c) checks include [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49548334111), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49548333997) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49548334138). Next inspect authenticated emulator metrics and verify recovery after load. All seven gates remain OPEN.

### Firebase case 10480510 • explicit signing evidence source

The offline verifier previously supplied the expected Data Access log name when a returned entry omitted it. It now requires every entry to identify the staging Data Access log explicitly, even if a valid event preceded the incomplete one. The missing-source regression failed before the change and all 14 offline review tests passed afterward. No cloud verification, IAM edits or logging changes. Live signing dependencies remain UNVERIFIED and no Token Creator change is authorised.

[1,000-account test 0fa5365](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0fa53653485393b77ff465b49e6c300b7a5b6fb1) checks include [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49548687748), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49548684898) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49548684879). Next extract the measured results from completed emulator jobs and review any failures. All seven launch gates remain OPEN.

### Slow competing bookings in the authenticated capacity run

[First 1,000-account run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49548687748/job/152556732835) failed before the HTTP history wave. Five contenders returned 503 around 13:18:12 UTC while the five successful requests finished at 13:18:16–20. Capacity remains unverified. After the existing eight-second acquisition deadline, booking requests with a conflict check can observe the lease for up to another 12 seconds before the read-only transaction. No further lease acquisition, deletion or booking write during that wait. Only a confirmed conflict returns 409. The original five competing pairs must still produce five 201s and five 409s.

The slow-winner regression failed before the change. Seven local lease checks and two in-memory traffic runs passed afterward. The earlier [Smart Import](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49547985454) and [Shop validation](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49548334111) emulator groups each passed 58 checks. [Firebase 8c5df19](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8c5df19a719edb3120a741fe6bebf3c7d83ee87d) passed [14 offline checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49548951568/job/152557654802). Protected cloud verification was skipped. Next inspect the full replacement capacity run. All seven launch gates remain OPEN.

### Authenticated Shop evidence and post-load isolation

[Slow booking recovery ec1b296](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ec1b2964f70efe16c33947a50b93c2638682395f) passed the [59-test emulator group](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49549533977/job/152559725392) and [staging readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49549533865). Track [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49549534020). All five competing pairs produced one confirmation and one conflict. The old failed run remains recorded.

Across 20 shops, preparing 1,000 distinct emulator accounts took 3,295 ms. Their authenticated HTTP history reads in groups of 20 took 7,695 ms in total with median 134.90 ms, p95 178.49 ms and p99 199.71 ms. The separate 1,000 concurrent handler calls took 2,037 ms. These measurements do not establish simultaneous authenticated capacity, sustained performance or production readiness.

Now reuse the last 20 sessions across all storefronts after the history wave. Require each customer's own receipt and an empty history at the adjacent shop without signing in again. Two local adapter runs passed. Next check all 40 post-load requests and repeat the authenticated measurements in GitHub. All seven launch gates remain OPEN.

### Shop payment reconciliation after restart

The isolated Stripe fixture now binds a prepared Shop order to a digest of its ordered product IDs, quantities and unit prices. Ordering matters because partial returns select quantities by position. An equal total with changed items previously reused a request. Replays and settlement reads now reject substitutions for these orders. Display label edits leave the request unchanged. Legacy amount-only jobs cannot establish original line identity and cannot be upgraded by retry.

A persistent restart regression failed before the change and all 25 payment tests passed afterward. The Firestore fixture also exercises an equal-price substitution after settlement. No provider requests or charges. [Post-load 269ce19](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/269ce19b85c9ca8bc560214b3ab1f86965280e67) checks include [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49550838138), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49550838157) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49550838008). Next verify settlement recovery and post-load results. All seven gates remain OPEN.

### Isolated Android owner payment preference read

Use the existing authenticated website setup endpoint in the isolated JVM client. Keep missing setup distinct from a legacy registration with no choice, which defaults to later. Reject unknown values and responses outside the synthetic, closed-bookings contract. All ten JVM preview tests passed locally. The runtime test uses two separate synthetic password sessions, an anonymous customer and a restricted membership to check owner scope. No provider activation, local profile write or production synchronisation.

[Shop line binding 5f0c143](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5f0c143609439e47dd756ce316b89c49dfedade4) passed [payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49551349516). Track [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49551349528), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49551349485) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49551349570). The [post-load emulator](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49550838138/job/152564368873) passed 59 checks. The 1,000 signed-in history reads took 6,364 ms at batch size 20, p95 140.29 ms. All 40 subsequent checks passed in 199 ms. Next confirm the runtime handoff and recovery when the owner session changes. All seven gates remain OPEN.

### Android recovery after account switches and overlapping refreshes

A late employee calendar or customer result could replace a newer response under the same session. A delayed failure could also clear newer content. The regression reproduced the stale result. The isolated reader now tracks the latest request per view and rechecks the session and connection before rendering. Owner setup reads share this protection, clear on logout and never persist provider credentials. All 13 local JVM tests passed. Runtime coverage switches between two synthetic business sessions before signing out.

[Shop reconciliation backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49551349528) passed. [Owner setup 6febb10](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6febb10bcdc1c3b057fe244b4cb38559acdf5ca8) checks include [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49551932917), [Samsung](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49551932874), [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49551932927) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49551932869). Next verify owner runtime and device results and review payment exception handling. All seven gates remain OPEN.

### Partial Shop refund evidence on recovery

An incomplete return could previously fall back to the full order total. The isolated processor now compares the original customer request, owner decision and queue event before processing, retrying or recording settlement. It recalculates quantities and pennies from the order and rejects missing or inconsistent partial selections. The local harness reproduced six invalid cases and passed all eight after correction, including full and partial controls. All 25 payment contract tests passed. Emulator coverage includes four changed return cases and checks no refund is pending before the valid £10 request on a £20 order.

[Android refresh 086f591](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/086f591ba74d057006ca327354fbd24eea3b8b1d) passed its [Samsung build](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49552490497). Track [Android runtime](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49552490592). [Owner setup backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49551932927) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49551932869) passed. Next confirm the queued returns, failed retries and interrupted settlement tests in Firestore. All seven launch gates remain OPEN.

### Validate approved returns before stock changes and refund queueing

The Shop handler and isolated refund processor now share one evidence check. Missing partial selections previously allowed restocking the entire order. The server now requires the original request, decision, quantities and order amounts to agree before stock movement, queue creation or retry. A mismatched return is a conflict. Storage errors still propagate. The in-memory regression failed on the original handler, then passed 12 restock checks across two businesses and all eight refund checks. Added emulator assertions for no stock event or queue event after rejection.

[Refund evidence bfbe11b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/bfbe11b49c8313336eeaa58dee3c944d22e27f89) checks include [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49553088095), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49553087895) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49553087917). Next verify stock and refund isolation through authenticated HTTP and native owner reads. All seven launch gates remain OPEN.

### Smart Import • GBP service menus

Convert explicit sterling labels and grouped GBP amounts without rounding. Convert labelled whole hours and minutes before preview. Leave ambiguous clocks, other currencies and excess decimal places for server validation. No assumptions about third-party exports. A synthetic semicolon-separated service menu failed to map correctly before the change. All 18 local appointment and encoding tests passed. Chromium checked the new preview and original template at 320, 390, 768 and 1280 px. Screenshots use only practice rows.

[Shop returns b0a8ed2](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b0a8ed2ffc723feac3e6c10e50e79b16e67a2e68) passed [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49553553846) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49553553906). Track [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49553553873). Both [owner preferences](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49551932917) and [refresh ordering](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49552490592) passed on Android. Next check catalogue recovery and server validation. All seven gates remain OPEN.

### Smart Import • check catalogue totals before confirming

Catalogue previews now require one new staff profile per distinct professional after matching the server's name normalisation. Services can reuse an existing entry, so the service count can be lower than the distinct names. Keep the reviewed service count in memory with the preview and require it to match the approval. Never send these client checks as approval authority. The browser previously accepted a preview missing its only stylist. Local Chromium now rejects that preview and leaves changed approval counts unconfirmed. A matching retry succeeds at 320, 390, 768 and 1280 px.

[GBP and duration parsing e233b82](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e233b82ac6cf763538a5395360b0a6ce82131b23) checks include [responsive](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49555502599), [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49555502590) and [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49555502477). [Refund Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49553087895) passed. Next review server recovery integrity for catalogue imports. All seven launch gates remain OPEN.

### Server validation for interrupted Smart Import sessions

An unfinished synthetic preview containing an unexpected approval field previously returned a successful save indicator. Recovery now checks the fields permitted for catalogue and diary summaries before returning a preview or replaying a receipt. Foreign slugs, extra record content, invalid counts, repeated skips and inconsistent synthetic flags return a conflict. Existing customer-only receipts and catalogues reusing all services remain supported.

The new regression failed before correction. Three local recovery tests and two independent two-tab exercises passed after correction. [Catalogue totals da6b85b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/da6b85b5c5d805cac5623fa6bebb930b3497728e) checks include [responsive](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49556017754), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49556017618) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49556017729). The earlier GBP change passed [responsive](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49555502599) and [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49555502477). [Stock recovery Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49553553873) passed. Next inspect emulator results and subscriber Shop commercial requirements. All seven launch gates remain OPEN.

### Subscriber Shop • optional product sale price

The isolated product catalogue accepts an optional owner-set sale price in whole pennies strictly below the regular price. Existing product editors cannot introduce, remove or change offers. Use the current effective price for listing, checkout and the line snapshot. Validate each new basket server-side and preserve paid amounts on historical receipts and retries. A price change requires a fresh checkout quote for new orders. No payment activation.

A local synthetic offer lifecycle passed including two £9.50 items, stale price rejection and unchanged stock on replay. All 36 receipt, 12 restock and eight refund checks passed locally. Added emulator coverage for owner isolation and staff restrictions. [Import summary 50e141a](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/50e141a17dc1f7536caeb5559a981d807536817a) checks include [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49556293759), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49556293835) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49556293817). Next add owner controls and show price savings in each subscriber storefront. All seven gates remain OPEN.

### Subscriber Shop • regular prices and savings

The owner product editor accepts an optional lower sale price, calculates savings per item and clears the offer when left blank on save. The isolated storefront shows the effective price alongside the regular price and saving on product cards and details. Price filters, comparisons and baskets use the effective price. The editor also leaves an absent description blank.

Local Chromium passed the editor checks and customer Shop flow at 320, 390, 768 and 1280 px. Additional price filtering and recovery checks passed at 375, 820 and 1440 px. [Checkout 559399b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/559399bd73f39adae7212aec702a69297ed81f8b) passed [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49556788816) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49556788932). Track [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49556788846). Both [catalogue totals](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49556017729) and [summary checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49556293759) passed the backend emulator. Next verify end-to-end offer editing and checkout recovery. All seven launch gates remain OPEN.

### Subscriber Shop checkout price review

A checkout conflict now triggers a read-only lookup for the same customer and basket key. Only a matching missing-order result allows a price refresh. Keep the quantities, retain delivery where available and require a fresh submission after review. Never retry a purchase automatically.

The synthetic Chromium shopper flow passed at 320, 390, 768 and 1280 px including an expired offer, one lookup, no duplicate submission, and the manually confirmed new total. [Offer screens eea8812](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/eea881247454db3af74ca217831418d1f648a1fb) passed [responsive](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49558031962), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49558031900) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49558031895). Android passed for [offer validation](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49556788846) and [import summaries](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49556293835). Next check that owner product saves return the requested prices. All seven gates remain OPEN.

### Owner product save confirmation

Accept a product save only for the next revision with exactly one matching product, the requested regular and sale prices, quantity and visibility. Hide unconfirmed shop data and use the existing refresh guidance on a mismatch. The mocked owner test reproduced a stale sale price before the fix. Saving and reopening the edited offer and rejecting the stale reply passed at 320, 390, 768 and 1280 px.

Track [checkout recovery aff454b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/aff454b5765f11ba10a50b6ad5fbbcba6850e5e1) in [responsive](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49559556001), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49559556155) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49559556275). Next verify removal of a sale price and reopening after a refresh. All seven launch gates remain OPEN.

### Shop regular price after an offer ends

Chromium tests at 320, 390, 768 and 1280 px now clear the sale price after editing it, require the next product request to omit the field, refresh the catalogue and reopen the product. The original £6 price and blank offer field returned at every width. [Save validation 5ad28d9](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5ad28d97be4c1ebccbfc0a9f38d9f67466977606) has [responsive](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49559950070), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49559950275) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49559950034) checks underway. Next review authenticated capacity results across shops. All seven launch gates remain OPEN.

### Authenticated order history by subscriber

Record median, 95th percentile and maximum latency for each of 20 anonymous fixture shops, with exactly 50 successful shopper requests each. Reject missing shops, incomplete groups and invalid timings. The offline regression passed with one deliberately slow shop. The [prior aggregate run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49558031895) took 6.203 seconds for 1,000 authenticated history requests in groups of 20 with a 137.79 ms p95. These timings describe an emulator only. Next inspect the per-shop distribution from the backend run.

[Offer removal 14d4a02](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/14d4a02e82e78bb7d692e6ee828598ed4e1ba1e4) has [responsive verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49560238775) in progress. Checkout recovery passed [responsive](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49559556001) and [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49559556155). All seven launch gates remain OPEN.

### Receipt isolation within one subscriber Shop

After the 1,000-account history run, send 50 simultaneous authenticated lookups to one storefront, then use each customer's neighbour's order key in a second wave. Require 50 exact receipts and 50 account-specific missing results without private fields. The in-memory handler test passed all 100 lookups. Verify the same assertions over the emulator HTTP route next.

[Per-shop timings eca8ca6](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/eca8ca6ff63efea7320061c87e6013d70abefce6) passed [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49560488105). Track [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49560487774) and [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49560487386). The [checkout](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49559556275) and [owner](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49559950034) backend runs each passed 61 emulator tests. [Owner layouts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49559950070), [hosting browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49559950275) and [regular price restoration](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49560238775) passed. All seven launch gates remain OPEN.

### Firebase case 10480510 • conflicting SignBlob authorisation details

When Cloud Logging includes authorisation checks, require a SignBlob check for the same target. Reject missing or ambiguous grant flags and any denied check accompanying an apparent success. A failed signing attempt alone cannot prove a dependency. Reject malformed request details and explicit null target names. The new offline regression exposed false positives before correction. All 15 offline IAM review tests passed after correction. Live signing dependencies and runtime isolation remain UNVERIFIED. No change to cloud settings, permissions or the owner monitoring window.

[Single Shop recovery 7a9e430](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7a9e4306e3a12cad5e0e62e5fdfc5fa1735bd5f4) is under [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49561133070), [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49561133226) and [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49561133215) verification. Next collect authenticated per-shop timings and recovery outcomes. All seven gates remain OPEN.

### Smart Import approval history and undo

Before returning the latest history or undoing a batch, match the owner, approval receipt, preview and time sequence. Require a consistent batch type, item counts, identifiers and signature formats for reversible records. A valid receipt without a manifest remains read only. Existing change and payment checks still apply. Three isolated history and recovery tests and two in-memory multi-tab tests passed. Next verify the full emulator undo flow.

[Firebase verification 79b84d5](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/79b84d55dd4e914a17477f5276831f4e40de3e8e) passed [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49561468532) and [offline prerequisites](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49561468620). Protected verification was skipped. The [per-shop emulator](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49560487774/job/152598534514) passed 62 tests. History reads took 6.441 seconds for 1,000 emulator accounts in batches of 20. Each shop had 50 requests with p95 ranging from 126.71 to 146.22 ms. Production throughput remains unverified. All seven launch gates remain OPEN.

### Website to Android • dropped booking responses

The isolated HTTP harness now streams the UTF-8 byte count for booking and management submissions to avoid buffered POST replay. The preview directs users to refresh the calendar after an I/O failure. A timeout test failed before correction. All 15 JVM preview and employee tests passed after the change. A separate local loopback server received exactly one synthetic POST when it closed the connection after reading the body without sending a response. Android device behaviour still needs verification.

[Smart Import history 20e2f39](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/20e2f398561ba096702df4e56856c3e501e9e369) passed [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49561952752). Check [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49561952571) and [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49561952728). The [single-store emulator](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49561133070/job/152600825151) passed 62 tests including 50 valid receipts and 50 missing lookups in 7.604 seconds across two waves. Next verify interrupted submissions against the shared emulator. All seven launch gates remain OPEN.

### Cross-client recovery after a committed booking or cancellation

The shared runtime test simulates response loss after an HTTP success for a dedicated synthetic booking and its cancellation. Require one submission for each action and one matching appointment on both the Android calendar and website history. Check the start time, status and revision before and after cancellation. Kotlin compilation and 15 offline JVM tests passed. The new shared runtime scenario needs emulator evidence.

[Transport 6f1ccad](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6f1ccad5c1167fd8d62d00da7bc2115d9c7d0968) is under [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49562736385) and [isolated Samsung build](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49562736473) verification. The earlier [per-shop Android run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49560487386) passed. Next check the shared lifecycle logs and review interrupted payment recovery. All seven launch gates remain OPEN.

### Payment recovery before binding a provider reference

The offline Connect simulator blocks checkout retries while signed events await binding. An appointment with an unbound event now requires review. Once a matching failure is confirmed, the original request remains reusable. Settled or refunded Shop orders cannot reopen checkout through a stale pending order. Both new restart tests failed before correction and all 27 payment tests passed after correction. No Stripe account or live service was used. Next verify payment recovery across competing workers and inspect Android results.

[Shared calendar recovery 4d3d24d](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4d3d24d1c1cfdae4568f456e3034b230c65ac36f) is under [Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49563212199). The [Samsung build](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49562736473) passed and [Smart Import backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49561952571) passed 63 emulator tests. All seven launch gates remain OPEN.

### Refund recovery under contention

Four independent SQLite connections in worker threads race two distinct £15 refund requests with a retry of each against a £24.99 synthetic sale. Require both winning responses to return one key, a single reservation, one signed resolution and £9.99 remaining refundable after reopening. All 28 tests passed on each of three local runs. [Checkout recovery 51354aa](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/51354aa3100d795f1e811e426b4f2277e7fa435f) passed [27 payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49563845486/job/152610548417). Next review reconciliation after conflicting provider notifications. These tests use local fixtures only. All seven gates remain OPEN.

### Direct charges and zero platform commission

Signed Connect fixtures with a platform fee, transfer destination, on-behalf-of account or contradictory object type now fail before entering the queue or changing balances. Refunds with transfer reversals remain unconfirmed. Provider processing fees still use independent settlement evidence. The regression failed before correction. All 29 local payment tests passed, including corrected delivery under the same event ID. No provider was contacted.

[Refund contention 3d07799](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/3d077995ffe8ea2fa8d4ffdce67b737e993be2d6) passed [payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49564114513). [Single-shop Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49561133215) passed. Next verify Billing invoice evidence independently of connected accounts. All seven gates remain OPEN.

### Premium invoice isolation during recovery

A signed renewal cannot establish platform revenue if the supplied invoice evidence points to a connected issuer, transfer or platform fee, an out-of-band payment, a contradictory status or an unexpected outstanding balance. A failed collection and subsequent payment now have regression coverage using the same reference as a separate salon payment. Rejected notifications leave both ledgers unchanged and the corrected event can be delivered once. The new test failed before the fix and all 30 offline contracts passed afterward.

[Direct-charge checks 4372574](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/43725748247a9a97e12852df109c5adf3a876378) passed [GitHub payment verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49564360128). Next review lifecycle results for lost responses in the shared calendar. Stripe sandbox delivery remains unverified and all seven launch gates remain OPEN.

### Independent evidence for interrupted booking recovery

[The shared lifecycle job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49563212199/job/152608317194) passed but its log did not expose the individual response-loss result. The isolated runner now queries the disposable emulator after the Kotlin flow. Require exactly one record for that customer, day and start, matching the expected document, service, employee, synthetic flag, cancelled status and revision 1. Three local fixture checks passed including negative cases for duplicates and changed evidence. Next verify the explicit emulator log line.

[Premium isolation 400e13c](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/400e13c56cbcd00c6f77ef61f5c88a350d4952f1) passed [payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49564574114). [Smart Import Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49561952728) passed. All seven gates remain OPEN.

### Smart Import • written appointment dates

Day first accepts 15 Jan 2030 and month first accepts January 15, 2030. Support English month names and abbreviations, require a matching explicit order and validate the calendar date. Changing the choice clears the preview and approval. The written-date regression failed before implementation. All 19 import and encoding tests passed afterward. Chromium verified both numeric and written formats at 320, 390, 768 and 1280 px and captured the guidance at each width.

[Stored recovery evidence 8ce9fde](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8ce9fde676a8698ab901a5c2ae30b675ce7811e3) passed [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49564880846). Review [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49564880944) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49564880733) next. [Transport Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49562736385) passed. All seven launch gates remain OPEN.

### Firebase case 10480510 • inherited audit exemptions

The offline IAM review now requires a complete hierarchy with unique scopes, readable audit configuration at each level and at least one IAM or all-services DATA_READ entry. If any applicable entry has exemptions, require independent review. Retain only the number of exemptions. Missing parents, malformed lists and duplicate ancestor records cannot establish coverage. The regression failed before correction and all 16 offline tests passed afterward. No cloud operations were performed. Live SignBlob evidence remains UNVERIFIED.

[Written dates fe7d1ff](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/fe7d1ff2981a93e79693d39d1a7a93bfd2a5c724) has [responsive](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49565710747), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49565710862) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49565710968) checks underway. [Cross-client Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49563212199) passed. Next check explicit recovery evidence and static custom role verification. All seven launch gates remain OPEN.

### Firebase case 10480510 • exact booking writer role

The owner-provided read-only Cloud Shell evidence identified the project role BoustioStagingBookingWriter at stage GA. The verifier now checks that identity separately from the four permissions and exact synthetic-only condition. A different role with the same permissions cannot satisfy the combined check. Reject disabled, deleted, incomplete, contradictory and malformed role evidence. All 17 offline tests passed. No cloud policy or data changes. Database isolation and live signing dependencies remain UNVERIFIED.

[Audit exemption review ecb70cd](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ecb70cd81527e9c4aca27fc3e9af3c28a7efe23b) passed [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49566043300) and [prerequisites](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49566043298) with the protected job skipped. The [stored recovery backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49564880733) passed. Next verify the Android recovery marker and Smart Import browser checks. All seven launch gates remain OPEN.

### Batch Shop access reads for receipts and order history

Use a single transaction getAll for the business, subscription and Shop documents. Keep receipt reads separate until eligibility checks pass. The new regression requires both routes to stop after one batch for a missing shop. The existing read-only recovery wrapper now exposes the batch read with no write methods. The in-memory 1,000-customer exercise passed including 50 valid and 50 missing single-shop lookups. Next compare the HTTP emulator result with prior samples before drawing performance conclusions.

[Exact role 9782f7e](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9782f7e92586ab789838096b49b1b084a3c7bdae) passed [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49566331944) and [offline prerequisites](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49566331697). The protected job was skipped. [Native recovery](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49564880944/job/152614233685) explicitly logged one stored appointment after both lost responses. Written dates passed [responsive](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49565710747), [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49565710862) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49565710968). All seven gates remain OPEN.

### Newly onboarded calendars • business and refresh checks

The isolated business calendar derives the slug from the authenticated owner and verifies the stored business before returning it. The Android reader checks this slug, uses the bounded HTTP reader and discards responses superseded by another refresh. Duplicate and malformed appointment identifiers clear the view. Three in-memory route checks and 16 Kotlin/JVM tests passed including overlapping refreshes, a delayed failure, a foreign business and an account switch. Verify the shared runtime with fresh synthetic businesses next.

[Stored recovery Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49564880944) passed. [Batched access b6faa7b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b6faa7b312b0ba687a66004da5ae0b18f9dc61d3) passed [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49567094697) with [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49567095329) and [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49567094600) in progress. All seven gates remain OPEN.

### Two valid owners on one Android calendar session

Extend the shared emulator run with a second, separately registered synthetic salon. Switching to its valid session must clear the first calendar even when the server returns HTTP 200. Open the matching empty calendar, switch back and confirm that exactly one cancelled booking remains at revision 2. Kotlin compilation, 16 offline JVM tests and runner syntax checks passed. The new two-owner runtime case awaits CI.

[Scoped calendars d9821f3](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d9821f3bd29991d079afe5d54e898683eade5bd6) are undergoing [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49568042067), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49568041955), [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49568042018) and [isolated APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49568042080) checks. The [first batched Shop run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49567095329/job/152622180763) passed 68 emulator tests. Authenticated history for 1,000 shoppers in batches of 20 took 5.028 seconds with p95 114.19 ms. The median of the preceding four elapsed times was 7.634 seconds. Recheck subsequent samples before attributing the difference to batching. All seven gates remain OPEN.

### Smart Import from website API to Android calendar

Exercise the second synthetic owner's import through preview, approval, recovery, repeat approval and guarded undo. Check that Android receives one 45-minute appointment without private profile fields, the original business retains its own visit and undo leaves the second business empty. The runner independently checks one completed and undone batch and no residual synthetic contacts or appointments for that business. Compilation, 16 offline Kotlin tests, the local import lifecycle and the evidence checker passed. Confirm the explicit marker in the native emulator log next.

[Two-owner verification 20185a6](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/20185a64d4b1f4f752d87eb048a64bc57dc17c7b) is running [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49568477225), [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49568477125) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49568477243). The scoped calendar [APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49568042080) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49568042018) passed. All seven launch gates remain OPEN.

### Validate complete Android calendar responses

Reject the full isolated owner snapshot before rendering if a row includes private contact or batch information, malformed dates, invalid time ranges, unsupported statuses, missing labels or invalid revisions. Preserve the existing 500-row limit, unique IDs and account switching checks. The malformed status regression failed before correction. All 17 local JVM tests passed afterward.

[Website import recovery 9e62cd9](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9e62cd978fbb2932e7eedeedcf5a8c9da9261ae0) passed [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49569116413). Check [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49569116312) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49569116272) next. [Shop batching Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49567094600) passed. All seven gates remain OPEN.

### Subscriber Shop • read-only owner stock on Android

The isolated Android reader uses the existing authenticated Shop route and checks the business slug, owner flag, practice-only status and current session. It projects available and reserved quantities, listing state and prices in pennies. The display model excludes customer, order and cost records. Validate identifiers, prices, stock bounds, revision and reservation references. Clear the snapshot on offline refresh, sign-out or session change. All 18 isolated JVM tests passed. This is a data reader only. Next exercise website order reservation and cancellation in the shared emulator.

[Calendar validation 7955849](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7955849ea6e423d053e45d64199495d2c403a4af) has [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49569770157) and [APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49569770001) checks underway. The [owner switch backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49568477125) passed. All seven gates remain OPEN.

### Android stock and website reservations in isolation

The [import runtime job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49569116312/job/152629453265) confirmed the website import, Android recovery and guarded undo. The [stock reader cda0a94](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/cda0a9432206c0d3d48c40599d28c83a6288a087) passed its [isolated APK build](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49570229304).

Added a native test for a £9.75 offer, one collection order for two items, replay with the same key and cancellation. Check Android quantities and the underlying emulator documents independently. Keep the buyer separate from both owners. The local transaction fixture showed two available and two reserved, then four available and none reserved. Node syntax and 18 JVM tests passed. Next confirm the native job and exercise delayed checkout replies. No live payments or real records. Seven launch gates OPEN.

### Recovery after losing the checkout response

The [reservation test 19da676](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/19da67631714f7be7fdb7276eb4c286422240891) is under [Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49571096462). The [owner switch workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49568477225) passed.

Extend the isolated Android scenario to discard the successful checkout response body. Check the original key before and after checkout, reject a changed basket with HTTP 409 and ensure a late retry cannot reopen a cancelled reservation. Local transaction fixture retained revision 4 and four available items. Kotlin compilation and 18 JVM tests passed. Next check the independent emulator order count and stock after replay. All seven gates OPEN.

### Minimise Android stock transfers

The [import workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49569116312) passed including the emulator and APK checks. [Lost response coverage b587c7f](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b587c7fe5809e01871b82e7dda40298a5c082ae1) is under [Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49571468521).

Use an owner-only inventory request in the isolated Android reader. Query only pending orders and return stock, held quantities, prices and visibility. Omit private order details, costs, analytics and images. Keep the full website report intact. Local checks covered both paths, four malformed reservations and 18 JVM tests. Next confirm the exact response and employee denial in CI and check stock alert parity with the website. All seven gates OPEN.

### Subscriber low-stock settings across website and Android

Return the business's product threshold with the isolated inventory response, using the website default of three when unset. Flag available units at or below the threshold, including zero, without deducting reservations twice. Sort by available units. This is an Android data projection with no UI change.

All 19 JVM tests passed. The local fixture retained a custom threshold of two during reservation and cancellation. The [reservation backend suite](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49571096540) passed, including the 1,000 shopper history exercise in groups of 20. The [inventory change 0b9bd4a](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0b9bd4afdefddf7ffcd3e4d1384bce3efe7760d3) has [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49572138675) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49572138552) checks underway. Next confirm reservation and recovery evidence from the native jobs. Seven gates OPEN.

### Missing reservation data on Android

The [native reservation job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49571096462/job/152636549263) verified the sale price, reservation, retry and cancellation against stored emulator records. [Threshold parity 654881e](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/654881e50918b05d546e6761a9b0fb173782aeb9) has [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49572554884) and [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49572554821) verification underway.

Reproduced an incomplete inventory response showing zero reservations. The dedicated endpoint always supplies a map, so require it and accept only positive integer counts for held products. An empty map is valid. All 20 JVM tests passed after the fix, including recovery on the next complete response. Next check delayed checkout and inventory job logs. All seven gates remain OPEN.

### Firebase case 10480510 • reviewer evidence integrity

Reproduced false positives for ambiguous project log permission responses. Require an error-free list containing only unique requested permissions. Preserve valid partial results as UNVERIFIED. Malformed IAM membership entries also leave writer access unverified without losing independent deny evidence. All 19 offline tests passed. No cloud access or changes. Runtime isolation, actual log delivery and signing dependencies remain unverified.

The [delayed checkout native job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49571468521/job/152637866347) confirmed a single cancelled order and restored stock after a lost response. The [stock reader workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49570229343) passed. [Reservation validation df758f2](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/df758f2f4d4848ae390b3ceb6f4b3a72d9325c78) passed its [APK build](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49572974000). Next verify offline CI and inventory checks. Seven gates OPEN.

### Firebase case 10480510 • signing event consistency

[Reviewer evidence 08202d9](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/08202d9b25c356a1f378c256d30c1e050be6772d) passed [19 offline tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49573500850/job/152645130387) and [integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49573500538). The protected job was skipped. The [inventory emulator](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49572138675/job/152640257703) confirmed stock recovery through the smaller owner response.

Eight synthetic cases reproduced ambiguous signing successes. Reject inconsistent status details without exporting them and require a complete timestamp with zone and at most nine fractional digits. All 20 offline IAM tests passed after the fix. No cloud activity. Signing dependencies and runtime isolation remain UNVERIFIED. Next check the threshold and reservation jobs and review isolated Smart Import recovery. All seven gates OPEN.

### Smart Import recovery after undo

Keep historical receipts visible. Block active replay or recovery if either undo marker exists, even if null or incomplete. A future approval time also requires review. The new offline test failed before the correction. All five focused recovery and history tests now pass for diary and catalogue scenarios. Next verify the shared emulator suite and native regression.

[Signing verification c70268e](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c70268e2dd3765dc0a1c83e3a69b31a05e1e8b6f) passed [20 offline tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49573849029/job/152646366208) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49573848711). Protected verification was skipped. [Stock thresholds](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49572554821/job/152641745542) passed native reservation and cancellation checks. All seven launch gates OPEN.

### Smart Import approval and reviewed totals

The local transaction harness reproduced both import paths accepting altered preview totals. Recompute and compare the full summary including skipped row numbers alongside the existing write fingerprint. Both paths now return 409 without mutations, accept reordered map keys and replay an unchanged approval. All six focused tests passed. Next check the emulator assertions for untouched contacts, calendar and business details.

[Undo recovery 9503d75](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9503d754a5ba15c9704abcdf545eda07108ca42e) has [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49574249373) and [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49574249602) verification running. The [owner inventory workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49572138675) passed. Seven gates OPEN.

### Contradictory payment and refund evidence

The local Connect simulator previously accepted contradictory signed success fields. Reject pending actions, payment cancellations, remaining capture amounts and conflicting failure details before changing state or consuming the delivery ID. Across a reopened fixture, a corrected delivery with the original ID refunds exactly £3 once. All 31 local payment tests passed. No Stripe API, live payments or real funds. Provider sandbox verification remains pending.

[Smart Import totals 7316f63](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7316f63a224b2ae03d05938cc7cbb3fa0276fb8f) has [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49574812727) and [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49574812907) tests running. Next verify payment and import CI and check interrupted provider reconciliation. Seven gates OPEN.

### Reconcile conflicting payment IDs after restart

[Outcome validation ee2f806](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ee2f8066e2d8e3a25c0513bdc0f018345d1cad37) passed [31 payment contract tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49575291617/job/152651542524). [Undo recovery backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49574249373) passed including 69 emulator tests.

Reproduced a conflicting early payment disappearing behind a later failure on a different bound intent. Read the existing audit to retain a per-reference review hold across restarts. Prevent repeat checkout for that order or visit without crediting the mismatched amount. Other orders can proceed. All 32 local payment tests passed. The simulator has no automatic clearance of payment disputes. Next verify CI and preview integrity. All seven gates OPEN.

### Android recovery from interrupted Smart Import responses

Discard successful preview, approval and undo response bodies. Recover the preview token and approved totals, deny a second owner, and check that repeating undo preserves the original timestamp. Neither recovery nor approval may reopen the import. Independently verify one emulator session and its matching recovery pointer. Local diary and catalogue transaction checks passed along with 20 JVM tests and Node syntax. Next verify the native job.

[Preview integrity](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49574812727/job/152649840177) passed 70 backend emulator tests. [Payment conflict handling 8b84e6e](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8b84e6ef66a4ead73ad5788f4b6dabd3c6eac830) passed [32 isolated contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49575704017/job/152653017450). No provider calls. Seven launch gates OPEN.

### Concurrent authenticated Shop history across 20 subscribers

Add a separate wave of 100 simultaneous client requests from five distinct synthetic accounts per store. Validate each response and measure aggregate latency before rechecking post-load isolation. Keep the existing 1,000 authenticated shopper exercise in groups of 20 and the direct handler burst. Local fixture checks rejected duplicate users, missing tenants, mismatched receipts and private fields. Await emulator timings. This does not establish production capacity or 1,000 simultaneous authenticated users.

[Android import recovery 11bbbf8](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/11bbbf86a2caf5c1566171a1f407fdc6aaad4cff) is under [native verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49576529837/job/152656008030). Next check that job and measure request concurrency. All seven gates OPEN.

### Premium invoice recovery reporting

The isolated owner Billing report counts pending, failed, paid and recovered invoices from the existing ledger. Failed totals count each invoice once regardless of retries. Recovered amounts are a subset of paid revenue. No customer payment totals or staff reports receive this breakdown. All 33 local contracts passed including restart, replay and tenant separation. No external provider calls.

[Concurrent history test 00e358d](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/00e358dd3142307f0ebcdffdc71fb9143cca8c17) is under [emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49576913192/job/152657352388). The preceding nine batched runs of 1,000 authenticated reads in groups of 20 had median elapsed time 5.569 seconds against 7.634 seconds in four earlier runs. This comparison describes isolated runs only. Next collect the separate surge timings and check interrupted import receipts. All seven gates remain OPEN.

### Owner report • profit before VAT over time

Compare adjacent equal periods using the same UK dates, fulfilled sales, appointment receipts, product costs and operating expenses as the summary. Missing product costs affect only their own interval. Include quiet days, losses and the signed change in the report and CSV. Sixteen focused financial tests passed. Chromium checked the isolated report component at 360, 800 and 1440 pixels. The sample export preserved negative figures and left unavailable amounts blank. Next verify backend and browser checks.

[Premium collections 902ca1f](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/902ca1f0eacb9109b3380f88993129e8e529fd2a) passed [33 payment tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49577399738/job/152659109751). The [native import job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49576529837/job/152656008030) recovered all three lost responses with one session. The [authenticated surge](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49576913192/job/152657352388) reached 100 client requests in flight across 20 businesses, completing in 1,072 ms with p95 588.59 ms and p99 1,043.85 ms. This is isolated evidence only. All seven launch gates OPEN.

### Sustained authenticated Shop history traffic

Exercise all 1,000 synthetic accounts in ten consecutive waves of 100. Each wave spans 20 businesses. Keep the first wave separately visible and calculate overall percentiles from individual timings. Local checks confirmed the client peak, unique accounts and draining of an interrupted wave before abort. Await emulator results. This does not demonstrate 1,000 simultaneous sessions.

[Profit trend 891764d](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/891764d10ebef962b5422376ad67564705eb81b1) is under [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49578540310), [responsive](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49578540448) and [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49578540364) verification. Next check these jobs and record sustained timings. All seven gates OPEN.

### Authenticated client load up to 1,000 Shop requests

Following the [ten-wave change c485e2a](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c485e2a33ddaf326a20177488320f0e0f52a4689), add increasingly large bursts of 200, 500 and 1,000 reads before the existing post-load isolation checks. Each step drains and validates every result before advancing. Failure output records aggregate counts only. The local in-memory route fixture completed all 1,700 reads and 40 subsequent checks. A lost response in the 500 group prevented the 1,000 group in a focused test. These results do not establish emulator or production capacity. Next check the [sustained run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49578880292) and the new burst measurements.

The profit report revision passed [responsive](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49578540448) and [hosting browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49578540310) workflows. All seven gates OPEN.

### Case 10480510 • offline audit window counts

From a trusted checkout, use one private Cloud Shell snapshot with its matching START_BOUND_UTC and QUERY_END_UTC. Keep the snapshot outside the repository. Substitute the exact two UTC timestamps and private file path locally.

```sh
python3 security/staging_iam_review.py --summarise-window "$START_BOUND_UTC" "$QUERY_END_UTC" < "$PRIVATE_SNAPSHOT"
```

This mode exits before any authentication or network calls. It accepts an inclusive interval up to 72 hours. It deduplicates successful caller and target pairs without printing identities. Do not combine overlapping snapshots. An exit code of zero means the input contained usable counts only. Empty, malformed, failed-only and truncated reports return a nonzero code. The projected rows cannot establish delegation, log delivery completeness, or dependency absence. Keep dependencies UNVERIFIED and all seven gates OPEN. No change to the running Cloud Shell helper or restoration schedule. All 21 offline tests passed.

[Profit backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49578540364/job/152663224813) passed 75 emulator tests. [Ramp ea66739](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ea66739ec05d241c366b60f48d27344bc0482cf4) is under [emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49579514248). Next check burst and sustained measurements.

### Diagnose Shop history latency in the isolated emulator

The [sustained job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49578880292/job/152664454967) completed all 1,000 authenticated reads in ten groups of 100 over 14,613 ms. Overall p95 was 2,462.25 ms and p99 was 7,808.99 ms. The second wave alone took 7,934 ms. The cause is unverified.

Opt in to Server-Timing only for successful authenticated history responses in the emulator. Per request, distinguish the complete handler, its Shop work and the remaining elapsed time. The remainder includes client scheduling, queueing, transport and parsing. Do not subtract percentiles. Five focused local tests and the in-memory route exercise passed with fixture timing headers. Next verify emulator header delivery and compare steps. No production capacity claim.

[Offline signing summary 90ed0e8](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/90ed0e82df10c0bd41ae7da8935cb13db7a4a4c3) passed [21 tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49580005270/job/152668479594). The protected job was skipped. Dependencies remain unverified and all gates OPEN.

### Android owner deposit estimates in the isolated build

[Shop timing 4de2a76](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4de2a76ad588d8f89badea43cd77d4ff32304261) passed [backend verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49580566779) with 78 backend cases. For 1,000 concurrent synthetic history reads across 20 shops the client p95 was 4,714.53 ms, handler p95 184.48 ms and paired outside-handler p95 4,674.03 ms. Investigate emulator routing separately before drawing capacity conclusions.

Android can now read the authenticated owner's manual deposit settings over loopback. Estimate in pence with service and customer precedence, a fixed cap and half-up rounding. Clear stale data and withhold ambiguous estimates. The booking server still determines the actual deposit. Local JVM suite passed 21 tests. Next verify lost website responses, conflicts, owner isolation and audit records against the emulator. All seven gates remain OPEN.

### Deposit recovery through the website API and Android test client

[Deposit reader d652f47](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d652f47fd606424c3b8d91ecf4b28d8b3a3525f4) is under [Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49581958432). The isolated runtime scenario now discards a successful settings response, clears offline estimates, reads the saved revision, rejects a stale retry and checks both customer rules and a service override. Verify that another owner and a buyer have no access and only the two accepted edits appear in the emulator audit.

Local checks passed for compilation, 21 JVM cases, Node syntax and a synthetic settings transaction fixture. Hosted runtime evidence remains pending. Next investigate the delay outside the history handler. No live collection or activation. All seven gates OPEN.

### Split synthetic history request latency on the emulator host

[Deposit recovery d53d8af](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d53d8afa809a7310b911d48f7b38d374d9bed9ac) has [native runtime](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49582289373) and [backend checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49582289200) pending. The earlier [Samsung test build](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49581958298) passed.

The 200, 500 and 1,000-client history checks now measure time before entering the handler, after handler work until response headers arrive, and while reading the body. Compute each split per response using the common host clock. Reject missing timestamps and invalid ordering. Report aggregate durations only. Six focused tests, syntax checks and a simulated 1,000-session fixture passed locally. Next inspect hosted timings and verify the deposit audit marker. These measurements do not establish production capacity. All seven launch gates OPEN.

### Read-only Android reconciliation of manual receipts

[Emulator timing split d2ae52a](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d2ae52a3890433a47519d23fe174d79d263925e7) awaits [backend verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49582637966). The [previous 1,000-client Android run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49579514183) passed.

The isolated owner reader recalculates GBP pence totals from active manual entries, excludes voids and checks the overall, appointment, Shop and payment method totals. Clear on duplicates, stale sessions, malformed responses or contradictory provider verification. No receipt details leave the reader. These are manual records with no provider settlement evidence. Local verification passed 22 JVM tests plus a Node fixture recording an appointment, a Shop sale and a void. Next verify dropped manual recording and void responses in the native emulator lifecycle. All seven gates OPEN.

### Recover manual receipts and corrections through the native test client

[Android manual totals 6be8fbc](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6be8fbce035c26c972b77b65db358d7d73c19ac4) are under [Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49583179532). [Deposit backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49582289200) passed 78 backend tests. The [initial timing Android workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49580566518) passed.

The native test records a manual cash amount against its own temporary appointment and voids it before the existing cancellation. Discard both success bodies, reject stale retries and read the ledger after each change. Independently check the owner, source, amount, action and exactly two audit records. Local compilation, 22 JVM tests, Node syntax and an isolated retry fixture passed. Next confirm both audit markers in native runtime logs and review the latency split. No payment provider involved. All seven gates OPEN.

### Identify client delay during Shop history bursts

[Receipt recovery a4dee3e](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a4dee3eff291d4b264dbdce2a5009970d06e2438) awaits [native runtime](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49583709640). [Deposit runtime evidence](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49582289373/job/152676719318) confirms recovery, owner separation and audit history. [Backend timing run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49582637966/job/152677966226) passed 79 backend tests. For 1,000 synthetic history requests the client p95 was 4,440.72 ms and the pre-handler p95 was 4,405.32 ms.

Measure each request from start to Undici sending headers and from there to emulator handler entry. Reject missing, duplicate or out-of-order samples. Only anonymous duration summaries are reported. Seven focused tests and a local loopback fixture with 1,700 timed reads passed. Next compare the hosted split across all three group sizes. No production capacity conclusion. All seven gates OPEN.

### Smart Import approval time and delayed recovery

[Client dispatch diagnostics b2e218f](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b2e218fbee4c3dc90cc630271a5682c3c16b205c) await [hosted verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49584405541). The local Smart Import regression reproduced an inconsistent receipt returning 200 when the recorded preview expired at approval. Recovery, replay and history now validate any recorded expiry against the approval timestamp. Valid receipts remain recoverable after expiry. Preserve existing support for older completed receipts without an expiry field.

Seven focused tests and both isolated diary and catalogue lifecycle fixtures passed. Next verify hosted import and recovery tests and check the manual audit marker. All seven launch gates OPEN.

### Case 10480510 • distinguish requested and runtime signing identities

[Approval window fix 06e73d9](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/06e73d91d35e6adcac025a102818f0cc25273a74) awaits [backend checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49584765984). [Receipt recovery backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49583709589) passed 79 cases.

When a SignBlob log carries request.delegates, keep its ordered service accounts separate from the runtime caller's delegation chain. A requested intermediary alone cannot establish a Firebase Admin caller. Reject malformed resources, repeated intermediaries, target duplication and conflicting third-party delegation evidence. A redacted or absent request chain cannot establish that no intermediary exists.

22 isolated review tests passed, including payload redaction. No protected verification, IAM changes or cloud activity triggered by the tests. Signing dependencies remain UNVERIFIED. Next confirm hosted offline tests and native receipt evidence. All seven launch gates OPEN.

### Automatic Premium invoice recovery in the Stripe simulation

[Signing identity checks 58884fe](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/58884fe93dfca3217d2e93e42c784dad4ab3c7eb) passed [offline readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49585174874) and [prerequisites](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49585175041). The protected cloud job was skipped. [Native runtime evidence](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49583709640/job/152681793841) confirms manual receipt and void recovery with exactly two audit records.

A local regression showed an incompatible manual invoice could be counted by the automatic renewal simulation. Reject explicit manual collection, zero attempts, inconsistent attempted flags and overpayment before recording a failure or recovery. Preserve compatibility with minimal fixtures and leave Connect state untouched. All 34 isolated payment tests passed. Next verify hosted payment tests and review the client dispatch sample. No Stripe API calls or live services. All seven gates OPEN.

### Compare Firebase Hosting and Functions emulator paths

[Automatic renewal 1088838](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/1088838215ee31b2dae471adab89120d9bce9502) passed all [34 payment tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49585687730). The [Smart Import backend run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49584765984) passed 81 cases including approval expiry. In the [dispatch sample](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49584405541/job/152684284724), client dispatch p95 was 99.72 ms and dispatch to handler p95 was 5,472.21 ms at 1,000 simultaneous synthetic requests.

Repeat the same 200, 500 and 1,000 authenticated Shop history reads on the loopback Functions emulator. Require the same ownership and receipt checks, invalid-token rejection and cross-store isolation. Keep separate measurements as the second route can have warmer caches. Seven focused tests and two local simulated passes of 1,700 reads each succeeded. Next inspect both paths in the Firebase emulator workflow. No production inference. All seven gates OPEN.

### Owner expense comparisons for the isolated Android client

[Hosting and Functions comparison 79b9694](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/79b969437e5ac716ec4091bd457b4914f380b34d) is under [backend verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49586290416). The owner-only expenseSummary request uses existing website calculations for a bounded date selection and the preceding equal-length period. Read expense documents only after owner and subscription checks. Return GBP categories and trends without individual records, IDs, actors or customer information. Reject invalid dates, unsupported fields and malformed stored costs.

Local syntax checks and a synthetic transaction fixture passed for duplicate submissions, owner isolation, comparison dates, voids and field minimisation. Next verify the hosted result and reconcile category and trend totals on Android. All seven launch gates OPEN.

### Android owner expense comparison checks

[Summary endpoint 2da75f3](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2da75f3bba5d7fbb4733e708be9c5819c1fcb55a) awaits [emulator checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49586971143). The isolated Android owner reader validates current and preceding date bounds, checks signed differences and independently reconciles both category and time series amounts with the totals in GBP pence. Clear the view on session changes, disconnects or contradictory responses. No individual expense records are required.

23 local JVM tests passed including large totals and the UK clock change. Next test website expense retries, date comparisons and correction history through the native emulator. All seven gates remain OPEN.

### Recover a website expense and correction on Android

[Owner comparison reader ff83ca1](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ff83ca1401adb4807e0fd6771db34181186b2bdd) awaits [Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49587434387). The native emulator scenario now loses both expense and void replies, retries the original keys and rejects a changed amount. Confirm the original day and the subsequent comparison, test unrelated accounts and sign-out, then verify a single voided expense with its original owner and amount.

Compilation, Node syntax, 23 local JVM tests and the synthetic expense transaction fixture passed. Hosted native execution remains pending. Next confirm the stored correction marker and review route timings. All seven gates OPEN.

### Repeat the 1,000-session comparison in reverse order

[Expense recovery b45b3ac](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b45b3ac9159ac1244bce1ef7546a036a8c73965b) is under [native verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49587640319). The [first emulator route comparison](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49586290416/job/152691049251) passed 82 backend cases. At 1,000 concurrent clients the Hosting route p95 was 4,767.45 ms, followed by 3,596.43 ms for Functions directly. The second pass may benefit from warm caches.

Repeat the highest load through Functions then Hosting, retaining both timing distributions and checking the same 20 businesses and 1,000 sessions. Local verification passed seven focused tests and 5,400 timed requests against a simulated loopback handler. Next inspect all four hosted samples, including post-load isolation. These checks cover synthetic order history only. All seven gates OPEN.

### Owner reconciliation exceptions for Android

[Reverse load order 466de83](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/466de83523bee161c58dcc17b8756d062b85b28a) is in [emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49588053870). The synthetic owner endpoint now shares booking and Shop settlement checks with the full report. It returns group counts and reason frequencies only. Fee reviews can overlap booking exceptions and must stay separate. Omit manual receipts, expenses, attendance and all customer identifiers from this read.

A local transaction fixture matched the website report, rejected staff and foreign access, and checked date filtering. Expense and manual receipt recovery fixtures also passed. Next validate the reason counts and populations in the isolated Android reader. All seven launch gates OPEN.

### Investigate the failed reverse-order load check

[Run 49588053870](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49588053870/job/152697372959) failed one read in a 1,000-session group with zero timeouts. Its log lacks the route and cause. This remains unresolved. [Owner summary 71ceabf](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/71ceabf5537a08bee05ffcd938dde3ad4027e504) has [backend verification pending](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49588796308). The [Android expense runtime](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49587640319/job/152695893683) confirmed retries, comparisons and void evidence.

Record fixed error categories, route and pass without exception details or identifiers. Keep all failures fatal, retain the original concurrency and do not retry failed reads. Seven focused tests including injected failures and a 5,400-read loopback simulation passed. Next inspect emulator logs for recurrence before drawing capacity conclusions. All seven gates OPEN.

### Reconcile exception populations on Android

[Redacted burst diagnostics e4b5cfb](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e4b5cfb357d6de24b15a7f8962aafa31bbde4027) await [emulator evidence](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49589563067). The access step in [the subsequent run after the single failed read](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49588796308) passed. The original cause remains unverified.

The Android isolated owner reader checks dates, ownership, count bounds, percentage rounding, reason totals and fee eligibility. It distinguishes missing, stale and invalid evidence from flagged or cancelled bookings that still have a matched statement. The runtime fixture checks sign-out, wrong owner, buyer, date filters, a cancelled appointment and unchanged review collections. Local checks passed 24 JVM cases, Node syntax and synthetic missing, stale, invalid and filtered examples. Next confirm native runtime evidence and compare all four peak reads. All seven gates OPEN.

### Smart Import catalogue undo and owner deposit rules

[Android reconciliation 5653457](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5653457341b8aa11b60ca6ee25bd5d143f2fb08a) awaits [runtime verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49590210218). [Backend run 49588796308](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49588796308) passed 82 cases. Peak p95 was 6,328.44 ms for Hosting and 4,825.29 ms for Functions, followed by 4,692.82 ms for Functions and 5,754.48 ms for Hosting. The earlier single failure remains unexplained.

A synthetic undo returned 200 despite an active service-specific deposit override. Check the current deposit policy within the undo transaction and return conflict while the service is referenced. Preserve the owner’s policy, catalogue and approved receipt. Seven focused tests plus diary and catalogue recovery fixtures passed, including a subsequent undo with only a returning-customer override. Next confirm the hosted regression and review remaining Smart Import dependencies. All seven gates OPEN.

### Preserve linked appointment evidence during Smart Import undo

[Service deposit guard a9966f5](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a9966f5bf97809a73032dbad2ce1e4f45a2ed072) awaits [hosting checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49590810637). [The diagnostic run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49589563067) passed 82 cases including both Shop load orders. The earlier isolated failure did not recur and its cause is still unknown.

Undo previously returned 200 for a visit linked to a saved booking terms document. Check booking terms, payment reviews, attendance and manual receipts in the transaction before deleting any visit or contact. Use the same attendance key as the website. Seven focused tests, both import lifecycle fixtures and owner reconciliation checks passed locally. Next verify each dependency on the hosted emulator. All seven launch gates OPEN.

### Android verification of Smart Import and service deposits

[Linked appointment protection ef15d5f](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ef15d5f6070e0c042b9829837d26f76cc4a27623) awaits [emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49591190738). The [reconciliation backend run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49590210492) passed 82 tests including both Shop load orders.

Use an isolated imported service and owner deposit settings. Discard the approval reply, recover the approved import, and confirm that undo fails while Android still sees the £8 override. Only after the owner fixture explicitly clears the override can undo succeed. Recover a lost undo reply and check the original service, default deposit, retained settings audit and batch owner. The local lifecycle fixture, Node syntax and 24 JVM tests passed. Next verify the native audit marker. All seven launch gates OPEN.

### Align Smart Import recovery with history and undo

[Android deposit recovery c84e0ba](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c84e0ba7e5782fc540699d5c0ee214cc71bc7930) awaits [native runtime checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49591637708). [Deposit protection](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49590810637) passed 82 backend tests. A local failure showed that an incomplete preview carrying approval metadata could still proceed. Reject partial approval metadata and validate stored import type, group sizes, IDs and signature format consistently on recovery, approval replay, history and undo. Older completed receipts without manifests remain readable without undo.

Eight focused cases and both diary and catalogue recovery fixtures passed locally. Next verify the hosted regression and the Android override audit marker. All seven gates OPEN.

### Check Shop refund attempts against recorded settlement history

[Smart Import manifest checks 0a2dfb3](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0a2dfb3c8168f188fd819f3de66df91cd9ebb67b) await [hosted verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49592220103). A synthetic return was previously counted as reconciled when the supplied attempt list was invalid. For statements carrying attempts, verify each successful amount and timestamp against refund history, validate terminal statuses and reject totals beyond the remaining payment. Keep failed and cancelled attempts out of returned funds. Retain stock evidence and compatibility with older statements lacking the attempt field.

The new regression, 16 local finance cases and 34 isolated payment contracts passed. Next check hosted reconciliation and recovery of partial refunds under retries. All seven launch gates OPEN.

### Match appointment refund attempts by payment component

[Shop refund evidence 1b89303](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/1b8930391021966ab5ee913921405cfb06b53a24) is in [backend verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49592640575). [Linked appointment checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49591190738) and [catalogue recovery backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49591637720) each passed 82 backend cases.

Save simulated refund attempts in the appointment review and compare them on retry independently of map order. Reconcile deposits, balances and tips separately. Allow independent parts to complete in different orders, while requiring a single pending attempt per component to remain under review. Never treat a failed or pending refund as returned funds. Preserve historical snapshots without attempts. Both targeted regressions, 16 finance cases and 34 payment contract tests passed locally. Next verify the emulator results and the Android override marker. All seven gates OPEN.

### Preserve Shop settlement evidence on retry

[Appointment refund evidence](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/70b02a869b8d092e031e04b5d3765e645eaa6165) · [backend verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49593033605)

The synthetic Shop transaction now reads the existing settlement before writing. Identical evidence retains its timestamp across retries, while changed evidence or an invalid timestamp triggers a fresh snapshot. Local replay reproduced two writes before the fix and one afterwards. Changed attempts, key order, invalid time, owner isolation and 16 finance tests passed locally. Next check stored update times in the emulator and verify refund delivery recovery. All seven gates OPEN.

### Interrupted Shop settlement replay

[Snapshot change](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/54aa9f2fc913fe2bf0233c60d6523b44c9691255) · [first run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49593779658)

The interruption fixture needs to forward transaction reads to reach its simulated write failure. Verified that failure locally, then confirmed one write after recovery and replay. Assert unchanged Firestore update times after duplicate failed, cancelled and recovered successful refund notifications. [Import receipts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49592220103) and [Shop refund checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49592640575) each passed 83 backend cases. The [Android runtime](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49591637708/job/152710351784) confirmed deposit override survival after undo. Next verify the interrupted recovery in hosted emulators. All seven gates OPEN.

### Shop refund retry authorisation

[Recovery fixture correction](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/dfb11980a31caef1f1c7a51d347d7f03404488c6) · [verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49594142037). The [previous failure](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49593779658/job/152718073765) was the missing transaction read in the test double. [Appointment verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49593033605) passed all 83 backend cases, including synthetic history for 1,000 shoppers across 20 businesses.

Before selecting a fresh simulated refund key, check the owner's retry event against the preceding failed or cancelled outcome and simulated payment history. Check queued retry requests against their original owner, time and amount. Repeat validation when recording the result. Four invalid cases reproduced locally before correction. All 13 refund evidence checks, 16 financial tests and 34 payment contracts passed locally. Next verify hosted retry and recovery results and retry the [Android emulator package installation](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49593779987/job/152718076244) once the workflow finishes. All seven gates OPEN.

### Owner Shop refund retry receipts

[Worker checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ec6f218794ac7bdb057e0e185046c50c464a77e6) · [backend run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49594992354)

Only acknowledge a replayed request if the existing retry receipt matches the owner, amount and timestamp. Reject orphaned receipts and inconsistent prior outcomes before enqueuing work. The local command harness reproduced six inconsistent cases before correction. All eight command cases and 13 worker cases passed locally. Added hosted checks for a changed actor and amount followed by recovery with the original evidence. [Android Smart Import receipt workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49592220140) passed. Next verify both Shop runs and the Android package retry. All seven gates OPEN.

### Conflicting payment identities after restart

[Shop retry receipt check](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/1c3d1bba417f280914c03a82d35a83030bfdbb58) · [workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49595296039). [Interrupted settlement recovery](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49594142037) passed all 83 backend cases.

A conflicting early payment identifier could still permit a simulated refund after a later successful payment. Reproduced against reopened SQLite state. Block full and partial refund initiation for the affected reference, retain payment totals and exclude it from refundable money. Independent orders remain refundable. Local results include 35 payment contracts, 16 financial tests and 13 refund audit checks passing. Next verify hosted restart coverage and review conflicting callback handling. Synthetic fixtures only. All seven gates OPEN.

### Settlement reporting during payment identity review

[Refund protection](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5eaaf4ea353670dfb970ee282d7318502e4ba86a) passed [payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49596088921). [Shop retry worker](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49594992354) passed 83 hosted backend cases.

A signed fixture statement after conflicting payment identifiers previously yielded £24.49 of apparent Shop settlement in the regression. Retain both signed statement events and reject duplicate delivery, while withholding disputed Shop and appointment fees and net settlement in detail and aggregate reports. The missing statement count includes statements unusable for reconciliation. All 35 local contracts passed after the fix. Next check hosted contracts and verify downstream reporting remains consistent. All seven gates OPEN.

### Payment reference conflicts in owner reports

[Conflicting statement protection](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/87608277ad6c81774dfc3693746bd7098d16113f) passed [35 payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49596429208). [Owner retry verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49595296039) passed 83 backend cases.

Preserve intent_mismatch as a distinct unresolved Shop reason. The website explains which provider reference to check before a retry or refund. Android accepts the same reason while rejecting unknown values. The original order value remains separate from unverified payouts. Local settlement regression, 16 finance cases and 12 JVM tests passed. Offline Chromium rendered the settlement panel at 320, 390, 768 and 1280 pixels without horizontal overflow. Next verify hosted results and continue Smart Import recovery checks. All seven gates OPEN.

### Smart Import skipped row recovery

[Owner exception reasons](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/57ea7f50a23ac9ce20dfd8cc299084f9f3257c42) · [verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49597628835)

A recovery fixture returned 399 new contacts plus two skipped rows for a file limited to 400 records. Reject impossible totals, unordered skips and references beyond the last possible row on preview and approval recovery. A visit can create a contact on the same row. Preserve that overlap and the header offset. Eight local import recovery cases passed, including the valid 400-row boundary. Replayed diary and catalogue replies also passed locally. Next verify hosted checks and compare receipts with the submitted batch size. All seven gates OPEN.

### Match recovered import receipts to the submitted file

[Skipped row validation](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/577b73e5a0eaad9310a55811a298cde24c9ea8d5) · [hosted verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49597982556). [Browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49597628686), [responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49597628707) and [isolated Samsung build](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49597628589) passed for payment reference reporting.

Recovery previously accepted a summary claiming two new contacts for one submitted row. Compare the original input with saved skip positions, appointment count and contact bounds before returning a preview or replaying an approval. Catalogue recovery checks distinct staff and service counts while allowing existing services. No new file data is persisted. Nine local regressions passed plus synthetic diary, catalogue, linked appointment and deposit recovery fixtures. Next verify hosted import runs. The [Android device job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49594142095) was retried after Maven HTTP 429 during dependency resolution. All seven gates OPEN.

### Android contact batch recovery across lost replies

[Source matching](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d43e8dad95d91d9fef17225cb7f8466bd9ca78d6) · [backend verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49598620387). The [payment reference backend run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49597628835) passed 84 tests.

Extend the Android runtime scenario after diary undo. Lose the contact preview, approval and undo replies, require one saved contact with row three skipped, reject recovery and approval at a different batch position and check that the calendar remains empty. The emulator must preserve one recovery pointer per batch and both undo receipts. Local Kotlin compilation, JavaScript syntax and synthetic in-memory batch replay passed. Next confirm the native runtime marker on GitHub Actions. All seven gates OPEN.

### Calendar revision checks across booking and import transactions

[Android import recovery scenario](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/fa675761f8a8ddca4bbfc99525cfdb23fb9e0d25) · [runtime checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49599273171). [Skipped row backend verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49597982556) passed 84 cases.

The local import fixture previously accepted a string revision and appended a digit to it. Validate every affected day before staging any revision changes. New days start at one. Reject malformed or exhausted counters and preserve other stored fields. Local create, cross-day reschedule, cancellation, import approval, undo and staged recovery checks passed, including an invalid second day leaving the first unchanged. Next verify these paths in hosted emulators. All seven gates OPEN.

### Appointment revision integrity

[Calendar day checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/1fb90914f8c64011044707aa4169adf192cd9d77) passed [86 backend tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49599788323) and [Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49599788630). [Staged import runtime](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49599273171/job/152737753156) confirmed duplicate skipping, recovery and undo. The earlier [Android dependency retry](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49594142095) passed.

The local fixture reproduced a cancellation accepting a null revision as zero. Reject invalid stored counters and increments beyond safe integer precision, while retaining legacy records without the field and idempotent cancellation acknowledgements. Local booking, cross-day move, cancellation, import undo, and day counter checks passed. Next verify the isolated Firestore regression and review Android revision handling. All seven gates OPEN.

### Android change request validation

[Appointment counters](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/251cbc4e27396e5de65734b8c7a911f01a6b6309) · [backend workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49606249413)

Before submitting a calendar change, require a recognised action and an integer revision that can advance without exceeding the Android calendar range. The new test initially counted 16 invalid submissions reaching a fake transport. All 13 local JVM tests now pass, including malformed actions, a valid server conflict and interrupted submission recovery. Next verify hosted Android tests and calendar read consistency. All seven gates OPEN.

### Consistent calendar and customer history reads

[Android request validation](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2c0d4ddd47427f54aa3df83a346dd4f13422d29e) · [Android tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49606524339)

The owner calendar, employee calendar and customer history now use the same revision validation as appointment changes. Legacy records without a counter read as zero without a write. An explicit invalid value leaves the response unavailable so clients cannot act on a fabricated revision. Five isolated history route checks passed locally along with booking change and import undo checks. Next verify the emulator read regression and pending Android runs. All seven gates OPEN.

### Legacy cancellation acknowledgement

[Calendar read alignment](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6cac637ec3a95fad62c817f43856c7281e405db1) · [backend checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49606830540)

An already cancelled visit without a stored counter can legitimately return zero. The Android client previously rejected this reply. Require a successful cancellation acknowledgement with the same business, appointment and zero request revision. A zero reschedule response, missing confirmation or mismatched identifiers remain invalid. The isolated management route rejects a stale nonzero request for that legacy visit. Local results include 14 JVM tests, five history cases and authorised, denied and stale route replays with no stored changes. Next verify hosted recovery and access checks. All seven gates OPEN.

### Android calendar response checks

[Legacy acknowledgement](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/198fcf4ba69a4455de84d3f15f2433c396a2b34d) · [hosted verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49607370264). [Appointment counter verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49606249413) passed 86 cases including 1,000 synthetic shoppers.

Owner and employee previews share checks for appointment fields, identity, timing, status, revision and duplicate IDs. The staff calendar additionally verifies the requested day and the two catalogue references, and rejects customer data in the calendar response. Owner responses retain the existing narrower field set. All 27 local JVM tests passed. Next verify both Android runtime paths and the pending backend reads. All seven gates OPEN.

### Consistent staff permission denials

[Legacy cancellation verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49607370264/job/152766907576) failed at the unauthorised request assertion on line 1668. The HTTP 403 was correct. The response contained synthetic flags instead of the existing generic unavailable error. Reproduced locally and aligned membership denials with the business scope denial. The unchanged hosted assertion is retained. Local checks passed for the exact denial response, authorised replay, stale rejection, unchanged records, five history responses and calendar changes. Next verify the corrected hosted test, then continue customer directory checks. All seven gates OPEN.

### Employee directory response validation on Android

[Staff denial correction](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/40a7cc6d935e11aaeb65c421a545b93614e7eb21) · [verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49608255410). The [calendar and history backend checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49606830540) passed 86 cases, including 1,000 synthetic shoppers.

The isolated Android directory accepts the current business, preview flags and up to 500 distinct customer IDs and labels. Clear the view if the unpaged response carries unexpected fields, invalid IDs, malformed labels, duplicate customers or another business. The regression covers empty and full directories, over-limit responses and stale data after rejection. All 28 local JVM tests passed. Next verify Android runtime permissions against the emulators and review directory pagination. All seven gates OPEN.

### Directory pagination privacy

[Android directory checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/3626502a54f25b4ef5bc6d454d4645a55efec27e) · [Android workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49608374947)

A synthetic one-row query previously exposed a disabled account ID as the next cursor. Resolve authentication records in batches of up to 100, restore requested ID order and filter unavailable, disabled and staff identities before selecting the cursor. Stop after finding one additional eligible customer. The cursor is the last visible ID or null. Local checks passed with reversed authentication batches, 1,000 visible customers, hidden identities, search and empty results, plus history and cancellation regression checks. Next verify hosted directory capacity and membership denial tests. All seven gates OPEN.

### Android directory recovery in the isolated JVM harness

[Visible cursors](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/db8ac52d673a17f016bb6b61f298253fdcaa5c25) · [Backend verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49608668379) · [Staging checks passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49608667808)

The employee runtime harness now requests 100 customers at a time and rechecks session and connectivity around each page. It rejects malformed, repeated, cross-business or excessive pages and renders only after a terminal cursor. Each page is a separate read, so concurrent edits can still affect the traversal. All 31 local JVM tests passed, including 1,000 synthetic customers, a 50-page bound, timeout, denial, offline interruption and clean retry. Next check the hosted permission matrix and exercise encoded cursors over local HTTP. All seven gates OPEN. No live or device capacity claim.

### Customer directory field minimisation

[Android client](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/31262758e67a62fc3a79c14ce61451bf1792b4ee) · [Isolated APK passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49609501633) · [Android checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49609501690) · [Staff denial fix passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49608255410)

The loopback HTTP check confirmed encoded cursors, a second-page 403 and a complete restart with 101 synthetic customers. The corrected staff denial run passed 86 emulator cases. Project only owner and synthetic fields from appointments for directory reads, preserving membership checks and the existing source limits. Add hosted assertions for private appointment fields, search and exact lookup. Local projection checks covered 1,000 customers and hidden identities. Appointment revision, history and legacy cancellation checks passed locally. Next verify the hosted projection and traversal time, then check recovery with interrupted customer lookup. All seven gates OPEN.

### Isolated Android employee search and exact lookup

[Directory projection](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0d45af431add3adc012195c181d713b98908aa6c) · [Staging checks passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49610035955) · [Pre-projection backend baseline](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49608668379)

Before projection the emulator traversed 1,000 distinct customers across 10 pages in 1,362 ms. The isolated JVM client now carries encoded name filters across pages, checks normalized labels and accepts only zero or one matching ID for exact lookup. Employee runtime tests exercise both requests with each permission mode. All 35 local tests passed including timeout, session change, recovery, Unicode and unrelated results. Local HTTP fixtures also passed search, lookup, second-page denial and restart. Hosted runtime checks pending. Next compare projection timings and check the operating limits of filtered searches. All seven gates OPEN.

### Smart Import staged availability at capacity

[Employee lookup](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e128d5b74655896864b607614d5243fd109f5404) · [Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49610713449)

A local reproduction returned HTTP 200 for a later batch adding one appointment to 500 existing visits, while preview would reject it. Apply the existing 500-appointment and 1,000-contact ceilings before returning advisory results. Local synthetic checks passed just below, at and above each ceiling, with no advisory writes. Diary and catalogue recovery passed. A hosted emulator regression checks the last free slot, rejection at capacity and recovery after fixture cleanup. Next verify hosted results and check how the website handles an interrupted staged review. All seven gates OPEN.

### Smart Import advisory response validation

[Capacity guard](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d84781bdcf9e686017a5d8d894112660ae5d84e4) · [Capacity run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49611137890) · [Directory field projection passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49610035992)

Before preview, accept only a scoped synthetic availability response with unique, in-range issue rows and valid earlier references. Reject unrelated fields including approval tokens. The existing generation and interruption handling stays in place. Local checks passed for 12 appointment cases, 8 encoding cases, the website script syntax and a same-file recovery fixture. No markup or styling change. The directory projection run passed 86 emulator cases with 1,000 customers across ten pages in 1,154 ms, one exact lookup in 70 ms and six search results in 501 ms. Timings vary across runners. Next verify hosted capacity and advisory checks and review independent Shop recovery. All seven gates OPEN.

### Reconciliation evidence timestamps

[Website advisory validation](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ae1f2c2ede5be1a6490f408f73601d497c6aeb5c) · [Browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49611514673) · [Backend verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49611514648)

Two local regressions showed that a positive safe integer outside the JavaScript date range could count as a valid check time. Apply the same timestamp bounds to Shop statements, appointment reviews and their transaction evidence. Invalid checks remain exceptions and cannot set the oldest verified timestamp. All three focused tests passed after correction, covering Shop returns, product margins and appointment reconciliation. Import capacity and recovery fixtures also passed. Next verify pending hosted regressions and inspect replay recovery for individual subscriber Shops. Seven gates OPEN.

### Subscriber Shop recovery request bounds

[Prior reconciliation change](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d10ce7e31e6a5682361af01b34ff2144b92bba99) · [Android directory recovery passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49609501690) · [Website browser checks passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49611514673) · [Responsive checks passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49611514690)

An empty product ID returned a successful missing-order lookup. Checkout and recovery now validate ID and unit price against the catalogue format before looking up a key. Existing valid receipts still recover independently of catalogue edits. Local synthetic checks across two subscribers passed 36 receipt cases, 24 malformed basket rejections without state changes and two maximum-boundary lookups. Added emulator coverage before the concurrent buyer test. Next check hosted outcomes and review how pending and fulfilled orders are presented after retries. All seven gates OPEN.

### Customer receipt integrity across subscriber Shops

[Basket validation](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/96a888309a163723fd1d7bcd0d2dff5d72a2030b) · [Backend workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49612354736) · [Smart Import capacity passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49611137890)

A local fixture returned a receipt whose lines disagreed with the stored total. Check the full page before returning any receipts. Validate line fields, amounts, fulfilment stages and timestamps while accepting historical orders without product IDs or resolution dates. Two synthetic subscribers passed 28 invalid and eight valid history cases, with no state changes. Basket recovery and three focused finance tests passed. Hosted coverage exercises both page modes, restores only the synthetic fixture and checks subsequent reads. Next verify the hosted 1,000-shopper runs and check return detail consistency. All seven gates OPEN.

### Partial return recovery across subscriber Shops

[Receipt validation](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ff8da786e6b914e8062bb0193089c41cdaf5f8d2) · [Hosted receipts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49612754981) · [Advisory backend checks passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49611514648)

A saved partial return with a substituted amount was accepted in customer history. Reconstruct the selection from the purchased lines and compare quantities, names, prices, IDs, reason eligibility and amount before customer history or return request and decision replay. Existing independent audit evidence remains required for restocking and refund processing. Across two synthetic subscribers, 40 malformed histories were rejected and 12 valid histories passed. Local request and decision retries also passed, including unchanged state on rejected retries. Next inspect hosted order and return workflows and verify the separate worker evidence checks. All seven gates OPEN.

### Simulated refund outcome replay

[Partial return checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/64802adecc381466870c1ae1c1c80b1f184cbf2e) · [Return workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49613137290) · [Basket backend passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49612354736)

Nine local negative cases initially accepted inconsistent outcome evidence. On replay check the existing outcome against its owner, amount, request key, timestamp and unique terminal simulation event. Repeat the check inside the settlement transaction and reject mismatches before any writes. Local results were 10 outcome cases, 13 request and retry evidence cases and 35 payment architecture cases passed. The hosted regression corrupts then restores only a synthetic audit fixture and checks that the settlement is unchanged. Next verify hosted outcomes and inspect the chronological integrity of the original approval and queue. All seven gates OPEN.

### Refund request, decision and queue chronology

[Outcome replay](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2b50bf97d0a28cff85bd2067c34205b7d94e585b) · [Worker workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49613798782) · [Receipt backend passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49612754981)

Four synthetic cases previously accepted reversed or unrepresentable evidence timestamps when the order and audit agreed. Require request ≤ approval ≤ queue within the supported epoch range, allowing equal milliseconds. The new regression and 18 worker, 10 outcome replay and 35 payment tests passed locally. No provider contact. Next check the previous attempt and retry request timing and hosted results. All seven gates OPEN.

### Shop retry sequence validation

[Approval timing](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/73c9bcb082a0599431675888b05abd1e31ade3db) · [Approval workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49614063429)

Three additional negative fixtures initially accepted an earlier retry, an out-of-range retry or a failed event predating its queue entry. Verify the recorded failure against the queue and simulated outcome, require valid retry request and execution times, and check the new outcome against its attempt before recording a settlement. The local owner request harness passed 10 cases, the worker passed 21, the outcome replay passed 10, approval timing passed one and the payment suite passed 35. Basket and history tests also passed. Next verify these hosted workflows, then review the analogous appointment refund evidence path. Seven gates OPEN.

### Overlapping payment refund attempts

[Retry chronology](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c2954c968d026ac8b9743938aa83ffacff5ab7de) · [Retry workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49614412074) · [Partial return backend passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49613137290)

Shop and appointment reconciliation fixtures accepted a second request before the first attempt resolved. Match the simulator's one-pending-refund rule for each payment component. Requests may start at the same millisecond as a prior resolution, and independent balance and tip activity can still overlap. The two failing cases now pass. Local checks passed across three financial tests, 42 approval and retry tests and 35 payment architecture tests, plus the synthetic Shop fixtures. Next verify hosted worker and reporting runs and review independent integration priorities. All seven gates OPEN.

### Newly onboarded owner calendar after lost responses

[Previous reporting change](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a18866872bc7f53371285de80c132fc859eacc60) · [Reporting workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49614735395) · [Refund replay passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49613798782) · [Approval timing passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49614063429)

The JVM harness now discards booking, rescheduling and cancellation response bodies, recovers through the onboarded owner calendar, checks offline clearing and rejects stale moves or rebooking. The emulator runner independently checks one synthetic cancelled visit, revision two, the original customer, updated time and exactly three day changes. Locally the runtime test compiled, 35 JVM tests passed and an in-memory transaction fixture reproduced the sequence. Hosted end-to-end execution pending. Next review mismatches between owner and employee calendar contracts. All seven gates OPEN.

### Calendar query dates and data minimisation

[Lost reply coverage](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c4b4560af99cdcf0df119453ab63cd1f983665b5) · [Android runtime](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49615519045) · [Retry backend passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49614412074)

The employee endpoint returned a successful empty calendar for 29 February 2031 even though Android rejected the date. Validate the UTC date before reading appointments. Both isolated calendar queries select only synthetic flag, date, times, status, revision and service and staff identifiers. Local tests rejected five impossible dates and accepted 29 February 2032. Legacy revisions, interrupted booking recovery and 1,000-customer directory checks passed. Hosted tests check leap days and the exact calendar response fields. Next check the hosted lifecycle and customer history boundary. All seven gates OPEN.

### Customer appointment history publication boundary

[Calendar dates](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/736c1058a94834dadf095a0898839cae1c9d2a9e) · [Calendar backend checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49615894901)

Read publication status, business scope, catalogue and customer-specific visits in a single read-only transaction. Retain the owner query and 100-row ceiling, and use the same limited appointment fields as the calendar. Seven local history cases passed, including unpublished business, invalid revisions and overflow. Calendar date, directory and interrupted booking fixtures passed. Hosted regression hides and restores only the synthetic test business and checks unchanged appointment data. Next verify hosted recovery and history results including performance. All seven gates OPEN.

### Firebase Support 10480510 — SignBlob evidence boundaries

[History snapshot](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7064f780af4be706b9b8e435ad17e6b612d848cb) · [History workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49616233526) · [Refund reporting passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49614735395)

A synthetic event one nanosecond before a fractional query start was accepted when Python truncated both times to microseconds. Compare offset-aware whole seconds plus all nine fractional digits. Keep the API's exclusive upper bound and Cloud Shell summary's inclusive upper bound. The current second-aligned monitoring window is unchanged. All 23 local offline review tests passed. No protected workflow dispatch, cloud query or configuration change. SignBlob dependencies and runtime isolation remain unverified. Next inspect the offline workflow and pending website-to-Android checks. All seven gates OPEN.

### Isolated Android reads during session changes

[Offline IAM precision](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d3f6853020f5112cf2857ef87c8f764622df92b0) · [IAM regressions passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49616783046) · [Calendar backend passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49615894901)

Three new regressions exposed a session callback exception, a request started under an old account and an older response replacing a newer refresh. The isolated reader now checks session and request identity after connectivity checks, clears on errors and rejects blank sessions. A separate two-thread test confirms an offline refresh invalidates an in-flight response through reconnection. All 39 JVM tests passed locally. Next check the submission side of the same account change boundary. All seven gates OPEN.

### Android booking submissions during account changes

[Read-side recovery](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a858b11e8b9ae32ffeae5cfc0a2023e26f75d556) · [Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49617501926) · [Customer history backend passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49616233526)

Three regressions failed before the change. In the isolated client, a connectivity check could switch account or mutate the booking payload, and a receipt with a conflicting slug could pass. Capture the submitted data once, recheck account and payload before transport and validate the session again after the reply. Restrict receipt fields to the current booking and change contracts, including the explicit legacy cancellation receipt. Local JVM tests passed 42/42. No automatic replay after transport loss. Next verify the hosted native runtime and review recovery of malformed response bodies. All seven gates OPEN.

### Single response requirement for isolated Android reads and receipts

[Account change safeguards](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c067db1b57011eabb4096bfdb9b0e2cbb096ee1e) · [Android workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49617838217) · [Read-side APK passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49617502001)

The previous parser treated two concatenated JSON objects as a valid booking receipt. Reject trailing payloads and control characters across isolated HTTP reads. On an incomplete or malformed booking response, require a calendar refresh and keep private response text out of the error. Local JVM tests passed 44/44 including malformed length, truncation, duplicate responses, missing fields, whitespace and single-send assertions. Next check hosted Android results and the pending integration roadmap. All seven gates OPEN.

### Firebase case 10480510 · Split signing audit entries

A synthetic SignBlob log fragment with caller and target but no status previously counted as success. Until fragments can be reassembled, any split entry leaves the review UNVERIFIED, including mixed pages and malformed split metadata. Offline IAM suite passed 23/23 after reproducing the failure. Runtime isolation and actual signing dependencies remain unverified. All seven gates OPEN.

[Android reply validation](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/47c381fa298be8c48eacee7f4cbb7960a2fcbf15) · [Android checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49618223066) · [Onboarded booking recovery passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49615519045). Next verify hosted IAM and Android checks and review website protection coverage in isolation.

### Website sign-in timing · isolated booking and business setup

A delayed emulator sign-in response let checkout show a quote after the token lifetime had elapsed. Measure the advertised lifetime from request start, reject replies already past that deadline and schedule setup logout for only the remaining time. Mocked Chromium checkout and setup tests passed at widths 320, 390, 768 and 1280, including fresh login after rejection. Responsive screenshots captured locally. Live reCAPTCHA, App Check and server enforcement remain unverified. All seven launch gates OPEN.

[Split audit handling](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/755ee6a74d2f9d7889795bd180abbbaad4d97c27) passed [writer checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49618770594) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49618770411). [Calendar Android checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49615894862) passed. Next verify website CI and review the appointment management session.

### My appointments · emulator registration and renewal

Missing expiry previously opened history for up to an hour. Validate tokens and require an explicit whole-second lifetime of 1–3600 seconds on anonymous sign-up, registration, login and renewal. Account calls omit credentials, bypass the cache and reject redirects. Invalid sessions cannot load history. Verified valid renewal uses the new token. Mocked Chromium session and appointment recovery suites passed at 320, 390, 768 and 1280 pixels with local screenshots.

[Booking and setup expiry](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/3e41296e3a8403ece9b918b069994a54467ea423) · [Responsive workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49619429720) · [Android customer history passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49616233353). Next check hosted browser regressions and the subscriber Shop session boundary. All seven launch gates OPEN. No cloud or provider activation.

### Subscriber Shop · checkout and history expiry

A mocked login without a lifetime reached checkout. Require an explicit lifetime of 1–3600 whole seconds from authentication request start. Check again after receipt hashing and before conflict recovery, retaining the original order key after an uncertain submission. End history at the earlier of token expiry and two minutes. Guard paging, downloads, printing, returns and rewards even if a sleeping tab delays cleanup. Editing a new lookup cancels the previous cleanup timer.

Local synthetic Chromium subscriber scenarios passed at 320, 390, 768 and 1280 px and the separate Shop budget suite passed at 375, 820 and 1440 px. Includes missing expiry, expired lookup, invalid history lifetime, sleeping-tab rewards and responsive screenshots. [Booking and setup responsive suite passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49619429720). [My appointments](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/40a2af40be23e34b2e500a72debe7c1f1966adb1) · [responsive checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49619811229). Next review hosted Shop and Android checks and the remaining offline recovery paths. All seven gates OPEN. No live orders or payments.

### Appointment history · expiry while requests are in flight

A delayed mocked history reply updated the page after the local deadline. Check the session generation and deadline before displaying history and before account actions, management and payment previews. Clear stale history and controls when the current session expires. Older responses cannot clear a newer session. Mocked Chromium sessions and recovery passed at 320, 390, 768 and 1280 px including expiration after refresh dispatch.

[Subscriber Shop session changes](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/94ca394ce00f0d00012e9d969c6912863dfcc4c9) · [responsive checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49620533387). [Android reads](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49617501926), [submissions](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49617838217) and [reply handling](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49618223066) passed. [Booking and setup backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49619429477) passed 87 emulator cases in the main suite including history recovery for 1,000 synthetic shoppers with peak concurrency 20. This does not establish production capacity. Next check hosted results and outstanding isolated reliability tests. Seven gates OPEN.

### Smart Import · same-day appointment boundaries

The local multi-batch review previously missed an appointment finishing at midnight, beyond the last valid same-day closing time. Flag the original source record before approval. No automatic rescheduling or change to server validation. Local appointment and encoding tests passed 21/21. Focused Chromium tests at 320, 390, 768 and 1280 px verified the message for record 151, hidden approval and the existing staff overlap correction. Screenshots captured locally.

[Subscriber Shop responsive](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49620533387) and [browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49620533543) passed. [Appointment expiry fix](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6d318cd3d7a18489b8eedbd56d20a05c67889d3f) · [hosted checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49620916665). Next check hosted import results and multi-batch recovery. Seven launch gates OPEN.

### Smart Import · repeat customer recovery

The browser accepted an impossible count of new customers for a batch containing repeated visits. Apply the same distinct email limit as the server, trimming and normalising case. On an inconsistent receipt stop without counting the batch. The mocked retry used recovery only, then exported 151 visits and 150 customers across two batches. Four Chromium widths passed (320, 390, 768 and 1280 px) with local screenshots. Appointment and encoding suites passed 21/21.

[Midnight correction](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/eff9f29a312f32f7e924e76a15a6b3f0f35d97b5) · [browser checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49621424569). [Shop emulator passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49620533483) including 1,000 synthetic shoppers across 20 businesses. Next verify hosted recovery and isolated Stripe simulation behaviour. All seven gates OPEN.

### Premium Billing · invoice payment timeline consistency

A signed simulation event could credit a voided invoice. Validate supplied finalisation, payment and retry timestamps before marking the delivery seen. An inconsistent event leaves both ledgers unchanged. A corrected delivery with the same ID succeeds once, including a failed renewal subsequently recovered for £24.99. Local payment suite passed 36/36 including restart, refund, concurrency and commission protections. Offline simulation only. Actual Stripe sandbox delivery remains unverified.

[Smart Import recovery](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6db61c6c92bd38dbfd79c356bf401762f5a10cc3) · [responsive workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49622021277). [Late appointment history backend passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49620915791). Next check hosted results and direct charge recovery. All seven launch gates OPEN.

### Connect simulation · expanded direct charge evidence

A simulated signed payment could carry a conflicting fee inside latest_charge. Before queueing or posting, check expanded charge identity, amount, currency, test mode, routing, capture and outcome against the payment intent. Reject commission and transfer evidence without consuming the event ID. An unexpanded charge ID alone supplies no additional routing evidence. Tests cover early and bound events, duplicate replay, a failed attempt and recovery with a new charge reference. Local payment suite passed 38/38.

[Premium timeline correction](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e7764131f92eaee78bd17edb0b2c67c5a8b16021) passed [payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49622375513). Next verify hosted payment results and outstanding emulator checks. These fixtures do not contact Stripe. Provider sandbox evidence remains outstanding and all seven gates OPEN.

### Isolated Shop capacity · slowest request breakdown

Measure the same slowest 5% of each 200, 500 and 1,000-client history wave. Rank by end-to-end elapsed time, then average the five non-overlapping phases. The handler includes Shop processing. No extra requests or per-user identifiers. Five local synthetic timing tests passed including a 1,000-client fixture where the slowest handler and slowest overall requests differ. Next compare hosted emulator samples before drawing conclusions about delays. No production capacity claim.

[Direct charge checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49622644029) and [Smart Import browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49622021129) passed. All seven launch gates OPEN.

### Subscriber Shop · paginated history capacity

The storefront sends cursor=null for the first page. Preserve both earlier route comparisons and run a separate 1,000-client wave using that request on isolated Hosting. Verify one exact synthetic receipt per shopper, line quantity and price, absence of private fields and no continuation for these single-order accounts. Local in-memory handler checks passed for 1,000 shoppers across 20 businesses and six focused Node tests passed. Local timing excludes Firebase transport. [Prior phase timing run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49623312000) and new hosted results require review. [Smart Import backend passed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49622020958). All seven gates OPEN.

### Booking recovery · consistent revision validation

A replay returned success for an appointment with a malformed revision even though customer history rejected it. Use the existing appointment revision validator before acknowledging a confirmed or cancelled replay. Preserve legacy rows with no field and allow read-only recovery at the highest safe integer. Local synthetic checks passed 28 replay cases and 7 lease tests. Hosted transaction checks pending.

[Slowest request analysis](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49623312000) and [subscriber page backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49623869496) passed. Next verify Android and hosted replay checks. All seven gates OPEN.

### Premium Billing · consistent invoice recovery across isolated ledgers

The Firestore fixture accepted a zero-attempt invoice that the local simulator rejected. Both now use the same automatic collection, routing and payment timeline checks. The emulator still requires an exact subscription, customer and paid amount. Synthetic cycle-four recovery rejected 24 inconsistent deliveries without changing the outstanding review, then accepted the corrected retry and paid events. Local payment suite passed 38/38. Verify the hosted emulator before advancing. No provider or entitlement changes.

[Booking replay backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49625245071) passed with 92 main-suite cases, including the 1,000-client paginated wave. [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49625245016) and [staging checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49625245308) passed. All seven gates OPEN.

### Premium checkout recovery after renewal

A delayed request could accept the new renewal invoice and return its key. Use the original binding audit and trial start to recover the original checkout key. Reject invoice substitution without modifying the ledger. Four simulated renewal cycles and 38 payment tests passed locally. No Stripe requests. [Previous recovery](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ec32877599d646066edbf7bed2d22ecb079a7c14) passed [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49666684691), [payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49666684745), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49666684696) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49666684727). All seven launch gates OPEN.

### Manual payment recovery at the receipt limit

A 501st source made the ledger exceed its existing read limit. Reject new sources at 500, preserve void and replacement for existing sources, and reject inconsistent identifiers, invalid active flags and unusable revisions before writing audit entries. Synthetic capacity test verified one cash receipt, one void and one bank correction with a final total of £25. Owner expense checks and 38 payment tests passed locally. This does not extend storage capacity. [Prior checkout recovery](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/caaf5dab39e580f93bd3a0e08f89a478473d163d) passed [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49669254365), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49669254432) and [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49669254499). Next verify hosted checks and review Connect reconciliation. All seven launch gates OPEN.

### Connect reconciliation exceptions

Authorised readers can identify an intent mismatch, outstanding binding, pending refund or missing/stale statement per charge in the isolated simulation. Recompute after recovery and retain conflicting evidence. Both new regressions failed before the fix. All 40 payment tests and local Billing cycle and replay checks passed. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ea7985f29b3e1a31a549ef9a74edfafa15ae3d0c) passed [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49672019521), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49672019019), [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49672019559). Next review manual payment revision safety. No provider access. All seven launch gates OPEN.

### Safe deposit and attendance revisions

In the isolated manual transaction, reject edits at the last exact integer and prevent damaged attendance rows restarting at revision one. A synthetic transaction reproduced an incorrect 200 before the fix. The regression now checks no writes on conflict plus first and last valid revisions with matching audit IDs. Receipt capacity and 40 payment tests passed locally. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/f0e9d6027d0fc2a207bafbd8b157965f29177bcc) passed [payment](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49674380373). Next review reporting accuracy and Smart Import recovery. No real data used. All seven launch gates OPEN.

### Expense VAT evidence in comparisons

Missing, fractional, non-numeric, negative and excessive input credits leave VAT-based figures unknown. Preserve recorded expenses, pre-VAT changes, valid zero credits and the no-VAT calculation. A synthetic regression reproduced NaN before the fix. 17 isolated reporting tests and both manual revision checks passed. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9f97d5ffa6a3746cf5e20b4994dfb605a1cb04ea) passed [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49674671956), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49674672071), [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49674672192). Next review Smart Import retry and capacity behaviour. All seven launch gates OPEN.

### Smart Import recovery across repeated contacts

Use first occurrences in the original mapped input to bound new contacts without rereading a changed diary. A skipped first contact followed by a visit cannot be counted as a new customer. Reproduced the inflated count before the fix, then passed 5 isolated import tests, 16,384 synthetic ordering and initial-state combinations and 17 reporting tests. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b3ec53b739524a6f9413bdf7d37986b7774a96f0) passed [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49677053357), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49677053366), [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49677053320). Next review subscriber Shop order and return recovery. All seven launch gates OPEN.

### Subscriber Shop inventory recovery

Guard revision increments on checkout, restocking and catalogue or fulfilment changes. Keep existing orders recoverable even at the final safe stock movement. A synthetic transaction reproduced an unsafe new reservation, then confirmed exact retry, lookup, missing basket and unchanged stock after rejection. Also passed 5 import and 17 reporting tests locally. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/abd24031d73d35c3cd70ca891b46ffb73b88339b) passed [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49679426712), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49679426653), [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49679426572). Next examine website and Android booking recovery and isolated load coverage. All seven launch gates OPEN.

### Shared booking cancellation acknowledgements

A synthetic retry with a future revision previously received 200. Return a conflict on both management paths. Preserve older and current acknowledgements and the legacy zero response without changing an appointment or day lock. 12 cancellation and 28 replay checks and the Shop recovery fixture passed locally. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/667e2c50e53e2b940f462cb545ab5b285c58d7dd) passed [backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49682118477), [Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49682118545), [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49682118506). Next evaluate paced 1,000-user Shop history recovery in the isolated emulator. All seven launch gates OPEN.

### Cancellation conflict response correction

[Backend run 49684864683](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49684864683) caught an incorrect HTTP 409 body in [the transaction change](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/bb77e2c889d12db3ad269600c2465d075bdfc8a3). Restore the generic Unavailable response. Existing assertion retained. The isolated HTTP harness confirmed legacy and positive revision responses, permission denial and future conflicts. All 40 local transaction checks passed. Verify hosted results before load work. All seven launch gates OPEN.

### Compare burst and paced subscriber history reads

Exercise the same 1,000 synthetic sessions across 20 storefronts using ten sequential groups of 100 after the first-page burst. Retain timing headers and receipt validation. Report elapsed time, request percentiles and slowest 5% without identities. The local fixture verified both patterns and stopped at 300 requests on a damaged third wave. Compare emulator measurements only. Next inspect the observed latency and post-load recovery. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/982b5502155cbd7a2891fe20ac1d0f77e5bf3867) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49685493452), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49685493703), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49685493538). Seven launch gates OPEN.

### Verify interrupted subscriber history after load

The previous isolated Hosting run recorded first-page p95 of 3784.36 ms in a burst and 440.48 ms in ten waves, with total elapsed times of 3968 and 4264 ms. This single ordered comparison cannot establish production capacity. After the load run, use the existing separate paged fixture to discard a second reply, reject foreign customer and shop cursors and resume from page one. The local fixture verified 52 distinct receipts across three pages in exact order with private costs and actors excluded. Next review evidence across repeated runs and any recovery gaps. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e8a7b5347df997fdd32d3e2b45ed779167bca6ff) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49687961164), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49687961168), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49687961219). Seven launch gates OPEN.

### Counterbalance the subscriber first-page load comparison

Two prior emulator runs reported burst and paced first-page p95 pairs of 3784.36/440.48 and 4272.17/484.18 ms respectively. The latter also recovered 52 ordered receipts across three pages in six requests. Repeat paced then burst after the original pair, checking independent request counts, timing and receipt evidence. Local first-page surge, malformed page stop and three-page replay checks passed. Next compare the repeated samples and investigate time spent before handler entry. These tests do not certify production capacity or grant launch approval. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2d64b5dfadfadd6f29126e4891baeb4657252e78) passed [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49690198973), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49690198982), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49690198972). Seven launch gates OPEN.

### Compare subscriber first pages on direct Functions and Hosting

Bracket the existing first-page Hosting comparison with two direct Functions bursts. Use the same 1,000 synthetic shoppers, 20 shops, headers, receipt checks and timing fields. The local harness checked 6,000 simulated reads for route order and session parity, malformed-page interruption and separate recovery of 52 receipts. Previous Hosting burst p95 was 5097.84 and 4874.94 ms. Next compare dispatch and handler timings, then review remaining Premium recovery cases. These measurements cannot certify production capacity. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4d406653f0d881f4dee932170248ee1d3fb02bd8) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49692333249), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49692333229), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49692333238). Seven launch gates OPEN.

### Protect Premium invoice and event audit ordering

Reject malformed cycle and revision counters before creating a renewal or consuming a signed synthetic event. Preserve first-cycle compatibility and duplicate delivery handling. A damaged renewal was accepted before the fix. Local fourth-cycle recovery, original checkout replays and 40 payment contracts passed. Matched first-page bursts across 1,000 shoppers returned direct Functions p95 3430.81/3938.04 ms and Hosting 3482.69/4406.80 ms. The slowest 50 averaged under 39 ms inside each handler. Both paths spent most time before handler entry. This does not isolate one cause or certify real capacity. Next verify management sequence recovery without changing subscription entitlements. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/62c2b86462572106a850f7570ffcc74a030198a3) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49744088823), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49744088868), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49744088878). Seven launch gates OPEN.

### Guard Premium management changes against invalid audit counters

Persisted sequence zero, absent values and malformed counters cannot produce a usable write version. Keep the last safe revision readable, while rejecting any mutation that would overflow. Synthetic tests reproduced the old acceptance, verified unchanged plan and settings at exhaustion and checked ordinary cancellation after fixture restoration. Four renewal replays and 40 local payment tests passed. Next inspect provider choice persistence and payment correction retries. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/bef8ec49dc4018d4cf0ab2f9244d384be93e66a8) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49746392150), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49746392158), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49746392141). Seven launch gates OPEN.

### Validate stored payment preferences before setup recovery

Apply the same approved choices to requests and saved onboarding state. A synthetic saved connected value previously returned 200. Reject invalid preferences on read, retry and completion before provisioning. Preserve legacy omitted preferences and later retries. The local HTTP fixture passed 12 invalid cases and 11 valid round trips plus cancellation replay checks. Next review manual payment corrections after interruption. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/eee68ccc546044c1b0cb6c4356156f678bde8d5e) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49748599080), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49748598924), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49748599251). Seven launch gates OPEN.

### Reject ambiguous manual receipts before reporting or correction

Validate source identity, version and active state before exposing choices. Active receipts require a valid kind, method, amount and date. Return unavailable on ambiguous reads and conflict before corrections, leaving unrelated operations alone. A synthetic string amount was accepted before the fix. Nine damaged ledger cases, restored totals and 19 local finance and revision tests passed. Next review Connect refund and settlement evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7704bc3341311e332da6ab8dc77a7a9d33f9be78) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49750978805), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49750978763), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49750978713). Seven launch gates OPEN.

### Match Connect refund references to the successful charge

Retain the successful charge ID from signed fixture evidence, including early notifications and expanded payment charges. A refund referencing a declined charge was accepted before the fix. A supplied refund charge ID must match the paid attempt. Reject inconsistent evidence without consuming the event or the reservation. Omitted references remain compatible with older fixtures. All 41 local payment tests passed. Next verify settlement references and conflicting early charge evidence. No Stripe calls. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c0ff568568f7eaeb6fcc62375d89062294991ac4) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49753079552), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49753079393), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49753079519). Seven launch gates OPEN.

### Hold contradictory early Connect charges for review

Two regression cases failed before the fix. Preserve a charge reference added by a subsequent matching early notification, hold conflicting IDs for review and check any supplied statement charge before consuming the event. Reopening the fixture cannot release the disputed refund. All 43 local payment tests and synthetic Billing replay checks passed. Next review financial summaries against incomplete evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/92f967d2e4091196bb28a352743298a1d642688c) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49755227171). Seven launch gates OPEN.

### Validate legacy Shop refund evidence before settlement reporting

Reject invalid dates, reversed chronology, non-positive or non-integer amounts and refund details exceeding cumulative amounts. Preserve legacy partial history without inferring that an individual return was reconciled. An existing full-refund margin regression caught the overly strict initial equality check. Restocking remains independent. Passed 20 local financial and manual tests plus 43 payment tests. Next review Smart Import staged recovery. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/733635a147170b35eb75211304bd8830663b5766) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49755495871). Seven launch gates OPEN.

### Verify reviewed catalogue snapshots on Smart Import recovery

The old check accepted substituted service or staff snapshots with matching counts. Where a catalogue preview fingerprint exists, verify it before returning a recovered approval, replay or undo eligibility. Keep older receipts without this field readable. The new synthetic test failed before the fix, then all 11 local import recovery tests passed. Next examine diary receipt identities against the original mapped input. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/426f1de948b40a09634cdd2329a1c60f6dce595c) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49755874578), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49755874595), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49755874596). Seven launch gates OPEN.

### Match recovered Smart Import contacts to the submitted batch

Use one projection for contact creation and receipt validation. Compare ordered contact snapshots to mapped rows and the original session on both approval replay and recovery, retaining support for existing customers and older receipts without manifests. The new case failed before the fix. Passed 12 local recovery tests and synthetic diary and catalogue approval, capacity and undo checks. Next examine subscriber Shop receipt and return consistency. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b58a30725aab36fe6be3f374514ef7c4f1967636) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49758161910), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49758161505), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49758161715). Seven launch gates OPEN.

### Apply Shop history receipt validation to checkout retries

Checkout and lookup could return success for orders that history rejected. Apply the existing receipt checks before acknowledging either retry. Extend emulator checks to the same damaged snapshots on all four paths. Synthetic replay reproduced the old 200, then passed rejection and recovery at the final inventory revision, three-page recovery and 6,000 simulated route reads. Next check customer return lifecycle consistency. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8e3e6546b685c0f16f148f37592bcbe657de4032) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49760762656), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49760762788), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49760762681). Seven launch gates OPEN.

### Check Shop return chronology before acknowledging receipts

A saved refund could be acknowledged with contradictory status or timing. Validate request, decision, restocking, queue, outcome and retry order while preserving equal timestamps and an in-flight second attempt. Local replay failed before the fix. Twelve invalid and three valid timeline cases, recovery of 52 receipts, 6,000 simulated reads and 20 reporting tests passed. Next review remaining higher-priority Billing and recovery coverage. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/26a08a7b44a367b6b9775ac069f5102bad1b77bc) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49763451326), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49763451260), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49763451305). Seven launch gates OPEN.

### Resolve Premium subscription identity from invoice parent evidence

Support a subscription ID in parent.subscription_details as well as older invoice.subscription fixtures. The emulator requires an exact match to the bound subscription. Reject conflicting identities and quote parents before reserving a delivery. Both new regressions failed before the fix. All 44 local payment tests and the fifth-cycle failed, paid and duplicate sequences passed with synthetic signatures and unchanged entitlements. Real sandbox deliveries remain outstanding. Next review trial invoice recovery. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/913dcebdaf17ce4c6cd7f8e93e65c9eb395018bf) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49765918286), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49765918354), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49765918483). Seven launch gates OPEN.

### Keep free trial invoice receipts separate from subscription revenue

An isolated checkout can reserve a distinct trial invoice. Require a signed zero-collection fixture matching that binding, account and subscription. Record its event independently without settling the chargeable invoice or changing the plan, history or entitlement. Local tests caught an inconsistent binding before the change and verified duplicate receipts, invalid variants, paid renewals and 44 payment tests. Provider test-mode evidence remains outstanding. Next check Billing portal return and payment method recovery. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/189e498c393dbad0422a313ca808ea7a2cc16676) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49768764628), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49768764666), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49768764763), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49768764670). Seven launch gates OPEN.

### Model hosted Premium payment method updates after a failed invoice

The local Billing portal request now selects the payment method update flow with hosted confirmation. The regression failed before implementation. Verify owner scope, independent retries, unchanged trial and Connect balances and settlement only after signed invoice recovery. All 45 payment tests plus trial and renewal fixtures passed locally. No provider session was created. Next review outstanding sandbox configuration and invoice lifecycle coverage. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/1bc87d270aa1c62e9c2cbc72a0f17f8b7d164957) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49771828849), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49771828634), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49771828576), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49771829369). Seven launch gates OPEN.

### Keep Premium invoice recovery tied to the original subscription

The isolated Billing simulator retains the trusted snapshot or first validated subscription across retries and storage reopen. Missing or conflicting subscription evidence after binding leaves the invoice unpaid and permits a corrected delivery. Legacy invoices without any subscription evidence remain compatible. All 47 local payment tests and synthetic renewal and trial replays passed. Next review retry ordering. Provider testing remains outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/3a57777f7065d7856958aff487216d7a179512d3) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49774839327). Seven launch gates OPEN.

### Report failed Premium retry evidence in attempt order

The owner-only simulated Billing report shows each unresolved invoice once with its highest attempt count and provider-reported Unix retry time. A null time means unverified, including conflicts and unnumbered deliveries. Recovery clears the entry without losing history. No retries are scheduled. All 48 local contracts plus trial and renewal replays passed, including reopened storage, stale workers and out-of-order evidence. Next review reliability and recovery priorities. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/23d626bb774ae9e416a98909f2671c7d14efbb83) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49775417210). Seven launch gates OPEN.

### Pause simulated Connect requests during account disconnection

A signed internal access fixture for the matching business and account pauses new and retried payment and refund requests across workers. Incoming settlement evidence and Premium Billing continue independently. A newer signed revision restores requests with original idempotency keys. Revision zero retains legacy connected fixture behaviour. All 50 local payment tests and synthetic trial and renewal replays passed. Real provider disconnect signals and reauthorisation remain unverified. Next review settlement reconciliation while disconnected. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/32dd0e1d37c7b352f39387ed2395158dab81c112) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49775696915). Seven launch gates OPEN.

### Separate disconnected refund balances from pending Shop refunds

Connect reports now move the remaining refund balance to disconnectedRefundMinor while requests are blocked. A late partial refund invalidates the earlier statement, a replacement restores the net total and reconnection releases only the remaining balance. All 51 isolated payment tests and local trial and renewal replays passed. Next review reporting for failed refunds and reconnection. Provider validation remains outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ce00fa12f71a7a57609e14eadf6d55fc2d831224) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49775995208). Seven launch gates OPEN.

### Retain failed and cancelled refund exceptions across reconnection

The simulated Connect review now surfaces the latest failed or cancelled refund per charge when no higher priority mismatch, pending operation or statement issue applies. A new attempt supersedes the alert while full history remains. Reconnection and duplicate requests leave it intact. All 52 local contracts and synthetic trial and renewal replays passed. Next check reporting coverage for appointment refunds. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e9512943b04e19a5f17d80d478fcfa82daae897f) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49776365438). Seven launch gates OPEN.

### Identify appointment parts requiring refund review

The isolated appointment report identifies pending, failed and cancelled refunds by deposit, balance or tip using the most recent attempt per part. Success clears that part without dropping separate service refund review or altering receipts. All 52 payment tests, 20 local financial reporting tests and renewal and trial replays passed. Next review financial reporting for incomplete settlement evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0b590326b258d8e1735eaf162d4a2f22ebe68510) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49776630619). Seven launch gates OPEN.

### Withhold combined Connect settlement until all payment evidence reconciles

The simulated Connect report counts paid charges and unresolved references independently across Shop and appointments. Missing visits, unresolved bindings, disputed identities, pending refunds and missing or stale statements withhold combined fees and net settlement. Independent group totals remain available. A replacement statement after a refund restores exact totals. All 54 payment tests, 20 local financial tests and synthetic renewal and trial replays passed. Next check duplicate provider references across charge types. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/495017ad31584f55623db7a8f4afd1bfc093f707) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49776857542). Seven launch gates OPEN.

### Prevent a single Connect charge from funding two payment references

The isolated simulator checks a successful charge against other queued and bound payments before accepting a delivery. Earlier overlapping inbox entries are checked again during binding. A rejected delivery leaves its event ID available for correction. All 55 local payment contracts plus synthetic trial and renewal replays passed. Next review duplicate charges in previously settled legacy fixtures. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/40adcc39bdf217ebfef2982dc12c8a10d2a8befa) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49777208147). Seven launch gates OPEN.

### Hold legacy duplicate payment totals and refunds for review

Previously settled duplicate charge identities now prevent a misleading Connect aggregate. Individual reconciliation flags the conflict and both affected refund paths are blocked. Billing remains independently readable. No stored ledger is rewritten. All 56 local payment contracts plus synthetic trial and renewal replays passed. Next review the effect of unresolved charge identities on individual appointment and Shop reports. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/72ce66a7d6db71e911badd8f5040a0134b220234) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49777474939). Seven launch gates OPEN.

### Withhold individual settlement totals during payment matching

An early delivery or mismatched intent now keeps the affected appointment part unreconciled even before a paid amount is known. A fulfilled Shop order with an unmatched delivery reports awaiting binding. Confirmed failures without funds return to zero settlement. All 57 local payment contracts, 20 financial reporting tests and trial and renewal replays passed. Next review Shop and appointment subtotals during payment matching. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/650f10706d022eb889857af83ec9611fc33fdd55) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49777725618). Seven launch gates OPEN.

### Keep Shop and appointment subtotals consistent with unresolved payments

Unmatched or disputed evidence and legacy payments without a visit now withhold the affected Connect subtotal. The independent category remains readable. Paid counts and missing statements stay separate from unbound deliveries. All 58 payment contracts, 20 local financial tests and isolated trial and renewal replays passed. Next review Smart Import recovery and tenant isolation against the commercial roadmap. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4444a9e1162b75fad5bcc1fe51a3510a27e1f28a) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49778072890). Seven launch gates OPEN.

### Verify ordered Smart Import diary snapshots across recovery and undo

New synthetic diary previews bind the exact contact and visit snapshots to the session, owner, source digest and summary. Approval, recovery, history and undo eligibility check the same fingerprint. In-flight legacy previews use their original plan check and upgrade at approval. Existing legacy receipts retain their earlier evidence limits. All 26 local regression tests and synthetic diary and catalogue recovery and capacity scripts passed. Next verify the emulator and Android runs, then review staged diary recovery. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/704dd3c353a35a2169e2a067d756c21e4ca3aaa4) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49778293971). Seven launch gates OPEN.

### Check Smart Import preview consistency before recovery or approval

New diary and catalogue previews retain a checksum over the session, owner, batch digest, planned changes, displayed summary and expiry. Recovery rejects inconsistent metadata before returning a token. Existing previews and receipts retain earlier validation. Added emulator coverage for identical staged rows, a foreign owner and a changed contact count. All 27 local regression tests and synthetic diary and catalogue recovery and capacity checks passed. Next verify the full emulator and Android workflows and review import rollback dependencies. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/aa825ae3b0deb87c4b2fc9438239552edf9fc38c) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49778815842), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49778815904), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49778816046). Seven launch gates OPEN.

### Require a unique catalogue match before Smart Import undo

The isolated catalogue rollback now requires exactly one current record for each reviewed staff or service ID before removing anything. A duplicate fixture reproduced an incorrect success before the fix. Both ambiguous cases now return conflict with unchanged state. Normal undo and recovery still pass. All 27 local regression tests plus recovery, capacity and duplicate scenarios passed. Next verify full workflows then review dependency checks for catalogue and contact imports. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d024b3ff2970a957779a14619f07e025ee306d7e) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49781554698), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49781554630), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49781554904). Seven launch gates OPEN.

### Require practice contacts before linking imported appointments

Staged and ordinary Smart Import previews, availability checks and approval now require the explicit synthetic marker on any matched stored contact. A marker change after preview stops approval. Contacts created in the same batch remain supported. The local regression reproduced a missing rejection, then passed for absent, false, null and string markers without changing records. All 27 regression tests and local recovery and capacity scenarios passed. Next verify the emulator and Android workflows and review read-side contact filtering. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/627b983d00cc40d03573fc08f2fd6da7b517a6c0) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49784169006), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49784169051), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49784169056). Seven launch gates OPEN.

### Validate stored Smart Import identities and fields before returning contacts

Practice contact reads now verify the business-scoped email ID and reuse import validation for name, fictional phone, preferred name and notes. A malformed marked record returns conflict instead of a partial list. Unmarked records remain hidden and internal fields are omitted. The same checks apply before linking existing contacts. Local negative tests reproduced the previous successful read and passed after correction, along with 27 regression tests and recovery and capacity scenarios. Next verify workflows then review repeated phone numbers across staged contacts. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0bcb5436d76978fe98f4aa89486b9664cbd7a461) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49787353596), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49787353464), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49787353616). Seven launch gates OPEN.

### Reject ambiguous stored phone matches across Smart Import batches

The isolated importer now preserves conflicts when multiple stored contacts share a normalised telephone number. Neither contact can be silently skipped as an exact match. Local tests reproduced the earlier ordering problem and passed with both read orders, a collision after preview, unchanged stored contacts, 27 regressions and recovery and capacity checks. Added emulator coverage for a separate business and restored unique matching. Next verify workflows and review catalogue dependency and template recovery coverage. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ad556db77f9996af564b3faae587ab942a64e823) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49790239388), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49790239477), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49790239535). Seven launch gates OPEN.

### Validate saved Smart Import templates before reuse and editing

Stored appointment templates now require unique IDs and names, bounded lists, known match types and distinct hashed sources with hashed targets. Malformed storage returns conflict before display, save or deletion. Missing catalogue items still resolve to blank choices. Valid saves preserve unrelated document fields. The local reproduction and all 27 regression tests plus contact, phone, recovery and capacity checks passed. Next verify workflows and review subscriber Shop order recovery. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/93dcfa272ef75cbf467459efc51446c338c8c24d) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49792935632), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49792935626), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49792935674). Seven launch gates OPEN.

### Match subscriber Shop receipt history to the original checkout basket

Checkout, customer history and return validation now compare any supplied basket signature with the recorded method, item order, IDs, quantities and prices. Duplicate product IDs are rejected. Legacy receipts can still omit the signature. Reproduced a changed method passing history before correction. Local checks passed across two synthetic businesses plus 27 regression and 20 financial tests. Next verify full emulator, readiness and Android workflows then review owner fulfilment and stock recovery. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ed0a335b4856c0efee2531bfc71d82edd99c741d) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49795624725), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49795625051), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49795624631). Seven launch gates OPEN.

### Check subscriber Shop reservations before fulfilment and restocking

Inventory, owner fulfilment, product edits and return restocking now use one reservation check. It rejects invalid pending receipts, future progress, missing product references and quantities beyond available capacity before stock changes. The local reproduction failed before correction. Five damaged cases then left stored state unchanged, normal cancellation restored stock once and 27 regression and 20 financial tests passed. Next verify all workflows then review returns and refund recovery. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/870a30811c09ed9bffe4b54a442ff15520c1b937) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49798458784), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49798458606), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49798458757). Seven launch gates OPEN.

### Verify restock evidence before confirming a repeated Shop return

Restock retries now require the return timestamp and audit event to agree on owner, operation, time and amount. A missing half or mismatch stops the retry without changing stock. New stock and queue events cannot precede approval. Local tests reproduced false success and passed after correction, including damaged audit scenarios across two businesses, valid replay, stock reservations, 27 regressions and 20 financial checks. Next verify backend, Android and readiness, then review refund queue identity against checkout evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/f120a6c12f3532876d0852fdc0371699372e5f0e) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49800983542), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49800983707), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49800983598). Seven launch gates OPEN.

### Match refund and restock approvals to Shop checkout evidence

Receipt reads, refund queueing, retries and restocking share one basket consistency check. Changed methods, reordered or substituted products and changed quantities or prices cannot pass on matching totals alone when a signature is present. Legacy unsigned receipts retain earlier evidence limits. Local checks passed for 28 regression tests, 20 financial checks and 13 refund scenarios after fixing a missing idempotency key in the local-only test double. Next verify all workflows and review return attempt timing. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a12174196b962ee2d2eeb9c2b0b02be999861c2d) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49804211877), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49804211707), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49804211754). Seven launch gates OPEN.

### Bind Shop refund outcomes to the exact retry operation

The emulator now derives the expected refund key from the business, order source and numbered attempt using the same calculation as the isolated payment simulator. A matching amount and timestamp no longer allow another operation's failure to authorise a retry. Regression reproduced the incorrect advance, then verified zero writes and zero refund calls. All 56 payment contracts, 29 regression tests, 20 financial tests and 13 mock refund scenarios passed after removing spurious prior failures from the local-only first-attempt fixture. Next verify the four workflows then review retry request and approval chronology. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ee0f3f133353f792b67758e257e02fcb4646c260) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49807104698), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49807104752), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49807104746). Seven launch gates OPEN.

### Preserve the refund request timeline across Shop retries

The emulator records the request time when advancing a requested retry. Recovery checks the owner, amount and timing against the preceding failure and advancement. Orphaned current requests and missing recorded requests stop processing. Direct fixture retries remain supported. Five local scenarios reproduced incorrect acceptance. All 20 refund scenarios, 29 regressions and 20 financial tests passed after correction. Next verify the three workflows then review subscriber Shop inventory and capacity checks. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8d9fdc8adb79c1ac6d88b6d8ddfabc9ca062bb22) passed [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49810541026), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49810535587), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49810535575), [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49810535562). Seven launch gates OPEN.

### Reject ambiguous Shop catalogues and exercise 1000 checkout replays

The isolated Shop handler rejects duplicate product IDs or more than 200 products before public display, inventory or checkout. Local regression reproduced an ambiguous storefront before the fix. Across 20 full catalogues, 1000 distinct synthetic buyers each reserved 20 lines of 99 units and repeated their checkout. Every replay left stock unchanged, the next sold-out basket was rejected per shop and all inventory totals reconciled. This sequential in-memory test does not establish concurrent capacity. The previous 29 local regressions, 20 financial tests and 20 refund scenarios passed. Next verify workflows and review concurrent reservation coverage. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/f59baba2214c7eb14e8e0d089500abe83bef58a9) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49813663893), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49813663843), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49813663992). Seven launch gates OPEN.

### Exercise simultaneous Shop checkout retries and conflicting baskets

The isolated HTTP emulator now races six identical requests and checks one stored order, one reservation and identical receipts. Two competing quantities using one fresh key must produce one success and one conflict despite enough stock for both. Check both retries, inventory revision, held units and ledger quantities. Local syntax, 1,000-customer sequential simulation, stock, refund and 20 financial checks passed. Verify concurrent behaviour in emulator CI before continuing to recovery checks. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/25ac86a9ecebc234de3818a29b798b3a706eb7b2) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49816849144), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49816849016), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49816849230). Seven launch gates OPEN.

### Reconcile simultaneous Shop cancellation and fulfilment decisions

Replay duplicate cancellation while a second order holds stock, then race conflicting decisions on that remaining order. Verify one change per order, terminal receipts, stale retries, final stock, no remaining reservations and matching sales. Local syntax, 1,000-customer replay, restock, refund and financial checks passed. Confirm emulator races in Actions, then review recovery across the website and Android. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/3de970ac610e48d64d59bab13d148cfa77e56155) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49820204582), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49820204504), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49820204451). Seven launch gates OPEN.

### Require calendar refresh after an in-flight Android booking edit

The isolated client now checks that the submitted request still matches the form before returning a successful receipt. An edit during transport requires a refresh because the earlier change may already have committed. The new regression failed before the fix. All 45 local JVM tests passed after it, including one-send checks for booking, cancellation and rescheduling. Verify Android CI, then review recovery on interrupted calendar reads. Physical device verification remains outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5b7ba7e63a9ba512141cb074bd1518dab65bc33d) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49823101308), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49823101261), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49823101491). Seven launch gates OPEN.

### Verify Android calendar recovery after interrupted cancellation reads

Exercise the isolated owner calendar from confirmed visit through truncated bytes, socket timeout and an incorrect content length to the final cancelled revision. Verify the view clears before each read, no partial response renders, UTF-8 text survives and each refresh sends exactly one request. All 46 local JVM tests passed. Verify hosted tests and APK build, then review Smart Import recovery. Physical device testing remains outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4ec04d454251b1831a8b2bdeaa531aabda7c8f47) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49826550456), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49826550374). Seven launch gates OPEN.

### Reject incomplete Smart Import catalogue receipts during recovery

A catalogue fingerprint without its reviewed snapshots previously returned approved on recovery. Reject that case on recovery, approval retry and history. Earlier receipts with neither field remain readable without undo. Regression reproduced HTTP 200 before the fix, then 27 local tests and diary and catalogue recovery scripts passed. Verify emulator and Android workflows before checking further import recovery paths. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2a66b22fcfe38f100f67a068964a94b5b76a5d41) passed [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49830345836). Seven launch gates OPEN.

### Block Smart Import when calendar intervals are reversed or empty

Same-day blocks for the affected staff member or customer must have a valid start before the end. The isolated importer previously treated some broken intervals as free. Cover review, advisory availability and approval retries, unchanged document counts and a valid adjacent slot. Reproduced locally, then 15 appointment, break and time off checks and 27 regressions passed with both recovery scripts. Verify CI before continuing with integration reliability. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6f9a8c34a39f43e48791eae3a1b6305fb3776b49) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49836037623), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49836037512), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49836037647). Seven launch gates OPEN.

### Compare public slots, checkout previews and Smart Import availability

Exercise six shared diary states through the isolated HTTP endpoints. An overlap, reversed interval and zero duration must block the slot. Adjacent visits on either side and cancellation must leave it available. Check that quoting never creates an appointment. Local syntax, 15 availability checks, 27 regressions and import recovery scripts passed. Confirm the HTTP comparisons in emulator CI before reviewing booking recovery. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/18a74d856048a5e74d3471aec13a9b43cceb0137) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49839971247), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49839971353), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49839971475). Seven launch gates OPEN.

### Validate saved checkout amounts before confirming a booking retry

An isolated booking retry could acknowledge incomplete or contradictory saved checkout terms. Validate the original version, total, deposit, choice and selected amount even when an older caller omits checkout. Preserve bookings without terms and cancelled outcomes. Reproduced HTTP 200 before the fix. Local checks passed for 36 checkout cases, 28 booking replays, refund regressions and 20 financial tests. Verify emulator and Android workflows before reviewing reconciliation of saved terms. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/423a6fe6225ab96133d3a003a2a32f2ad9778b68) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49843931545), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49843931502), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49843931688). Seven launch gates OPEN.

### Reject damaged checkout terms before appointment reconciliation

Booking retries and reconciliation now share the same test checkout validator. Reject malformed amounts, choices or versions before simulation. Only bookings without a checkout field may use separately provisioned terms. A new local regression failed before the change, then passed for eight malformed cases, both valid choices and legacy pricing. Local 36 checkout, 28 booking replay, refund and 20 financial checks passed. Verify CI before reviewing appointment payment evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a72adbd3c7b125b870fdc6f771b702635ba34011) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49847165114), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49847165100), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49847165151). Seven launch gates OPEN.

### Repair damaged appointment review evidence on simulated retries

A retry previously kept an invalid review timestamp and could throw on malformed transaction lists. Compare complete histories independent of map key order, repair invalid evidence from the isolated simulation and preserve valid unchanged timestamps. Regression failed before the fix. Six repair scenarios, unchanged replay, checkout validation, 36 checkout retries, 28 booking retries and 20 financial tests passed locally. Verify emulator CI before reviewing how financial reports classify invalid evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/96c0873b210f5c9397a9b81ee923086d799679c4) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49850544903), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49850544952), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49850544851). Seven launch gates OPEN.

### Check appointment report evidence against agreed checkout amounts

A review could balance internally while contradicting the booking price. Exclude inconsistent totals, captured deposits, partial balance evidence and damaged checkout terms from matched figures. Keep combined payments under review. Cover unpaid, deposit, settled and full payment cases without changing legacy bookings. Reproduced before patch. Local report and reconciliation regressions, 36 checkout, 28 booking and 20 financial checks passed. Verify CI before checking review timestamps. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/487ae81c2be4f305b57b5988fe390987affff4e2) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49854103474), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49854103567), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49854103428). Seven launch gates OPEN.

### Serialise competing Shop fulfilment and cancellation across emulator workers

Backend 49857473847 returned 200 and 503 in the conflicting owner decision test instead of 200 and 409. The log did not expose the underlying exception. A new local test reproduced concurrent transaction entry. Reuse the stock return lease before resolution while preserving owner checks, current revision validation and the original race assertions. Local serialisation, unknown outcome, appointment report, financial, refund and 1000 synthetic checkout tests passed. Verify both changes on the corrected head. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/f68808a714663408652a46bef4f1caff580b156e) workflow results including backend failure 49857473847 and successful Android and readiness checks are recorded in [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49857473960), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49857473847), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49857474040). Seven launch gates OPEN.

### Scope the Shop worker test to its isolated emulator fixture

The original HTTP race passed on 890545c. The new in-memory worker test failed at the emulator guard in 49860136109. Assert the demo project and loopback Firestore host, set the test flag for this fixture and restore its original value on cleanup. Local tests passed starting with the flag absent and present, along with checkout, review and financial regressions. Recheck all workflows before continuing. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/890545c1913642e9c981623330e90bd45d92fc47) workflow results including backend failure 49860136109 and successful Android and readiness checks are recorded in [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49860136109), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49860136204), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49860136107). Seven launch gates OPEN.

### Exclude payment checks outside the reconciliation window

Shop reviews before fulfilment and Shop or appointment checks after the report time no longer contribute to matched totals. Shop comparisons use the same cutoff across periods. Repair a premature statement timestamp on recheck and keep valid redeliveries unchanged. Reproduced a false paid status before the fix. Local boundary tests, checkout validation, 36 checkout and 28 booking replay checks and 20 financial tests passed. Confirm the repair and unchanged retry in emulator CI before reviewing refund evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2af421bbf204d9d1bf52f99abcf00d780364a944) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49862833184), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49862833148), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49862833237). Seven launch gates OPEN.

### Exclude appointment refunds recorded before the payment they reverse

A correctly balanced transaction list could include refunds dated before the original capture or a previous refund. Validate timestamps separately for deposits, balances and tips. Keep equal timestamps and interleaved independent histories valid. The new test failed before the change. Local chronology, timestamp, report, checkout, booking and financial regression suites passed. Verify CI before checking refund outcomes in customer summaries. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8ce50ec44a2e1c8491512222bfafd3ef0eb3aa3a) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49865904022), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49865904011), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49865904243). Seven launch gates OPEN.

### Prevent a refunded tip from reopening customer tipping

A net-zero tip with an inconsistent absent flag previously reopened selection. Check recorded tip activity and refund attempts before offering or saving a tip. Preserve receipt detail and verify a rejected choice leaves no preference. Locally reproduced the issue, then passed seven summary reads and seven save attempts including cancellation and normal payment, plus financial and recovery regressions. Verify hosted workflows before checking saved choice recovery. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2d1b5e3eee4e36b4e49aa1e370736bdd3ad67cd6) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49869227117), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49869227333), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49869227104). Seven launch gates OPEN.

### Validate saved tip choices and bind retries to the original review

Reject damaged saved amounts, timestamps or review versions. Preserve a prior valid selection for display after a review changes while refusing to confirm it against a different review. Reproduced an incorrect success before the fix. Local 16 saved choice recovery checks made no writes, seven summary reads and seven tip submissions passed, and checkout and financial regressions passed. Verify hosted no-write checks before inspecting attendance evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/de3a9909adab137edf6acb991e214e40f6d8c79d) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49872256752), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49872256517), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49872256503). Seven launch gates OPEN.

### Verify current attendance evidence before allowing customer tips

A bare attended label could allow a tip even with missing or superseded audit evidence. Validate the attendance revision, actor and timestamp and require the newest audit entry to match before offering or saving a tip. Keep the receipt readable. Local reproduction failed before the fix. Twelve summary reads and twelve submission checks plus 25 financial regressions passed. Verify emulator behaviour before checking other attendance consumers. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/13d92d406450d083a602f8f28928b4648b829d16) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49875259038), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49875259008), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49875260673). Seven launch gates OPEN.

### Verify attendance before applying returning customer deposit rules

Reuse the tip attendance check for deposit quotes and separate practice terms. When customer history affects the rate, an inconsistent earlier attendance claim stops pricing without applying a different rate. Preserve service overrides. The local reproduction accepted missing proof before the fix. Eight deposit checks, 24 tip checks, 25 financial regressions, 36 checkout and 28 booking replays passed. Verify CI for no new terms or appointments on conflicting evidence, then check loyalty eligibility. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/46a6d34a2caca69373c40055c2c9cae11c060fb0) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49878588838), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49878588982), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49878588867). Seven launch gates OPEN.

### Verify attended visits before showing or redeeming loyalty points

An attended label with missing audit evidence previously counted towards a reward. Check the latest evidence before calculating owner and enrolled customer balances or committing a redemption, enrolment or policy edit. A local fixture reproduced the issue before the change. Three blocked operations made no writes, 500 synthetic visits verified with 16 concurrent lookups at most, and one valid redemption succeeded. Eight deposit, 24 tipping and 25 financial checks passed locally. Verify hosted tests before reviewing redemption ledger integrity. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/3dc9a89cf2425251f4006ced20b97322b8820855) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49881849623), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49881848746), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49881849393). Seven launch gates OPEN.

### Check loyalty redemption history before calculating balances

Check member spending sequences independently of document order. Reject duplicate spending versions, invalid points, mismatched owners and impossible policy revisions. Require retries to match the original policy revision. Preserve earlier valid redemptions and negative balances after attendance corrections. The replay regression failed before the fix. Fourteen ledger checks, 500 synthetic visits, eight deposit checks, 24 tipping checks and 25 financial regressions passed locally. Verify the hosted owner and customer paths before checking enrolment recovery. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5477a640dbdb1d4660e3336affc3762d79e60cf4) passed [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49885520380), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49885520176), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49885520203). Seven launch gates OPEN.

### Recover interrupted loyalty joins and departures without duplicate writes

A repeated join previously returned a conflict after the first response was lost. Allow recovery only for the latest transition with matching stored and audit evidence. Reject superseded choices, malformed state and unsafe revision increments. Local join and leave retries, 14 ledger checks, a 500 visit simulation, 8 deposit, 24 tipping and 25 financial checks passed. Verify the original record timestamps and audit count in hosted tests before reviewing rewards policy history. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e644556a3bb8dda5e9ca5983dbb9025c8ce7cb4d) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49888794089), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49888793827), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49888793834). Seven launch gates OPEN.

### Match loyalty redemptions to the original rewards policy

A historical five-point redemption changed to four could pass once the current policy changed. Resolve the referenced policy revisions in batches and verify points, owner, time and current policy evidence before reporting or spending. Preserve the original five-point default. Reproduced before correction. Local enrolment recovery, 19 ledger checks, 500 visits, 8 deposit, 24 tip and 25 finance checks passed. Confirm missing and changed policy cases on both hosted paths. Next review owner reward setting recovery. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/615b35422073fa675640d83bddc5d2d9b8908b65) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49892291268), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49892291366), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49892291188). Seven launch gates OPEN.

### Reject superseded rewards settings during owner and customer recovery

A restored older policy matched its own audit record and could appear current. Compare the saved settings to the newest audit entry before reading balances or writing another policy. Preserve the revision conflict contract and verify recovery by refreshing without resubmitting. Local regression failed before correction. Ten policy cases, 19 ledger checks, enrolment retries, 500 visits and financial tests passed locally. Verify hosted paths before checking attendance and loyalty capacity. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/731e3dca2cd34c705371664dcc922cb7225aca15) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49896413125), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49896413106), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49896413304). Seven launch gates OPEN.

### Reuse transaction attendance reads while retaining every rewards audit check

A synthetic 500-visit history reproduced 500 duplicate mark reads before this change and zero afterwards. All 500 latest audits remain checked with up to 16 in flight. Two new regressions cover damaged evidence, the 501-row limit and isolation across shops, transactions and copied visits. Local settings, enrolment, ledger, deposit, tipping and 25 finance tests passed. Next review isolated multi-user workload coverage. Real capacity remains unverified. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/48e6aac8092dc972f401348589d522ec8f70654b) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49899773278), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49899773169), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49899773201). Seven launch gates OPEN.

### Exercise isolated rewards recovery for 1000 customers across 20 shops

Two concurrent waves in an in-memory transaction fixture verified 11,000 attendance audit lookups. Missing evidence blocked exactly 20 balances while 980 remained available. All 1000 matched after repair. Local volume, isolation, settings, enrolment, ledger, deposit, tip and financial regressions passed. This measures handler correctness only. Hosted throughput and network latency remain unverified. Next review website and Android booking recovery coverage. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/f52f5a8799d5096ecb83cc9cde38358df7af546f) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49902733697), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49902733642), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49902733647). Seven launch gates OPEN.

### Reject malformed Android booking confirmations without replay

A new Kotlin regression reproduced confirmation from an unquoted JSON key. Isolated Android now reads flat receipts with the existing strict Gson reader and rejects duplicate names. All 30 local tests passed, including 12 malformed booking and management responses, one submission each with calendar refresh required. Next check interrupted calendar reads for malformed response handling. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/61537346d548c1aef9005515069eaf17f2aee0eb) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49906112375), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49906112405), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49906112403). Seven launch gates OPEN.

### Clear malformed Android calendar refreshes until valid recovery

The regression reproduced an accepted cancellation row with an unquoted field name. The isolated reader now uses strict JSON for nested responses and flat confirmations, limits nesting, rejects duplicate keys and preserves integer revision checks. Six damaged responses each cleared old data and recovered on a valid refresh. 48 local booking and employee tests passed. Next review Smart Import recovery at preview expiry. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b0d473c3a1a522bbfce925bef802e38ef7aedf67) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49909748268), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49909748180). Seven launch gates OPEN.

### Recheck Smart Import expiry after transaction reads

A synthetic approval returned 200 when the final read reached the exact ten-minute expiry. Diary and catalogue approvals now check the deadline and entitlement immediately before writes and record that decision time. Recovery checks the clock after reading the session. Previously approved receipts remain recoverable without duplicate writes. Twelve local tests including an overlapping receipt case and nine additional import scripts passed. Next review Shop checkout expiry at the final transaction read. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/69be6bf16bfc26a5a0497235a672c1d67dd59c50) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49912749922), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49912749740). Seven launch gates OPEN.

### Scope Smart Import test emulator settings to the expiry fixture

Backend run 49916159718 failed while reading a missing preview after the isolated handler denied the test. Reproduced locally with FUNCTIONS_EMULATOR unset. Assert the demo project and loopback host, set and restore the flag within the test and check the preview status first. Both initial flag states and import regression scripts passed locally. Android and readiness passed on the previous revision. Recheck hosted backend before Shop work. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6052e650e479cdaa275c50a0e4bcaca086ac7c4c) workflow results [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49916159858), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49916159718), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49916160035). Seven launch gates OPEN.

### Recheck Shop subscription access after reading the checkout order

A checkout that reached expiry during the order read returned 200 before this fix. Checkout and lookup now deny expired access for new and existing orders. The order and stock reservation use one decision time. Simulated renewal recovered the original receipt without reserving twice. Local checks passed for expiry, final revision, 1000 checkouts and retries, stock, history and receipts. Two older local fixtures also failed on the unchanged baseline and passed after adding missing product names and creation times to synthetic orders. Next review access at the end of Shop history reads. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/21a3d38a9c346396a0f76c754b0a114794a4f58b) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49918566138), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49918566041), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49918565854). Seven launch gates OPEN.

### Stop Shop history reads when subscription access expires

A synthetic history request previously returned order details after expiry during a cursor read. Recheck the transaction subscription after each cursor, page and settlement fetch. Seven expiry cases now return 403 without further reads or partial results. Paged and legacy history recover with valid access. Local checkout, 1000-customer replay, inventory and receipt regressions passed. Next review sandbox subscription recovery and billing evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a078a0dc8b84b0c6dc0ecdf4420a3599d5907c4d) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49921942456), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49921942432), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49921942494). Seven launch gates OPEN.

### Check the stated Premium invoice reason before accepting renewal evidence

A signed synthetic manual invoice was accepted as a renewal. The simulator and emulator now require subscription_cycle when a nonzero invoice supplies a billing reason. Legacy fixtures without a reason remain supported and zero-value trial creation stays separate. Sixteen incompatible signed deliveries left the simulated report unchanged. Corrected retries and duplicate delivery counted £24.99 once. All 59 local payment tests and two fourth-cycle checks passed. No provider calls. Next review subscription recovery across out-of-order attempt evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/3333727b956a23e51b31dfe25f41e1edfbeb8446) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49924630811), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49924630803), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49924630843). Seven launch gates OPEN.

### Keep delayed Premium retries from lowering the invoice attempt count

A late failure for attempt one incorrectly displaced attempt two in the summary. Preserve revision order for the audit and report the highest known attempt for an unpaid invoice only when all its failures are numbered. An unnumbered failure leaves the count unknown until payment. Synthetic delayed and duplicate failures kept the review open, then payment closed it once. All 59 local contracts, fourth and fifth cycle recovery, management and cancellation checks passed. Next inspect subscription trial time boundaries. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/cafbf6f021d2e474e7171e996dded9fb855eb566) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49927591037), [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49927591158), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49927590868), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49927590926). Seven launch gates OPEN.

### Enforce recorded Premium start and 30-day trial boundaries

A synthetic future trial granted access before its start. The shared lifecycle now withholds commercial access for future or invalid starts and inconsistent trial lengths over 30 days. Earlier expiry and paid renewal periods remain supported. Scheduled cancellation keeps access until the exact cutoff. All 60 local payment tests passed along with renewal, Smart Import, Shop expiry and 1000 isolated checkout regressions. Next check retry behaviour for scheduled cancellation. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/46ac402d3654642f441a601caeb517366b8838bc) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49930200644), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49930200699), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49930200635). Seven launch gates OPEN.

### Avoid rewriting a scheduled Premium cancellation after a lost response

The authenticated continuity handler made two writes for one cancellation and a retry. Return the unchanged scheduled record on replay. Trial and active plan tests verify one write across handler restarts, rejection of a different owner and cancellation at the original cutoff with history retained. All 61 local payment tests and four Shop and import regressions passed. Next inspect stored trial activation retries. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/59e34239ca76886b033d2fbcc23d791e36cc9066) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49932821025). Seven launch gates OPEN.

### Return current Premium status when trial activation is retried

A synthetic activation retry crossed the cutoff during a transaction and returned trial. The handler now evaluates status after the transaction and preserves the original dates and cancellation flag. Tests verified expiry, scheduled cancellation, owner checks and exactly one creation across retries. All 62 local payment tests and four Shop and import regressions passed. Next inspect entitlement checks during protected operations. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a4f48d910fab6903133dd7b1b37bf9bc02baab44) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49936751300). Seven launch gates OPEN.

### Recheck Premium access before completing protected transaction work

A synthetic protected callback completed at expiry. The shared guard now checks the same subscription snapshot with a fresh clock after awaiting work, inside each transaction attempt. Trial and active plan tests discarded staged writes at expiry, rejected expired retries and foreign owners, and allowed one write just before expiry. This verifies callback timing only. All 63 local payment contracts and four Shop and import regressions passed. Next inspect trial storage timing during transaction retries. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a101c21401dd9c4910bd679499685060cbb77a82) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49936939308). Seven launch gates OPEN.

### Start the Premium trial on the successful creation attempt

A synthetic transaction retry shortened the trial by two seconds. Re-evaluate the trusted clock after both reads for each creation attempt, preserving existing dates if another activation wins. Numeric clock inputs remain supported. All 64 local payment tests and four Shop and import regressions passed. Next inspect signed billing fixture replay and time bounds. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/557148be8f8a0c71901c26fd2d946950c7d59c59) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49937228237). Seven launch gates OPEN.

### Validate signed event chronology without blocking delayed Premium retries

A signed fixture with an invalid creation time was accepted before the fix. When supplied, creation time must precede or match signing and invoice finalisation and payment must precede or match the event. Older events delivered with fresh signatures remain recoverable. Tests confirmed the five-minute signature boundary, rejection outside it, duplicate handling and a single £24.99 recovery. All 65 local payment tests and four Shop and Smart Import checks passed. Next inspect recovery when payment evidence is ambiguous. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0299d5bb872f8c5587c4af15ce04c8886fb1b997) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49937462244). Seven launch gates OPEN.

### Keep adjusted Premium invoices out of exact monthly collection totals

A £25 invoice with a 1p balance credit was accepted as a standard £24.99 renewal. For exact collection fixtures validate supplied totals and require zero balance and credit adjustments. Twenty-two incompatible synthetic deliveries left both failed and paid recovery paths unchanged. A corrected retry counted once. All 66 local payment contracts and four Shop and import tests passed. Adjusted invoices still require separate reconciliation. Next check visibility of unmatched settlement exceptions. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6eff08e1d8c8cb24bc92c8a7d049cba988e5e3eb) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49937752808). Seven launch gates OPEN.

### Align settlement and refund totals with queued charge conflicts

An isolated legacy Shop claim overlapped a settled appointment charge. The detail view withheld settlement while the aggregate still showed £14.60. Index queued charge claims once per report and withhold conflicting subtotals and refundable funds. A restart and binding test confirms only the original deposit recovers and the Shop mismatch remains visible. All 67 payment tests and four Shop and import checks passed locally. Next inspect expanded charge adjustment evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/eb012b2fef40084793cddd4f976e0a9fc3e6623e) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49937977061). Seven launch gates OPEN.

### Reject adjusted charge snapshots before offering simulated refunds

Expanded payment evidence indicating a refund or dispute could expose the full charge as refundable. Reject those initial snapshots before queueing or settlement, leaving separate refund evidence and event retries intact. Eighteen synthetic cases before and after binding left totals unchanged. Corrected delivery counted once. All 68 local payment tests and four Shop and import checks passed. Dispute handling still requires separate reconciliation. Next inspect customer booking payment recovery on Android. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e183f3e6b1e18ae39e75013103a60b559d1e5d90) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49938401706). Seven launch gates OPEN.

### Clear Android payment preferences on inconsistent setup replies

An isolated Android refresh displayed Square despite an unexpected live billing field. Validate the setup envelope, paired slug and details, duration and opening hours against the emulator contract. Ten damaged responses now clear the preference. A clean refresh restores the choice and a valid omitted preference still means later. All 49 local booking and employee tests passed. Next inspect overlapping Android refreshes. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c266bdb2fa65800a84c93e166c1d964865ccc14b) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49938595376). Seven launch gates OPEN.

### Stop superseded Android directory searches between pages

An older search fetched a second page after a newer search had already displayed its result. The isolated employee directory now shares request state across listing, search and exact lookup and rechecks session, connectivity and request identity between pages. Two regressions cover supersession, account changes, disconnection and clean restart. All 51 local Kotlin tests passed. Next inspect employee directory identifier handling across website and Android. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/02bc61be3cd6b9ac10e0c260681276c42f4ff717) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49939064652), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49939064649). Seven launch gates OPEN.

### Preserve customer directory identifiers across Android and website lookups

Isolated Android accepted an unpaired surrogate before URL encoding and the emulator allowed blank lookup IDs. Reject malformed text, blank IDs and control characters in directory lookups and pagination. Confirm intact round trips for symbols and supplementary Unicode. All 52 local Android tests and 16 isolated query checks passed. Next review directory responses when a customer has no display name. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/1eb378d7da18ba128664ede8bf7d88bac3a5164f) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49941954791), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49941954722). Seven launch gates OPEN.

### Keep directory fallback labels readable without changing customer IDs

A synthetic blank display name previously produced an unreadable directory entry. Use a Unicode-safe fallback label for damaged names without revealing an otherwise hidden email address. Preserve the full ID and existing valid name or missing-name fallback. Local identity regression and 16 lookup and cursor checks passed. Next review directory search limits across large result sets. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/78d84cee63ff8aa74f01b73dad8fdfbb97b5a88b) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49944764735), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49944764601), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49944764668), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49944764629). Seven launch gates OPEN.

### Stop Android directory searches at the first mismatched page

An unrelated result on page two previously triggered all 50 requests before rejection. Validate each label while reading its page. A local 5000-row fixture now stops at page two, publishes nothing after interruption on page 49 and publishes each ordered ID exactly once on clean restart. All 53 local Kotlin tests passed. Synthetic pagination evidence only. Next review website search behaviour when normalisation changes a query. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/072bd3c039546e91149806e63c2222a5c52d4c76) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49947368250), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49947368370), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49947368301). Seven launch gates OPEN.

### Apply customer search limits after Unicode normalization

A decomposed single letter and an expanding ligature sequence bypassed effective search bounds in the isolated backend and Android. Enforce the existing 2–80 range on normalized terms alongside the original checks. Preserve equivalent accented matches and test full-width spelling against a synthetic customer. All 54 local Kotlin tests and 21 backend query checks passed. Next review website-to-Android calendar consistency after a reschedule. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b1c50c2c693023a155f6402f32a88880532854f7) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49950022402), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49950022514). Seven launch gates OPEN.

### Verify Android reschedule recovery after a lost cross-day response

The isolated runtime now drops a successful reschedule reply, compares both calendar days and website history and checks stale cancellation, destination conflicts and source slot reuse. Local compilation and 54 Kotlin tests passed. Hosted native runtime verification required. Next review calendar read bounds across clients. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c0fa767ddff37db797e058e96ab8eb6d5d919a16) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49952475488), [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49952475576), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49952475453), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49952475419). Seven launch gates OPEN.

### Isolate the lost reschedule fixture and verify both slots in storage

The cross-day test moved native-reuse away from the date checked by the existing emulator assertion. Keep that check intact and move a dedicated appointment from 14:00 to 15:00 on the later day. Check stored IDs, revisions and absence of a rejected booking. Node syntax and 54 Kotlin tests passed locally. Next verify hosted runtime before calendar bounds review. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b00f0e3a0658543eaccbc893a8a7385b0795cbf4) failed the storage assertion in [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49955019008). Seven launch gates OPEN.

### Check calendar limits and recovery for owner and staff reads

The prior emulator log confirmed one moved appointment and one reused source slot. All 182 hosted backend tests passed. Both Android readers now have regression coverage for 500 rows, overflow, a duplicate final ID, clearing stale results and recovery. Local Kotlin suite passed 55 tests. Next inspect backend coverage of calendar overflow. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0e8bd126b84794faf4120a89d047b4a5b27c26bd) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49957113930), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49957114093), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49957113952). Seven launch gates OPEN.

### Verify calendar and customer history overflow recovery in the emulator

Added exact ID comparisons at 500 staff rows and 100 customer rows. One extra visit must yield generic 503 responses without partial results. Other days and customers remain readable. Removing only the synthetic overflow record restores both lists. Node syntax and an in-memory handler check passed. Next verify the hosted emulator before reviewing owner calendar limits. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/52766ae117226be770a016382c76a7ebe6b6f485) passed [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49960717888). Seven launch gates OPEN.

### Verify owner calendar isolation and recovery across the 500-row limit

The previous hosted emulator verified staff and customer overflow recovery with 182 passing backend tests. Owner coverage now checks date ordering, private field exclusion, exact IDs, generic failure at 501, subscriber isolation and recovery. Both local handler checks and Node syntax passed. Next investigate how new bookings interact with read limits. These checks do not establish 1,000-user capacity. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/531ca4937c5422100692cc5ea861b2691601d9ce) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49964206504), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49964206523), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49964206610). Seven launch gates OPEN.

### Prevent bookings and cross-day moves from overflowing a staff calendar

The previous hosted run verified owner isolation with 182 backend tests passing. For fixed preview businesses the transaction now rejects an additional row at 500 before advancing either day revision. Existing retries and same-day changes remain available. Local boundary checks, 12 cancellation and 28 replay cases passed. Next inspect the separate customer history and subscriber calendar limits. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e6642a1b6ab4bafdab4cb23f8a2c62d53513b685) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49966297198), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49966297217), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49966297162). Seven launch gates OPEN.

### Keep synthetic bookings within owner and customer read limits

The previous hosted run confirmed staff day capacity and all 182 backend tests passed. The isolated transaction now checks document IDs before creating a visit so the existing unpaged customer history (100) and onboarded calendar (500) remain readable. Cancelled rows count. Existing booking retries bypass these checks. Local transaction boundary checks and 40 cancellation/replay cases passed. These are preview constraints only. Review pagination and read costs before commercial use. Next verify Smart Import interactions at the owner calendar boundary. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/eb8a3dd9f4762870939b8a3ce938559b7d9cf0d6) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49968370864), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49968370960), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49968370831). Seven launch gates OPEN.

### Verify Smart Import recovery when a website booking fills the calendar

The previous hosted run passed 182 backend tests and verified customer and owner limits. The emulator now previews at 499 visits, books the last row on another date, retries import approval around recovery and checks the booking, contacts, import session and day revision. Local in-memory checks passed in both orders, including retry after capacity returns. Next verify the reverse order in the hosted emulator. These are ordered transactions, not a concurrent load test. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ee79bd0751ad804fe9b4cbb28048af7cf838a628) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49970524061), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49970524094), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49970524033). Seven launch gates OPEN.

### Check Smart Import undo and booking recovery at calendar capacity

Hosted booking-first recovery passed alongside 182 backend tests. The reverse test now approves the pending import when capacity returns, verifies a conflicting booking cannot advance its day revision and checks that repeated undo cannot remove the replacement website booking. Local in-memory sequencing, diary and catalogue recovery and Node syntax checks passed. Next exercise simultaneous last-row requests in the isolated emulator. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/fa95be33aa1ae9407762226214f4754a58a7b4a6) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49972794607), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49972794594), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49972794550). Seven launch gates OPEN.

### Race Smart Import and website booking for the final owner calendar row

The previous hosted approval and undo checks passed with 182 backend tests. Two concurrent transaction paths now compete on different dates for one remaining owner row. Check one winner, contact count, unchanged losing day, safe retries, cleanup and lease release. Local synthetic runs exercised both outcomes (201/409 and 409/200). Next review Smart Import and booking contention during recovery. This two-request race does not establish production capacity. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8395754b570e85de7eea8f7a9d19af66876b249e) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49975000824), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49975000907), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49975000911). Seven launch gates OPEN.

### Run the last-row race through authenticated emulator endpoints

Backend run 49976889492 failed at the race assertion with 201 and 403. The standalone test directly invoked a Functions-only import handler. Both requests now use loopback HTTP with the original synthetic header and separate user sessions. Preserve the environment guard, require one success and one 409 and verify the winning response. Local syntax, both transaction orderings and undo checks passed. Hosted verification pending. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2ba7bf048034ac8bd38fff8364356c32db4d837c) results [Shared staging readiness verification success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49976889433), [Hosting backend emulator verification failure](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49976889492), [Shared booking Android verification success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49976889474). Seven launch gates OPEN.

### Recheck subscription expiry after Smart Import recovery reads

The previous hosted race passed with 182 backend tests. Reproduced a successful recovery at the instant a synthetic trial expired. Diary and catalogue recovery now recheck access after reading the session, preserving stored receipts. Local regression failed before the fix and passed after, alongside three recovery tests, capacity, undo and both last-row outcomes. Next review history and undo after delayed reads. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c247de02dabd126ecf0b865b930a0f859306cdff) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49978872875), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49978872959), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49978872900). Seven launch gates OPEN.

### Guard Smart Import history and undo when access expires during reads

Previous hosted recovery run passed all 182 backend tests. Reproduced history returning 200 and undo completing when the trial expired during a read. Recheck history after fetching entries and check both undo paths before staging changes. The controlled clock regression covers expiry, unchanged data and valid undo one millisecond earlier. Local expiry, diary, catalogue, capacity and lock checks passed. Next inspect delayed preview and availability responses. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/bebd1c7c2b20d218456ea09e563e8d87e413b9a1) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49980842145), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49980842142), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49980842099). Seven launch gates OPEN.

### Protect Smart Import previews, contacts and saved matches after delayed reads

The previous hosted history and undo fix passed 182 backend tests. A delayed preview reproduced a 200 at expiry. Diary inspection, contacts and appointment templates now recheck subscription access after their reads. The local clock test covers availability, preview, contacts, choices and saving, loading and deleting a match. Both capacity race orderings, undo, template and import checks passed locally. Next inspect bounded import history navigation and outstanding pagination work. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/edf0131269c86bfed265338d48056938db095510) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49982831571), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49982831576), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49982832241). Seven launch gates OPEN.

### Page Smart Import approval history within the authenticated business

The prior expiry run passed 182 backend tests. Opt in with paged true on history, then pass the returned nextCursor as cursor until null. Legacy callers retain the original 50-row response. A transaction validates the anchor in the subscriber collection and uses the document snapshot for ties. Local checks passed for 101 equal timestamps, legacy shape, replay, foreign and missing anchors, and four recovery and expiry tests. Next review website history navigation. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0329ce4fbb2d4eecabcc7e875be100b12f4a08dc) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49984967049), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49984967265), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49984967270). Seven launch gates OPEN.

### Browse older Smart Import batches and export the displayed page

The backend paging run passed 182 tests and verified 101 tied approvals. The website now shows 50 approvals per page, clears undo selections between pages and labels the page-only CSV. Isolated Chromium tests passed at 320, 390, 768 and 1280 pixels. Screenshots saved as import-pages-{width}.png in the responsive test output. Next check history navigation recovery for stale cursors and delayed replies. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a5091b197b4d47891288ce93762cd480a65c0d87) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49987351431), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49987351458), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49987351311). Seven launch gates OPEN.

### Recover interrupted Smart Import history without repeating undo

The previous hosted paging suite passed 182 backend tests and six browser tests. Retry the same page after an interrupted read, restart from the latest page after a stale cursor and read history after an uncertain undo. Ignore late replies from a closed panel or previous session. Local Chromium checks passed at 320, 390, 768 and 1280 pixels with import-retry screenshots. Next validate history rows before enabling undo or CSV export. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a49001137e92eb98c87380a3d72f61ae9c4402d3) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49989639242), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49989639129), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49989639187). Seven launch gates OPEN.

### Validate Smart Import history before enabling undo or export

Recovery passed 182 backend tests and six browser tests. Screenshots https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49995320677/artifacts/17089300958 . Validate every row before rendering a page, including batch IDs, chronological order, counts and undo state. Nine invalid second-row cases cleared the whole list and export in local Chromium. Responsive tests passed at 320, 390, 768 and 1280 pixels. Next review Android import history support. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c94e60fac963de14fb0aad0a7b18f8964db051df) passed [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49995320677), [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49995320629), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49995320610). Seven launch gates OPEN.

### Verify Android Smart Import paging, recovery and subscriber boundaries

Previous website run passed 182 backend and six browser tests with screenshots https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49996573275/artifacts/17089896193 . Android runtime coverage reads 51 tied receipts, rejects another subscriber's cursor, retries a lost page and compares paged with legacy undo status. Node syntax and 55 Kotlin tests passed locally. Next verify native runtime storage timestamps and review Android history parsing. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/12c0f73df824605722b9923da37a09230bcd4521) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49996573320), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49996573275), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49996573371). Seven launch gates OPEN.

### Validate paged Smart Import receipts in the isolated Android client

Previous native runtime verified all 51 original timestamps and backend passed 182 tests. Use bounded Android transport and strict JSON parsing before accepting history pages. Reject duplicate or repeated anchors, out-of-order approvals, inconsistent undo state and invalid count combinations. All 56 local Kotlin tests passed. Next verify Android runtime and review stale page recovery. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7b3a4b450103c8c9c0119f3a072ee465168b0abc) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49997774408), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49997774330), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49997774351). Seven launch gates OPEN.

### Recover a stale Android import history cursor within the current session

Restart from the latest page once after a continuation conflict. A sign-out, different session, loss of connectivity, newer request or access denial prevents stale results. No write is retried. Local compilation and 57 Kotlin tests passed. Next verify emulator reads and review subscriber Shop history recovery. Firebase audit restoration remains owner-managed and unverified. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e6374c67312e1582ce5defda75f25333750e3416) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50000194046), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50000194031). Seven launch gates OPEN.

### Clear Shop receipts and rewards when order paging loses access

The previous Android run preserved all 51 fixture timestamps and passed 57 local Kotlin tests. On the subscriber Shop a 401, 403 or 404 now clears the active order and rewards view. Temporary 503 responses retain the page for retry. Synthetic Chromium tests passed at 320, 390, 768 and 1280 pixels, including reauthentication and shop-history-reset screenshots. Next check delayed Shop responses across sign-ins. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/196512638364c255721a3b5fc558c8b29f8205ed) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50004268021), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50004267893). Seven launch gates OPEN.

### Keep Shop access failures scoped to the active customer session

Previous Shop paging run passed 182 backend and six browser tests. Screenshots https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50006834781/artifacts/17093847118 . The current session now clears private receipts and rewards on 401 or 403 from rewards and returns. Ignore a late rejection from an older session. Tested reauthentication, delayed 403, active denial and synthetic refund rejection at four widths with shop-access-ended screenshots. Next review order page integrity and lost-reply recovery. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5092370a28da7616de9ec6e5121c790386763a17) passed [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50006834781), [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50006834798), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50006834885). Seven launch gates OPEN.

### Check subscriber Shop order totals and refund evidence before rendering

Previous run passed 182 backend and six browser tests. Screenshots https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50008371858/artifacts/17094727953 . Validate line limits, recalculated totals, order progress and refund amounts before displaying any receipts. Allow historical statements with aggregate refunds and no individual dates. Nine malformed receipts and four screen widths passed locally. Next test interrupted older-order requests and page boundaries. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/74275e4d2432c5681d5f0c12ae659c32473a49d0) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50008371910), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50008371858), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50008371780). Seven launch gates OPEN.

### Preserve subscriber Shop order boundaries through interrupted page reads

Previous receipt checks passed 182 backend and six browser tests. Screenshots https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50014284471/artifacts/17097227647 . Check creation time and descending document ID across page boundaries before advancing the cursor. At four widths, a lost response, newer row, reversed tie, duplicate and bad total kept 25 original orders. A valid retry added exactly two. Next check return case integrity on receipts. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/05c5f053b6b7318ab10bd72a506d8e93819c8a0d) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50014284502), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50014284471), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50014284676). Seven launch gates OPEN.

### Keep the Shop retry fixture in descending order across pages

Backend workflow 50015835596 timed out waiting for order 26. Its second page restarted creation times at order one. Continue the fixture sequence through order 26 while retaining all filtering, retry, cursor and late-response assertions. Local subscriber budget checks passed at 375, 820 and 1440 pixels. Next verify the full hosted suite. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/897287ac0a1eed5d9a9ad3baa4f8f267124d83c7) results [Hosting backend emulator verification failure](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50015835596), [Hosting emulator browser verification success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50015835548), [Boustio responsive dashboard success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50015835539). Seven launch gates OPEN.

### Validate Shop return selections and refund timelines against receipts

Previous corrected run passed all 182 backend tests. Paging screenshots https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50015835539/artifacts/17098056874 . Check selected products, amounts, quantities and event chronology. Bind a new response to the current subscriber and submitted choice before showing a request status. Invalid evidence stays unconfirmed without automatic resubmission. Local synthetic checks passed at four responsive widths and three budget widths. Next review recovery of uncertain return requests. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6bc91a8b9582e49d30303589b3cc37c181a086d8) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50016670054). Seven launch gates OPEN.

### Check interrupted Shop return requests without writing to orders

Customer-only practice lookup checks the exact receipt, kind, reason and quantities. Local synthetic checks covered missing, requested and approved outcomes, mismatches and unchanged state across two shops. Syntax checks passed. Emulator assertions cover access, unchanged timestamps, event counts and malformed selections. Next, connect the customer recovery button after CI.

### Staging audit window closed

Owner-supplied Cloud Shell evidence shows IAM DATA_READ present from the recorded start bound 2026-12-15 07:40:33 UTC through the reported check. The query ending 2026-12-17 09:28:42 UTC showed zero SignBlob events, failures, pairs and incomplete entries. Restore reported preservation of other settings at 09:30:20 UTC, within 72 hours. Follow-up status showed CLOSED and IAM_DATA_READ ABSENT. The query omitted the final 98 seconds. Delivery, signing dependencies, workflow coverage, costs and runtime database isolation remain unverified. Retain Token Creator unchanged and review signing paths and ingestion evidence separately. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b6a4139425582d71242e5815a72fd3f1ae1a7b8f) passed [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50018522139), [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50018522244), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50018522229). Seven launch gates OPEN.

### Identify rejected history timing phases without exposing request data

Run 50022103933 passed 181 checks and rejected one timing measurement during the 100-session step, with zero timeouts. The original aggregate cannot establish which clock check failed. Retain every timing assertion and add fixed phase labels for diagnosis. Four isolated timing and privacy tests passed locally. Repeat the full emulator run before continuing Shop recovery. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/bf12cd5425239bf106833b5f0a9be8e58104b2c6) results [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50022104005) success, [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50022104063) success, [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50022103933) failure. Seven launch gates OPEN.

### Recover interrupted Shop returns with a read-only status check

Practice shoppers can check an uncertain return or refund without repeating the write. Confirmation requires the same shop, order, kind, reason and quantities. A missing or mismatched lookup stays unconfirmed, and revoked access clears private history. Local browser regressions and recovery screenshots passed at 320, 390, 768 and 1280 pixels. Shop budget checks passed at 375, 820 and 1440 pixels. Next, verify hosted screenshots and investigate stale responses during customer session changes. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/cbc47eca246c772d77120a6900265e3f6d9e2400) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50024902918), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50024902893), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50024902866). Seven launch gates OPEN.

### Guard Shop return recovery across customer sign-ins

Held a synthetic status request across reauthentication and returned a late 403. The current receipts and rewards remained available with no stale retry control. Existing active-session denial checks still require immediate clearing. Four local browser widths passed. [Recovery screenshots](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50028054836/artifacts/17104395702) accompany the preceding UI change. Next, review remaining signing dependencies in repository source without touching cloud settings. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/dd19fa646b249177400107a75b67471e19d51fe2) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50028054906), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50028054836), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50028054893). Seven launch gates OPEN.

### Priority campaign page prepared for owner review

[Coming Soon screenshots, scope and rollback](BOUSTIO-COMING-SOON.md). Five static files outside both hosting roots. The existing website, booking, dashboard, access policies and Android code remain unchanged. Local isolation test, 16 Chromium and WebKit layouts, eight automated accessibility scans and five file digests passed. Instagram navigation intercepted locally. Await explicit owner approval for the exact static release and confirmation of the Facebook page. No deployment or service activation. All seven gates OPEN. Previous [Shop session regression](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50029658863) passed. Resume isolated roadmap verification after campaign CI, including outstanding signing evidence. No changes to Token Creator.

### Reject conflicting SignBlob log and request types in offline review

Fourteen synthetic cases previously counted contradictory evidence as a successful signing call. Reject multiple LogEntry payloads and incompatible explicit audit or request types, including on mixed pages. Preserve support for omitted type metadata. All 24 local offline tests passed. Runtime dependencies and cost remain unverified. The owner approved only the five campaign assets at aa12e38. Publication remains pending hosting isolation and rollback checks. No deployment or cloud changes. Next review delegated identity evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/aa12e38a285e1a47f125b11d47edca46344bb018) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50034920537), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50034920469), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50034920536). All seven launch gates OPEN.

### Validate signing caller and delegate email fields before attribution

Ten synthetic cases showed that a resource path, member string or numeric identifier in a principalEmail field could contribute to a positive decision. Require a plain service account email there while preserving independent principalSubject support. All 24 offline tests passed locally, including twelve field-format cases. No additional logging, access or probe required. Next verify the Smart Import handover against the latest isolated Android evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7f358e75dc15170d1b303ca2b71c0ac364525072) passed [Staging booking writer verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50046262517), [Boustio integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50046262248). All seven launch gates OPEN.

### Test Smart Import continuation reads across subscription expiry

The isolated contact and catalogue test now reads a final page after the last receipt. The same query succeeds immediately before expiry and returns 403 at expiry without writes. The existing undo checks still pass. The previous [Android runtime](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50034920469) exercised website imports, recovered Android contacts and preserved deposit overrides. Next verify the fresh Android and backend runs, including tied receipt paging. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4c5558c791cb74af1a716486a0e4bd0a464e8692) passed [Boustio integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50046566719), [Staging booking writer verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50046566678). All seven launch gates OPEN.

### Recover an exhausted Android Smart Import page in the current session

A valid empty continuation previously cleared the view without recovery. Validate the full response before requesting the newest page once through the existing session guard. Wrong-shop, malformed and denied replies cannot initiate this retry. The new regression failed before the change and all 40 local SharedBookingPreviewTest cases passed afterwards. Added a native check after the last of 51 tied receipts. Next confirm hosted emulator evidence. The owner separately published only the campaign assets. The www hostname remains unresolved, so use https://boustio.co.uk/ for the campaign. No DNS or hosting changes in this increment. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/649142c7e070e5f435300609679366084a892a5a) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50047048543), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50047048457), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50047048932). All seven launch gates OPEN.

### Return website Smart Import history to the latest batches after an empty page

An exhausted continuation previously offered only another read of the same empty page. A verified empty page with a null cursor now offers Show latest batches. Malformed replies cannot trigger the reset. Undo and export stay unavailable during recovery. Local Chromium tests and screenshots passed at 320, 390, 768 and 1280 pixels, including recovery of 50 rows without another undo. Prior Android verification preserved 51 tied receipts. Next verify responsive evidence and review remaining Shop recovery paths. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8780fbef80ef3a50a1006ff2556e80af1e2d5bcd) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50057696310), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50057696436). All seven launch gates OPEN.

### Keep Shop keyboard focus visible at the end of order history

When an empty final page hid both paging and filter controls, keyboard focus had no visible destination. Announce the end on a focusable message while retaining all loaded receipts. Chromium keyboard regressions and screenshots passed at 320, 390, 768 and 1280 pixels. Shop budget and paging tests passed at 375, 820 and 1440 pixels. Previous [Smart Import screenshots](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50060783221/artifacts/17120206318) cover empty history recovery. Next verify hosted checks and review sandbox payment recovery evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2d2107a0d0ee03f7f461cae070e262d4e5905e10) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50060783241), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50060783221), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50060783052). All seven launch gates OPEN.

### Check Premium invoice creation against signed event and recovery times

Offline Stripe simulation rejected inconsistent creation, finalisation and retry timestamps after a regression reproduced acceptance of malformed evidence. A corrected failed and paid delivery can reuse the rejected event IDs, preserving one £24.99 recovery and separate Connect totals. All 69 payment architecture tests passed locally. No provider calls, live payment or activation evidence. Previous [Shop screenshots](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50062514622/artifacts/17121084797) show keyboard recovery. Next inspect hosted emulator results and recovery under sustained load. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8d976d0c9b9e250312575cd89810739ca78ef957) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50062514594), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50062514622), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50062514604). All seven launch gates OPEN.

### Exercise delayed Premium recovery across 1,000 isolated subscribers

The offline fixture uses distinct tenants and customers with a shared simulated platform signer and matching invoice references. Four waves cover failures, mismatched customer deliveries, recovery and duplicate paid deliveries. Each subscriber reports exactly one £24.99 recovery and zero Connect revenue. All 70 tests passed locally. This sequential test establishes neither provider throughput nor production capacity. Real sandbox verification and runtime signing evidence remain pending. Next review persistence of pending recovery after a restart. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/f1bd15266515bb6af316dde95a8dea4817859e11) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50064117556). All seven launch gates OPEN.

### Preserve Premium invoice dates across restarts and sparse retries

The SQLite simulation previously accepted a changed invoice creation date after a failed payment. Preserve the known creation and finalisation dates across workers, reject conflicting dates or events preceding them, and leave rejected IDs available for correction. The regression failed before the fix. All 71 local payment tests passed with a single £24.99 recovery and no Connect entries. Provider sandbox evidence remains outstanding. Next compare the isolated Hosting billing recovery path with this contract. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/3a05b5579f728c17e5cd504981bae57d940a6638) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50064546672). All seven launch gates OPEN.

### Keep Premium retry dates consistent in the isolated Firestore ledger

Share invoice date checks across both simulators, retain evidence across sparse deliveries, reject inconsistent retries without resolving recovery, and reset the dates when advancing to the next cycle. Local cycle-four fixture and 71 payment tests passed. Next verify hosted renewal and Android workflows, then inspect interruption recovery on the website-to-Android handover. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/f7be2f92c1ad0dff1fc6b2cddf3067eb4c2c7c8f) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50065144519). All seven launch gates OPEN.

### Stop isolated Android receipt reads on stalled or oversized chunks

The regression reproduced an unnecessary second read. Reject an invalid zero-byte read or an overrun immediately, close the stream and allow the next valid receipt. All 41 local JVM tests passed after the fix. The previous emulator run confirmed 71 payment tests, 151 backend tests and Android recovery across 51 tied receipts. Next verify Android CI and check interruption handling during calendar refresh. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d94b22b83715f77589d52062aae242dfe3a7c033) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50065808605), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50065808608), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50065808775), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50065808556). All seven launch gates OPEN.

### Preserve Android worker cancellation across isolated session reads

An interrupted calendar worker lost its cancellation flag. Restore the flag on InterruptedException and stop cancelled reads before transport, pagination or display. The new JVM regression failed before the fix and all 42 tests passed after it, including recovery on a resumed worker. Next verify hosted Android and isolated Samsung builds and review interrupted booking submissions. Physical device and provider evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6e8378d449b5ba0b3ee40ae87223621f95ad50ad) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50068387606), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50068387595). All seven launch gates OPEN.

### Guard isolated booking submissions against worker cancellation

The new interrupted-worker test reproduced a send after cancellation. Block cancelled submissions before transport and leave interrupted responses unconfirmed for calendar reconciliation without replay. Exercise cancellation before the request, during identity and network checks, in transport and on receipt. All 43 local JVM checks passed. Next verify the hosted handover and review remaining readiness evidence against the seven open gates. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/f2b87e44de3e2921903d69446060c76003d4e68f) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50071545697), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50071545706). All seven launch gates OPEN.

### Bound Premium invoice transitions by the signed delivery time

A red regression exposed future payment or finalisation times on events without a creation timestamp. Validate against the signature in that case. A write-off must follow or coincide with finalisation and precede or coincide with payment. Preserve valid subsequent payment, duplicate handling and separate Connect reporting. All 71 local payment tests and the synthetic cycle-four check passed. Next verify hosted contracts and review pending runtime evidence. Provider approval and device signoff remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9585fb90278244aceb6bb750ca07a9f7f084593e) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50074801771), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50074801632). All seven launch gates OPEN.

### Reject mismatched signing responses in offline Firebase evidence review

Synthetic records with a conflicting response type could count as signing evidence in isolation or alongside a valid row. Reject malformed or conflicting typed responses and keep the payload private. Six cases failed before the change and all 24 offline tests passed after it. The owner reported restored logging. Signing, ingestion costs and runtime isolation remain unverified. No cloud probe or policy change. Next verify offline CI and review outstanding launch evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/84afc6fa67d33595ad8eea6824b79823f0c761bb) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50077269840). All seven launch gates OPEN.

### Require explicit evidence values in offline launch reports

An inherited entry could hide an outstanding review. Read only directly supplied data values for the checklist, status and evidence. A regression failed before the fix. All five readiness and four signoff tests passed locally. The prior offline workflows passed 24 IAM and 66 integration tests, with manual staging verification skipped. The seven consolidated gate records each lack real staging evidence and independent approval. Next review isolated load plan validation. No release authorization. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2b229039e4d956ccea42a905ea022672e56e4044) passed [Staging booking writer verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50077599036), [Boustio integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50077598982). All seven launch gates OPEN.

### Stop isolated load rehearsals when explicit limits or telemetry are missing

Require explicit plan approval, project allowlist entries, limits and measurements. Recheck numeric limits before continuing a rehearsal. The test failed on inherited plan fields before the change. Six readiness tests and four signoff tests passed locally, including budget, integrity, quota and 1,000-user boundary checks. The prior integration suite passed 67 tests. No cloud run or production capacity claim. Next check isolated dataset guard consistency. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c19dd8a723eba94cfa71571eb6ec8303e829cca3) passed [Boustio integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50078060070). All seven launch gates OPEN.

### Require explicit emulator settings for synthetic dataset readiness

The local guard accepted inherited emulator settings before the regression fix. Require directly provided loopback addresses and demo project ID without evaluating computed configuration. Seven readiness and four signoff tests passed locally. The dataset produced 1,000 distinct synthetic IDs and reserved test addresses and rejected 1,001. Previous integration run passed 68 checks. No network traffic or concurrency claim. Next review remaining independent evidence and recovery priorities. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6030ee3b13fe54a623d51ec11a0b800557644d7a) passed [Boustio integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50078349182). All seven launch gates OPEN.

### Keep stale Premium payments from clearing a newer failed attempt

Both isolated ledgers accepted a paid event with a lower attempt count after delayed and unnumbered failures. Retain the maximum known count per invoice, reset on renewal and keep delayed failures in history. Reject contradictory payments before consuming their event IDs or clearing recovery. All 71 local payment tests and the cycle-four fixture passed after reproducing both failures. Previous integration readiness run passed 69 tests. Next verify hosted emulator and Android workflows and review recovery across renewal boundaries. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/406999e7740d91f5631ad784d7754ba7364b03eb) passed [Boustio integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50078585445). All seven launch gates OPEN.

### Check stored renewal periods before advancing or settling an isolated invoice

The cycle-four fixture reproduced acceptance of a mismatched period start. Check the exact UTC month boundary against the original trial anchor, preserving first invoices without period metadata. Synthetic advancement and payment checks now reject malformed or shifted dates before recording the event. The corrected cycle-four fixture passed locally. Prior hosted run passed 71 payment and 151 backend tests plus Android handover and readiness workflows. Next check hosted billing recovery and identify the next independent roadmap item. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/082c64c8155f73d64483160a3d18137c4c4e47af) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50078976275), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50078976693), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50078976383), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50078976428). All seven launch gates OPEN.

### Keep Smart Import undo receipts valid across a backward clock step

A synthetic undo succeeded with a timestamp earlier than approval, making the history unreadable. Check the timestamp immediately before staging changes in the catalogue and diary paths. The regression reproduced the error and passed after the change, verifying no writes, intact snapshots and a subsequent valid undo. Prior emulator suite passed 151 backend tests with Android handover and staging readiness verified in isolation. Next verify hosted import recovery and review the remaining roadmap evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5624ad20324cfa03f2c11fe9b0778a820aa61a87) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50082274763), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50082274626), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50082274573). All seven launch gates OPEN.

### Recheck Smart Import history cursors after interrupted reads

A synthetic clock reversal during the page read returned an empty success for a cursor whose approval or undo was now in the future. Reject that continuation for a clean restart. The regression failed before the fix and passed for both contacts and catalogue imports. Lost undo replies and stale approvals also left identical replacement imports unchanged with zero extra writes. Next verify hosted history recovery and Android handover. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d5fa2c68167bf0cce99d13f7296f0dbb22ffc96a) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50085294921), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50085294891), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50085294689). All seven launch gates OPEN.

### Verify Android recovery of a replacement diary after stale Smart Import retries

Extend the isolated Android runtime scenario to lose replacement preview, approval and undo replies and repeat the old undo and approval. Verify the current visit, original undo timestamp, independent undo rights and final cleanup. Check the recovery pointer against the later of two approvals for the same diary. Kotlin compilation, all 43 local JVM tests and Node syntax passed. Hosted execution remains required. Next inspect the native job and emulator evidence for this exact commit. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/593816917851804d6d4209f2c7b29d88caf5c7ad) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50088700364), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50088700316), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50088700403). All seven launch gates OPEN.

### Check Android stock recovery after a lost Shop cancellation reply

Discard the synthetic owner cancellation response and clear the Android inventory offline. Reconnect, check the buyer receipt and stock, replay the original request and reject a conflicting fulfilment. Independently inspect the exact reservation and restock movements for this order in the emulator. All 43 local JVM tests passed and the runtime scenario compiled. Prior hosted Android logs confirmed the replacement diary survived stale approval and undo. Next verify hosted stock movements and assess recovery evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/f8c72a08f81b3125050479c7c0d4dd0de4abd2b7) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50092438438), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50092438219), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50092438206). All seven launch gates OPEN.

### Verify exactly one stock return per cancellation across 1,000 synthetic Shop orders

The isolated Android runtime confirmed a single restock after a lost cancellation response. Extend the local maximum-basket regression across 20 shops with 50 buyers each. Reverse the cancellation order and check every movement, 2,000 rejected repeats or conflicting fulfilments, 2,000 buyer receipt checks and all final stock quantities. The local test passed. This sequential simulation provides no concurrent production capacity evidence. Next verify the hosted test and review remaining independent recovery work. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/fbee5a45aa352cec49b2ccfc239ff71a72bde9ae) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50102614738), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50102615309), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50102615276). All seven launch gates OPEN.

### Scope Android payment preference recovery to the selected salon

A local regression displayed Square for a different valid business ID. Require matching completed setup on the isolated onboarded read and preserve the separate registration read and setup-later default. All 43 JVM tests passed after the fix. The Android runtime scenario checks two synthetic owners, offline clearing, sign-out and reconnection. No payment authority is granted. Next verify the hosted Android handover and review preference recovery evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0bc577248c838264c45365d4acc66067a760ff38) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50105588107), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50105588239), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50105588337). All seven launch gates OPEN.

### Withhold manual receipt totals when an active row includes a void reason

The isolated backend and Android test client both accepted contradictory active receipts. Reject a void reason, including explicit null, before reporting or correction. Clear stale Android totals and recover on a consistent response. Both regressions failed before the fix. All 44 JVM tests and the local receipt capacity test passed after it. Prior native logs confirmed offline payment preference recovery and owner switching. Next verify backend and Android workflows and review reporting consistency. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9e39ab73d4931b68c671961fda8fc64e278effec) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50108758793), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50108758861), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50108758824), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50108758789). All seven launch gates OPEN.

### Align Android and backend expense comparison dates

Reject year zero in financial date filters and avoid Android requests when an equal prior period would predate year one. Regression tests reproduced both discrepancies. Three local report tests including leap day and 45 JVM tests passed. The hosted scenario follows a single £12 expense across adjacent nine-day windows, checking the last one-day interval. Next verify native and backend workflows and review the consistency of date-filtered summaries. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2a2466bd4842f6db4bb00f7a8046ad5ad1d355a0) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50112494905), [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50112494925), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50112494909), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50112494958). All seven launch gates OPEN.

### Check Android expense totals against the shared ledger limit

A synthetic comparison counted one current expense across two separate days. Check the minimum records required by each interval and by prior categories against the shared 500-record limit without double counting. The regression failed before the fix. All 46 JVM tests passed after it, including exact-limit reports, rejection and clean recovery. Previous hosted comparison checks passed 152 backend tests and the Android runtime. Next verify the isolated Samsung build and Android handover. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ea6a8a782d638e5d3708a78fa1702593b7475e77) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50115950699), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50115950610), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50115950748), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50115950572). All seven launch gates OPEN.

### Verify Android reconciliation percentages and open-ended reporting dates

A synthetic percentage with extra nonzero decimal places passed the old floating-point comparison. Compare exact decimals, reject unexpected fields in the counts-only summary and clear the old view on inconsistency. Exercise each inclusive date bound and neighbouring exclusion in the Android runtime. The regression failed before the change and all 63 local JVM tests passed after it. Next verify the hosted handover and Samsung build. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5bffcc2d926376f7dbb05195ae9a3e3402efda21) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50118989231), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50118989240). All seven launch gates OPEN.

### Apply the reconciliation cutoff to transaction and refund history

A synthetic Shop refund dated one millisecond after the report was counted as refunded. Apply the report cutoff to individual transactions, legacy refunds and each refund request and resolution. Keep exact-boundary events eligible and exclude invalid visits from fee checks. Two targeted timing tests and 16 financial regressions passed locally after reproducing the discrepancy. Previous Android verification passed including open-ended dates. Next verify hosted reporting and recovery. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/caf8a7893d246569d28b5bc84e310c33f5ffac49) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50122229923), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50122229849). All seven launch gates OPEN.

### Keep website and Android expense reports consistent on damaged records

Both isolated report paths now validate the same stored expenses and reject contradictory void evidence before reporting or writing. Preserve valid gross expenses when input VAT is unknown. The regression returned a successful website report before the fix. Two targeted transaction tests and 16 reporting regressions passed locally including clean retry and void recovery. Next verify hosted expense checks and review remaining capacity coverage. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d10cf9ae188f1866bf97d557206928ac7442f0f2) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50125775873), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50125775677), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50125775793). All seven launch gates OPEN.

### Show unknown VAT consistently and verify expense comparisons at the ledger limit

The detailed website report showed £15 input VAT against a £12 cost while the total correctly withheld that credit. Normalize invalid input to null in the report without changing stored records. Verified 250 current, 249 prior and one corrected expense across website and Android summary responses. Both paths refuse partial results at 501 records. The handler regression and 16 reporting tests passed locally. Next check hosted evidence and remaining integration work. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7db94b10f9bb56f979d57ab620abd29f77cfd160) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50129760929), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50129760858), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50129760799). All seven launch gates OPEN.

### Verify Android receipt replacement after interrupted website corrections

Extend the isolated appointment lifecycle beyond voiding a cash receipt. Reopen the same sale, discard the replacement response, check offline clearing, reject three stale retries and compare Android totals with the single version 3 bank receipt. Local compilation, 63 Kotlin unit tests and the backend receipt capacity check passed. Next verify the complete emulator lifecycle and check related recovery coverage. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0ec8ee17d561e8dd73c2895079df70833779ca94) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50132651444), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50132651189), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50132651169). All seven launch gates OPEN.

### Match the corrected Android receipt to all three emulator audit entries

The emulator still expected a voided row after the Android scenario recorded a replacement. The native job reported true !== false. Check cash, void reason, bank replacement, exact versions and the final stored row against the audit. The local transaction replay passed and detected three inconsistent entries and a missing replacement. Next verify the hosted rerun including Samsung. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b78fdeb9661c91654f9c5b2a2f427c3e1be50a89) failed [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50136322019). All seven launch gates OPEN.

### Verify Android Shop fulfilment recovery and separate cash from provider settlement

Keep the existing cancellation and restock checks. Lose a second order’s fulfilment reply, look up the basket, reject stale resolution and cancellation, and compare stock and the manual receipt with independent emulator records. A cash entry must leave the missing settlement visible. Local replay and 63 Kotlin unit tests passed. Next confirm hosted reconciliation and stock evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/34db5264e703b8bec11a5666773264c433ca7cd1) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50138716090), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50138716101), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50138716251). All seven launch gates OPEN.

### Verify one partial Shop restock across lost return responses

Return one of two items after fulfilment. Recover lost request, approval and restock replies, reject changed quantities and early restocks, and check stock across an Android disconnect. Verify three distinct return events, unchanged cash totals, an outstanding settlement and no refund queued. Local handler replay with audit assertions and 63 Kotlin tests passed. Next verify the integrated Android lifecycle and review remaining return recovery coverage. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/032ee121cff3ad5735853afb8ade27eec8df40c3) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50141743196), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50141743066), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50141743102). All seven launch gates OPEN.

### Prevent clock rollback from breaking Shop return recovery

The isolated handler accepted a request one millisecond before fulfilment, making the saved receipt unreadable. Validate the proposed receipt before writing either the request or decision. Local regression changed from HTTP 200 to 409 with no audit write. Read-only recovery, same-millisecond retry and partial restock replay passed. Next verify hosted regression and review remaining order timing boundaries. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/71317c6e763779c9290fb34e7eceaa19ccd2ae55) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50144801912), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50144802468), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50144801972). All seven launch gates OPEN.

### Keep Shop preparation and resolution times consistent with the reservation check

A simulated one-millisecond rollback during the order scan saved preparation before checkout. Use the time that validated pending reservations for preparation, readiness, resolution and the corresponding movement. The regression, return timing, partial return audit and 1,000-order cancellation checks passed locally. Next confirm hosted coverage and review remaining fulfilment recovery work. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8bb9f5d2bd2aa0d7a1e48d8bb2d77d0c9bdc86fb) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50147371642), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50147372051), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50147371964). All seven launch gates OPEN.

### Verify Shop preparation and collection recovery after interrupted updates

Discard both stage responses in the isolated Android lifecycle. Verify stock clears offline, the buyer history retains ordered timestamps, and retries cannot skip or repeat stages. Check the two owner events and final stock movement against the stored receipt. The local handler replay and 63 Kotlin tests passed. Next verify the hosted emulator and review Android integration coverage. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c21e1ae03026702d574798f42dd177b66206c7e4) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50150097337), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50150090564), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50150090652). All seven launch gates OPEN.

### Stop isolated Android receipt reads when the worker is interrupted

The new regression failed when an interrupted worker continued reading. Check the interrupt flag immediately before and after each stream read, including end of stream. Close the input and preserve the flag until the caller resets it. All 64 local Kotlin tests passed, including successful recovery. An already blocked read still depends on transport timeout or completion. Next verify hosted Android tests and assess remaining recovery work. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4149b6a7c1f127d8fd91b6db8520e90cce504a00) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50153297102), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50153297132), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50153297107). All seven launch gates OPEN.

### Respect Android worker cancellation while opening booking submissions

The new transport regression failed before the fix. Check cancellation before opening the output stream, before sending the body and after closing it. Preserve the interrupt flag and leave writes that may have reached the server unconfirmed for reconciliation. Already blocked transport operations still require completion or timeout. All 65 local Kotlin tests passed across pre-open, opening, writing and closing interruption cases. Next confirm hosted lifecycle verification and review remaining integration evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/417f4a104bc7843dd17e4460ae61892575b9f4e2) passed [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50155950208), [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50155950285). All seven launch gates OPEN.

### Recheck Shop subscription access after stock and catalogue reads

The isolated inventory reader returned HTTP 200 when a trial expired during the pending order query. Recheck the existing entitlement after catalogue, membership, stock movement, reservation and settlement reads. Test the last eligible millisecond and the expiry boundary for public, employee, owner and Android inventory requests. Six local checks passed including checkout, history and the 1,000-order cancellation replay. Next verify hosted coverage and review remaining recovery paths. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/719e565e92f9b74a1d17fb5e33f3c981eabae974) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50158951522), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50158951528). All seven launch gates OPEN.

### Recheck subscription access during financial reports and manual entries

The isolated ledger returned receipt data when the trial expired during a query. Recheck access after dependent reads and use the checked time for audit records. The regression covers ten owner actions and staff receipt access, including successful operation one millisecond before expiry and no owner writes at expiry. All 19 local checks passed. Next verify hosted reporting and review remaining subscription recovery coverage. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/57a439f87b77149824afea17b667cf07ff3cdd49) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50161436328), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50161427472), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50161427691). All seven launch gates OPEN.

### Recheck subscriber access before returning rewards or changing enrolment

The owner ledger returned a response when the trial expired during policy verification. Pass the existing subscription check into both rewards paths and apply it after dependent reads. Test owner settings, customer balances, joining, leaving and replay of a lost enrolment response at expiry and one millisecond before. Six local checks passed including recovery for 1,000 synthetic customers. Next verify hosted rewards coverage and assess remaining subscriber recovery work. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0d3fff3095aba8e295da9b2ba950b51f703d45d6) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50164268344), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50164268489), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50164268540). All seven launch gates OPEN.

### Stop Shop return processing when subscription access expires during reads

The isolated handler accepted a restock after the trial expired during the order read. Recheck access after order, audit, reservation and settlement reads, including retry acknowledgements. Verify zero writes at expiry and normal processing one millisecond before expiry. All eight local checks passed including the 1,000-order cancellation replay. Next confirm hosted return and Android recovery evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d5035d9705856e5b3255251a9376c8f05b07e24a) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50166983988), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50166983938), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50166983803). All seven launch gates OPEN.

### Evaluate Premium management after loading settings and invoice history

A simulated cancellation succeeded when the trial ended during the audit read. Sample the decision time after both reads so expired actions cannot change subscription settings or create recovery requests. Test cancellation, resumption, recovery, stale versions and the last eligible millisecond. The new regression and local payment architecture suite passed. Next confirm hosted Premium coverage and review remaining billing recovery evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/51fd481bb1fff86bb23472da7f57206217a55528) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50169703820), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50169704024), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50169703956). All seven launch gates OPEN.

### Verify Premium review requests against failed invoice history after a restart

A settings flag alone incorrectly acknowledged a missing recovery request. Require a matching saved owner request and failed invoice revision while retaining a valid request across later attempts. Reopen the ledger with a fresh emulator client, reject stale submissions and test inconsistent records. Two local management tests and 71 payment architecture checks passed. Next verify hosted restart and invoice recovery evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/f329ae1bca5bea04db6b097a3c00262cc58b7eec) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50172445335), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50172445309), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50172445374). All seven launch gates OPEN.

### Keep Premium recovery resolution ordered across overlapping deliveries

An isolated paid event resolved a concurrent request using the earlier delivery time. Sample resolution after reading the request, preserve event arrival and reject inconsistent ownership, revision or timing before writing. Local checks covered overlap, equal timestamps, a backward clock and malformed requests alongside restart and expiry regressions. Next confirm the hosted replay leaves the resolved request unchanged. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/022eb088dee038ba663ef9ce54e9306ab0ed6a40) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50175157188), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50175157265), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50175157189). All seven launch gates OPEN.

### Recover practice subscription details after lost replies and stale changes

After an interrupted update or version conflict, request the current overview once without replaying the write. Synthetic Chromium checks passed at 320, 390, 768 and 1280 px for lost cancellation replies, stale undo, access denial and failed recovery. Next verify hosted regression tests and review remaining integration evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/479990c4d91def24a97532b1d63cd19f6938c9a9) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50177426760), [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50177426864), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50177426812). All seven launch gates OPEN.

### Check Android appointment IDs before isolated cancellations and reschedules

Match the emulator appointment ID rules before sending an edit. The missing-ID case reached the mock transport before the fix. All 49 local SharedBookingPreview tests passed afterwards, including both actions at the 80-character suffix limit. The preceding dashboard run saved responsive screenshots and the emulator suites passed 162 backend and six browser tests. Next verify the hosted Android build and integration checks. Physical device evidence is still required. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2a1c76eb19da6755b6a2866c3ef4856125fef6c5) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50180159855), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50180159893), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50180159797). All seven launch gates OPEN.

### Require a matching request key for every isolated Android booking

Reject missing or malformed booking keys before transport and always match the resulting appointment ID to the request. Updated mock requests to exercise the existing offline, interruption and receipt tests with valid keys. Reproduced an unbound receipt before the change and passed 50 local tests afterwards. Next verify hosted website-to-Android recovery and the isolated APK. Physical Samsung evidence remains outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9f111346cf6d4e60598a2434ab3523b7c9a25227) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50181313666), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50181313574). All seven launch gates OPEN.

### Verify Android calendar recovery after a lost replacement import undo

Extend the synthetic website-to-Android lifecycle with a fresh offline reader, reconnection, and reconciliation of all three batch receipts before retrying. Require the same undo timestamp, empty calendar and no remaining imported contacts after a stale approval and repeated undo. Kotlin compilation and 67 local unit tests passed. The full loopback lifecycle runs in hosted Android verification. Physical device and launch evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/83f588b53f108e6081e28920a4b84237f54e1dda) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50183543047), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50183543011). All seven launch gates OPEN.

### Refresh Smart Import contacts and calendar after a lost undo reply

An interrupted page-two undo left the old contact list visible. Hide the stale list, refresh appointments once and keep the recovery button read-only. Require an explicit boolean confirmation for success. Synthetic Chromium passed at 320, 390, 768 and 1280 px after reproducing the stale list. Tests capture the recovery panel and verify one calendar read without another undo. Next verify hosted dashboard screenshots and emulator tests. Physical device and provider evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ce6d71712ab0abc1211e73b0b6265abead63eb24) passed [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50185839611). All seven launch gates OPEN.

### Reconcile Smart Import undo after the owner closes history

Closing the panel suppressed the calendar refresh after a delayed removal. Keep history closed while refreshing the original session once for late and lost replies. Do not replay the write or change a replacement session. Isolated Chromium reproduced the missing refresh and passed both scenarios at 320, 390, 768 and 1280 px after the fix. Next verify hosted emulator checks and responsive screenshots. Physical device evidence remains outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e258bed3b68f20d28b13b8b08023b68f8fc6c324) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50187905855), [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50187905844), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50187905835). All seven launch gates OPEN.

### Require one valid timing sample per isolated Shop history request

A duplicate sample masked a missing measurement in the 1,000-session rehearsal. Validate each read separately and stop at the first 200 requests on missing, duplicate or invalid timings. Eight local checks passed after reproducing the false pass. Prior emulator run 50189364030 measured 5850.01 ms p95 at the 1,000-request Hosting step. Next verify hosted timings. Emulator results do not establish production capacity. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6fb8338c0cb53958e6b5827bcf0238fbef04ed35) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50189363917), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50189364034), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50189364030). All seven launch gates OPEN.

### Retry the first Shop history page within the original practice session

After a network failure, HTTP 408 or server error, offer a read-only retry without repeating sign-in or extending the existing expiry. Keep invalid receipt and access denial handling separate. Playwright reproduced the missing retry and passed at 375, 820 and 1440 px including denial on retry and stale older responses. The previous hosted 1,000-session paged burst measured 7037.86 ms p95, compared with 634.25 ms in waves of 100. These are emulator timings. Next verify hosted workflows and review remaining recovery evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4c4a878d34fe9677cfe992bd148ee94434df3279) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50190855934), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50190855981), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50190855951). All seven launch gates OPEN.

### Verify Shop history retries across expiry and shopper changes

Hold the first-page retry from second 119 until the original two-minute deadline without firing the cleanup timer. Verify that a 25-order response stays hidden. Switch synthetic shoppers before a delayed success or denial and verify that the replacement empty history remains intact. The existing client passed all three local Chromium scenarios and the 375, 820 and 1440 px Shop regression suite. No application change was required. Next check hosted execution and remaining recovery evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7eb5dbfbd29e3375a3adca1c55bcedf71233feb1) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50193773764), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50193773707), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50193773785). All seven launch gates OPEN.

### Keep practice Shop orders unconfirmed when replies arrive at expiry

Reproduced a late checkout confirmation clearing the basket. Recheck the original expiry after the order response, receipt parsing and a catalogue reload following a conflict. A late confirmation or absence keeps the same locked basket for read-only status checks. Synthetic Chromium passed at 375, 820 and 1440 px with one checkout and three matching status checks, including recovery after fresh sign-in. Screenshots captured. Next verify hosted checks and review outstanding reliability evidence. No payment or deployment. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b17d80bb6c6466542f2a71c5c832af60adf4d709) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50195136951). All seven launch gates OPEN.

### Pause practice Shop checkout when refreshed stock is unavailable

Reproduced enabled checkout after a price conflict returned a sold-out product. Exclude missing or unavailable items from the available subtotal and block increases and checkout while keeping removal enabled. Preserve read-only order checks. Synthetic Chromium passed at 375, 820 and 1440 px, including a removed product, changed price, form submission and one status check without checkout replay. Responsive screenshots captured. Next verify hosted dashboard and emulator checks. Physical Samsung and provider evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/40e6d4dc07643ae673ec898878f0e83efd495ec9) passed [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50196451394), [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50196451582), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50196451701). All seven launch gates OPEN.

### Preserve delivery during interrupted Shop catalogue recovery

Reproduced a delivery checkout changing to collection when the session expired during a conflict refresh. Keep the original method for both status reads and complete the catalogue review only after a valid absence response. Show the revised price and explain any switch to collection. Synthetic Chromium tests passed at 375, 820 and 1440 px, with one checkout and two identical status checks. Captured responsive screenshots. Next verify hosted regression checks. Physical device and provider evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c9c39c5a06158f42093e12ad02dcab8dc1ffbb16) passed [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50197978315), [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50197978196), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50197978218). All seven launch gates OPEN.

### Verify Shop recovery after an interrupted catalogue refresh

A synthetic 503 after the order lookup keeps checkout locked. Reloading products must send no order request, preserve the original delivery choice and wait for a matching status check before repricing. The existing client passed at 375, 820 and 1440 px, including withdrawal of delivery. The consolidated gate file still records no independent approval or real staging evidence for G1 through G7. Phase 77 separately tracks 14 evidence requirements and cannot authorize release. Next verify the hosted regression and offline readiness checks. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ac8ffc006d32384a9fd815731d37428e325389f5) passed [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50199787930), [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50199787883), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50199787968). All seven launch gates OPEN.

### Recheck isolated load approval and project scope before continuing

Healthy synthetic metrics previously returned no stop reason after approval was withdrawn. Reuse the initial scope check at each continuation decision. Cover revoked approval, disabled isolation, live feature flags, changed environment, project mismatch and removal from the allowlist. Seven local readiness and four signoff tests passed after reproducing the failure. No cloud load was run or authorized. Next verify hosted readiness checks. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e778a858997e3ebc75c24acd83501a79b7a29c1b) passed [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50200986795). All seven launch gates OPEN.

### Reject missing customer references in synthetic migration recovery

A matching digest and record counts allowed an appointment to refer to a missing customer. Validate explicit links against the scoped customer IDs before reporting a successful rehearsal. Preserve appointments that omit the optional field. Ten local checks passed, including confirmed, completed and cancelled visits, after reproducing the false pass. No restore writes. Actual isolated restoration and release rollback still require independent evidence. Next verify hosted readiness and inspect offline rollback coverage. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/823001bb4d3c09026c935c9e0beffab30be5aaf3) passed [Boustio integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50201977621). All seven launch gates OPEN.

### Require explicit documentation for restore and rollback evidence

The evidence inventory treated inherited metadata as documented and the pilot checklist accepted computed completion. Require direct values without running getters. Reproduced both failures and passed 25 local checks across evidence, pilot and final handover. No evidence is approved by this checklist. Actual restore and deployment rollback remain outstanding. Next verify the hosted readiness suite. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9306850e23940bdb87e74ffbc19bb839cb0fec28) passed [Boustio integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50202412060), [Disabled staging backend package](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50202412092). All seven launch gates OPEN.

### Require recorded billing and performance evidence before reporting readiness

Offline preflight accepted inherited evidence fields and a missing spend threshold. Require explicit approval, scope, alert and measurement values without invoking accessors. Check actual threshold entries for 50%, 90% and 100%. Three new regressions failed before the change and all 26 local checks passed afterwards. Neither report authorizes spending or load. Next verify the hosted readiness suite and remaining independent requirements. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a579a018c931e267253ccacb751490d03b68eeeb) passed [Boustio integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50203425007). All seven launch gates OPEN.

### Reject impossible review dates in the launch evidence inventory

The offline inventory counted 30 February and 31 April as documented observations. Check the calendar day before applying an offset. Accept ISO dates or timestamps with an explicit timezone, including leap days and times that cross midnight UTC. Reproduced the failure and passed 26 local inventory, pilot and handover tests. No release or paid staging authorization. Next verify hosted readiness and review ongoing independent integration coverage. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/89fda438f5921bfac5665047bdebef243d3ed43c) passed [Boustio integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50203700360). All seven launch gates OPEN.

### Verify Android ignores delayed Smart Import history after reconnect

Use the pre-undo and reconciled website emulator pages in a deterministic Android reader test. Hold a stale-cursor fallback until the offline refresh and reconnect finish. Require zero offline reads and exactly one rendered page, with no stale undo option after either the lost reply or its repeated status check. Kotlin compilation, 67 existing local tests and a standalone synthetic reconnect check passed. Next verify hosted Android execution with emulator receipts. No physical device claim. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/819cb96819cbee9f336dbb3a88dcac2f5cd894ce) passed [Boustio integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50203915704). All seven launch gates OPEN.

### Match website payment preference recovery to Android validation

An explicit null preference incorrectly produced a saved setup confirmation. Reject unrecognised or non-string choices before displaying a recovered setup and recheck session expiry after reading the response. Omitted legacy choices still mean setup later. Five malformed responses, sign-in recovery and legacy omission passed at 320, 390, 768 and 1280 px. Captured responsive screenshots and passed 67 local Android unit tests. Next verify hosted website workflows. No provider connection or payment activation. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/daae7ac4887b37e729d1363f087ce6fac8b4ee52) passed [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50204272727). All seven launch gates OPEN.

### Clear stale website setup details when the saved business disappears

A missing saved setup left the old business name editable. Clear the session on lost or invalid setup and reject incomplete service details and changes of business scope. Preserve unsaved registration drafts when the first lookup returns no setup. Chromium tests at 320, 390, 768 and 1280 px covered disappearance, denied reads, invalid hours and a late response after a new sign-in. Captured responsive screenshots. Next verify hosted website workflows. Physical device and provider evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/71b4de35188095810f49cf8f40110788fdab1d0c) passed [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50206503858), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50206503947), [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50206503843). All seven launch gates OPEN.

### Match website appointment checks to the selected Android business calendar

A synthetic response for another business appeared in the website calendar. Check the active business and all appointment rows before drawing the list, matching Android’s OnboardedCalendarReader and CalendarRows. Discard expired reads. Chromium at 320, 390, 768 and 1280 px rejected a different business, 501 visits, duplicate IDs, unexpected notes, invalid revisions, status, dates and times. The next valid refresh showed confirmed and cancelled appointments. Screenshots captured. Next verify hosted tests. Physical device testing remains outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a979ba958ad66944ba7add43aceabbaec5b27e91) passed [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50207892832), [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50207892700), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50207892764). All seven launch gates OPEN.

### Require one valid timing per shopper in paced history tests

The paced comparison previously checked only the total sample count. Use the same per-request validation as the burst, draining the current wave and stopping before the next when timings are missing, duplicated or invalid. Nine local checks passed, including 1,000 distinct sessions and aggregate-only reporting. Across the two Hosting bursts in run 50208896614, the slowest 50 requests averaged 99.00% and 99.31% of elapsed time before handler entry. This includes client dispatch and emulator delay. Next compare hosted measurements and investigate slow-read recovery. No production capacity claim. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5c65b6f988e85ce0614fffc8a539d709567477c7) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50208896691), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50208896626), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50208896614). All seven launch gates OPEN.

### Recover Shop order history when the response body is interrupted

An interrupted body after HTTP 200 previously sent shoppers back to sign-in. Offer the same read-only first-page retry as for a lost connection before headers. Keep malformed JSON, denied access and expired sessions separate. Intercepted Chromium tests at 375, 820 and 1440 px passed with response timeouts, broken connections, invalid JSON, shopper changes and expiry. Screenshots captured. Prior capacity bursts measured 3507 and 3398 ms p95, paced waves 392 and 414 ms. These emulator observations do not establish production throughput. Next confirm hosted Shop recovery and check remaining launch evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/77f1e4f00fdbc9efb5a700338353f3dac1023ae5) passed [Shared staging readiness verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50210141893), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50210141985), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50210141891). All seven launch gates OPEN.

### Respect the original Premium trial start when retrying checkout

The isolated billing simulator reissued checkout one millisecond before the saved start after clock rollback. Require the same active trial as the entitlement reader and keep the whole-second provider cutoff. Verified a restart, unchanged billing audit and recovery of the original checkout at the exact start. All 72 payment architecture tests passed locally including the 1,000-subscriber delayed delivery exercise. Next confirm hosted results and review isolated billing recovery. Provider test-mode evidence and device verification remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/cfd410d2c8d0be733c54d5d3fab99ebd49794ca2) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50211888998), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50211888918), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50211889063). All seven launch gates OPEN.

### Match Android directory searches to website trimming for copied text

Two Android regression tests failed before the change. Handle U+FEFF at the edges of copied search terms the same way as the website emulator. Reject blank customer labels and IDs before displaying them or sending a lookup. Keep exact nonblank IDs unchanged. All 68 local Android tests passed, including accented names, encoded IDs and no reads on invalid input. Next verify hosted Android integration. Physical handset evidence remains outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2df63a56d583f522e23e930aef5b48ed96ada044) passed [Boustio payment contracts](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50213061544). All seven launch gates OPEN.

### Verify delayed Android calendar and directory reads across reconnects

Extend the authenticated employee emulator lifecycle. Hold each successful response while refreshing offline, reconnecting to the same business or switching to a denied one, then returning to the authorised business. Check zero offline requests, no publication of the delayed reply and successful recovery. Local Kotlin compilation and 68 existing tests plus one synthetic callback exercise passed. Next verify authenticated website and Android jobs. Physical device and provider evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/58406a1217e1eecac726c81e1e2f660f6ddda1f0) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50213363821), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50213363780). All seven launch gates OPEN.

### Dismiss stale calendar confirmations after an appointment changes

A newer revision left cancellation confirmation visible. Reconcile the selected visit on refresh and clear pending actions when a visit changes or disappears. Preserve an unchanged selection. Require a new confirmation after choosing another appointment or changing a proposed time. Intercepted Chromium tests passed at 320, 390, 768 and 1280 px with a delayed directory reply across offline recovery, no offline calendar reads and no booking writes. Screenshots captured. Next verify hosted checks. Physical device and provider evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5cdb0b81dd7539405d756b5991cf9e687b473172) passed [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50215794574). All seven launch gates OPEN.

### Validate employee calendar and directory rows before displaying them

The isolated website rendered a visit from another day. Check the entire response before offering selections, including the business, date, row shape, unique IDs, revision, time range and customer labels. Recheck session expiry after reading the body. Reproduced the mismatch and passed 11 calendar and five directory rejection cases followed by successful recovery in Chromium at 320, 390, 768 and 1280 px. Captured screenshots. Next check hosted website workflows. Physical Samsung and provider evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/79983b506698ba5598340173db20e2a31235cafd) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50217984656), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50217984587), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50217984620). All seven launch gates OPEN.

### Count sign-in latency against the employee calendar session

The calendar displayed appointments after the synthetic sign-in response arrived beyond its entire lifetime. Measure expiry from request start, reject malformed credentials or invalid durations and schedule only the remaining time. Intercepted Chromium at 320, 390, 768 and 1280 px confirmed no calendar or directory reads for a delayed reply or seven invalid responses, password clearing and successful recovery with a fresh login. Screenshots captured. Next verify hosted workflows. Physical device and provider evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/589a7576873ddd77a7579d293a4d7d45a951fdd0) passed [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50219057307), [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50219057235), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50219057240). All seven launch gates OPEN.

### Discard Smart Import responses after session expiry

An expired preview kept the dashboard open. Check the current file and session after parsing, matching, previews, approval and batch recovery. Clear the expired session before displaying late data or advancing the batch. Intercepted Chromium confirmed the file, rows and approval controls cleared without replaying requests at 320, 390, 768 and 1280 px. Full Premium dashboard test passed at 390 px. Screenshots captured. Next verify hosted workflows. Physical device and provider evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/75b53fafbfb06ef77f6ef63bc89de10e95e69fb1) passed [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50220201601), [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50220201558), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50220201565). All seven launch gates OPEN.

### Pause Smart Import recovery between batches while offline

A 501-row synthetic recovery attempted the second lookup after the browser went offline. Stop before each request and retain the 250 confirmed rows. Verified no new request on offline retry or reconnect, explicit retry skips the confirmed batch and expiry on the second lookup prevents the third. Intercepted Chromium passed at 320, 390, 768 and 1280 px. Full Premium dashboard passed at 390 px. Screenshots captured. Next verify hosted workflows. Physical device, provider and production capacity evidence still outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8f0790b486cd761fbedb85b8aa096544c0acbf9e) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50221555364), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50221555412), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50221555277). All seven launch gates OPEN.

### Verify Smart Import file replacement during batch recovery

Replace a 501-row file with one differently mapped row under the same name. Hold the first successful receipt or the second lookup conflict until the new preview is ready. Chromium at 320, 390, 768 and 1280 px retained only the replacement row, zero confirmed rows and its approval control. No later batch read or approval was sent. Existing application behaviour passed without changes. Next check hosted regression coverage and review remaining launch evidence. Physical device and provider verification remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/1ee8f3f0f713e25986ae2f08c9630fd2d5d878e4) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50222708973), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50222708905), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50222708895). All seven launch gates OPEN.

### Check the complete 100 to 1,000 user load sequence offline

Retain single-stage review and add an ordered evidence check for 100, 500 and 1,000 concurrent users. Reject incomplete or repeated stages and changing thresholds. Stop at the first failed stage without reading later records. All 15 local synthetic tests passed. No load was generated and this does not establish capacity or approve any cloud activity. Next verify hosted readiness and review remaining independent evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/145447ed488778b42952e5134a59b1665110a429) passed [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50223715520). All seven launch gates OPEN.

### Compare synthetic recovery exports with the original customer and appointment records

Add a read-only comparison after the source checkpoint rehearsal. Validate the export digest and business, then compare all fields by record ID regardless of export order. Tests include swapped links to existing customers, substituted and duplicated IDs, missing records, stale revisions and changed appointment details. All 13 local recovery and migration tests passed. This does not perform a restore, grant writes or verify rollback. Next verify hosted checks and review rollback evidence. Physical devices, independent review and provider verification remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ac662c1a86876b2b226e1df373e68dbd5f965917) passed [Boustio integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50224439130). All seven launch gates OPEN.

### Compare rollback observations with the intended website and backend releases

Add an offline review for synthetic staging reports. Detect partial or unchanged rollbacks, stale health observations, missing schema compatibility and unrecorded values. A consistent report still requires independent verification and cannot authorize deployment. All 29 local inventory, pilot and handover tests passed. No runtime probe or rollback occurred. Next confirm hosted readiness. Independent recovery, provider and physical device evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/44bd96c8f5f5edde483742998806d12353616f5e) passed [Disabled staging backend package](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50224783556), [Boustio integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50224783413). All seven launch gates OPEN.

### Refresh the employee calendar on conflicts and verify booking receipts

An intercepted 409 after an Android-style revision change left the old visit selected. Refresh without resubmitting. Match successful receipts to the creation key, next reschedule revision or cancellation acknowledgement. Keep the original creation key after an unrelated receipt. Discard late replies after a business or day change. Chromium tests at 320, 390, 768 and 1280 px covered conflicts, mismatched receipts, legacy cancellations and a delayed conflict after switching business. All changes were intercepted. Screenshots captured. Next verify hosted workflows. Physical device and independent provider checks remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/f4f47f7ce5bac58aea25c0fb11243ad4ec575fbd) passed [Boustio integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50225881515). All seven launch gates OPEN.

### Clear stale reschedule selections when changing service or professional

The employee calendar kept the original appointment selected while showing another professional’s times. Clear selection and confirmation when switching and ignore delayed availability after service changes. Reject duplicate or invalid times and recover after a valid refresh. Reproduced the mismatch and passed intercepted Chromium tests at 320, 390, 768 and 1280 px. Screenshots captured. Next verify hosted checks. Physical device, provider and production capacity evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c494cf9be43e9216b0799c91fe2c1698ac8c8eca) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50226331628), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50226331597), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50226331688). All seven launch gates OPEN.

### Reject times for another business during customer rescheduling

Reproduced the customer preview offering another business’s times. Require matching business and unique valid times before enabling confirmation. Intercepted tests verified blocked submissions and recovery after a valid response at 320, 390, 768 and 1280 px. Captured responsive screenshots. Next check hosted results and booking flow consistency. Physical devices, live provider evidence and capacity sign-off remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8470ca816b3f4961261c05e6d6e2f65223f27ee6) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50227610450), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50227610401), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50227610456). All seven launch gates OPEN.

### Check the entire availability response again before booking

Reproduced a duplicate slot reaching the synthetic booking endpoint. Initial and final booking checks now share the same validation. Intercepted Chromium tests at 320, 390, 768 and 1280 px confirmed no submission for duplicate, malformed or withdrawn slots, and preserved session expiry and retry handling. Captured screenshots. Next verify hosted checks and compare Android availability handling. Device, provider and production capacity evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2da10cbcc8289919176b244a383365614f4e41e1) passed [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50228488069), [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50228488035), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50228488015). All seven launch gates OPEN.

### Validate Android reschedule dates and times before submission

Reproduced an incomplete reschedule reaching the isolated transport. Android now requires a real calendar date and a quarter-hour start, matching the shared backend. All 69 local JVM tests passed, including 14 invalid requests with zero sends followed by one corrected leap-day submission. Existing cancellation receipt and request-change tests still exercise the transport. Next verify hosted Android integration and review new booking request parity. Physical-device verification and independent launch evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4c014e36ed0a49c819d8c672e84eb98b719f2c41) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50229390032), [Boustio release backend verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50229390205), [Boustio release HTTP integration](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50229390067), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50229390120), [Disabled staging backend package](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50229390019), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50229390015). All seven launch gates OPEN.

### Validate service, professional and time before Android booking

Reproduced a missing service reaching the simulated transport. New bookings now validate service and staff identifiers and share calendar checks with rescheduling. All 70 local JVM tests passed. Sixteen malformed or incomplete requests produced zero sends before a corrected request succeeded once with its original key. Next verify hosted Android results and review recovery from interrupted confirmations. Physical Samsung testing and launch sign-off remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/453b81d5645c54515140e54de9022bb4b19427c6) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50230710678), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50230710750). All seven launch gates OPEN.

### Clear customer history on delayed session rejection after refresh

Reproduced a delayed 401 leaving refreshed appointments visible. Separate the signed-in session from the current view for history, summaries and changes. Intercepted Chromium verified history clearance, protection of a later login, expiry and visit summaries at 320, 390, 768 and 1280 px. Screenshots captured. Next verify hosted checks and employee session handling. Actual revocation and time-based account recovery still require independent evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c0388485c5bb688869d957dd20091f2ac4cab250) passed [Boustio Phase 60.1 isolated Samsung test APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50232307199), [Shared booking Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50232307142). All seven launch gates OPEN.

### Clear employee calendar on session rejection after switching business

Reproduced a delayed 401 leaving the employee calendar visible after switching businesses. Track the login separately for calendar, directory and appointment requests. Intercepted Chromium tests at 320, 390, 768 and 1280 px confirmed clearance of appointments and directory options and preservation of a subsequent login. Screenshots captured. Next verify hosted results and Android session handling. Live revocation and device evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/526dd6e6e4cec85a3af2b47e79fc8d9ed93cd13d) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50234614322), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50234614267), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50234614296). All seven launch gates OPEN.

### Clear Smart Import previews after a delayed session rejection

Reproduced a delayed approval rejection leaving a replacement file visible. Check the owner login before handling 401 responses across all eight Smart Import request paths. Intercepted Chromium at 320, 390, 768 and 1280 px verified clearance of the file and rows, preservation of a newer login and no duplicate approval. The full owner dashboard scenario also passed at 390 px. Screenshots captured. Next verify hosted checks and review owner dashboard recovery. Real session revocation and physical-device verification remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9b62f971a25174d152c716a22a1773658ae0dfc3) passed [Hosting emulator browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50235538429), [Boustio responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50235538256), [Hosting backend emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50235538307). All seven launch gates OPEN.

### Clear owner calendar, Shop and financial reports when the current login is rejected

A later calendar refresh, Shop reload or change of report dates could hide a delayed session rejection. The owner dashboard now clears private views when a rejection belongs to the current login, including after an attendance save. A subsequent login stays active. The full synthetic owner dashboard suite passed at 320, 390, 768 and 1280 px with all four pending fixes together. Screenshots captured. [Smart Import](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/bc1caffe2dfe62d6e159ac180a1c573aa659d561) passed [Boustio responsive dashboard 50249565851 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50249565851), [Hosting emulator browser verification 50249565898 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50249565898), [Hosting backend emulator verification 50249565814 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50249565814).

Next verify hosted dashboard and emulator checks. Actual session revocation, physical devices and independent review still need evidence. All seven launch gates OPEN. No deployment or live service changes.

### Preserve earlier capacity results when a measurement is malformed

A malformed latency or error-rate field could interrupt offline review of the 500-user stage. Validate numeric types before comparisons and return the failed field with earlier successful stages. All 16 local tests passed, including 20 malformed inputs. No cloud execution or production capacity claim. Next verify hosted readiness checks and review telemetry consistency. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/79c8c0ee52c757fadf47e7eeea64b2411995bf82) passed [Boustio responsive dashboard 50250803958 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50250803958), [Hosting backend emulator verification 50250804165 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50250804165), [Hosting emulator browser verification 50250803959 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50250803959). All seven launch gates OPEN.

### Reject fractional concurrent user counts in rehearsal telemetry

The offline stop check accepted a sample reporting half a user. Require whole user counts, while allowing zero during recovery and fractional timing and cost measurements. All 24 local readiness and capacity evidence tests passed. Next verify hosted readiness results and review the recovery evidence inventory. No load dispatched. Independent capacity evidence is outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/29fe07b20427c0eb954926291e4bd1a718099436) passed [Boustio integration readiness 50260240590 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50260240590). All seven launch gates OPEN.

### Preserve timestamp precision when reviewing rollback health checks

The offline reviewer accepted a health observation recorded just before rollback completion when both timestamps shared a millisecond. Compare remaining fractional digits after UTC conversion. All 34 local readiness, inventory and performance tests passed, including equivalent offsets and unequal precisions. Next verify hosted checks and review synthetic restore evidence. No deployment, rollback or real health probe. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8e350cc09f7f2a9443fba5e251d02b4bf9fc877a) passed [Boustio integration readiness 50260415580 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50260415580). All seven launch gates OPEN.

### Require recorded checkpoint values for synthetic recovery rehearsals

Reproduced an inherited checkpoint value incorrectly passing reconciliation. Require direct data fields for the checkpoint and current source before comparing versions, digests and counts. All 46 local migration, recovery, readiness and evidence tests passed. No restore or cutover writes. Next verify hosted checks and review remaining independent recovery requirements. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b65b76454b3272ca7cf7111e3fed2099370ec0b2) passed [Boustio integration readiness 50260590954 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50260590954). All seven launch gates OPEN.

### Check historical dates and durations in migration recovery

The synthetic rehearsal accepted impossible dates and invalid durations on completed and cancelled appointments. Validate both without reserving slots or imposing the active booking grid. All 47 local tests passed, including 16 malformed historical visits. No migration or restore writes. Next verify hosted checks and review website-to-Android reconciliation. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8efcec31f921d6c326143461066bbf162de376ed) passed [Disabled staging backend package 50260822992 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50260822992), [Boustio integration readiness 50260822981 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50260822981). All seven launch gates OPEN.

### Verify delayed website booking retries after an Android calendar move

Extend the isolated lost-response test to retry the original website request before and after the released time is reused. Require the replacement retry to return the same appointment and compare history with Android by ID, date, times, professional, service, revision and status. The runtime test compiled and 70 local JVM unit tests passed. Next confirm this scenario on hosted emulators. Physical Samsung and independent recovery evidence remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5813ddc0d12174f99f549c1e9532eb0ad660d638) passed [Boustio integration readiness 50270380180 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50270380180), [Disabled staging backend package 50270380234 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50270380234). All seven launch gates OPEN.

### Verify customer cancellation while Android awaits a reschedule reply

Add an isolated race test that loses the move reply after website cancellation. Require stale rescheduling to fail, then reconcile both clients and emulator storage against one cancelled revision and one replacement. Kotlin compilation, 70 local JVM tests and Node syntax passed. The new runtime assertions require hosted emulators. Next verify the storage log and device job. No physical acceptance or live integration inferred. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/32f713dc1f82f54f36ef4dab131bc5e03710a66e) passed [Shared booking Android verification 50271630797 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50271630797). All seven launch gates OPEN.

### Verify Premium invoice recovery after reopening 1,000 isolated ledgers

All 73 local commercial tests passed. The sequential SQLite rehearsal reopens every synthetic ledger after failure and again after recovery. A second handle rejects a different subscriber and recognises a duplicate payment. Replaying the original failure leaves one £24.99 recovery and no Connect receipts. No provider calls, production capacity evidence or cloud load. Next confirm hosted results and review interrupted recovery with competing deliveries. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/bfb9426c847c668cf29c90b17f37fb8b7dd25ee6) passed [Shared staging readiness verification 50274346457 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50274346457), [Shared booking Android verification 50274346427 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50274346427), [Hosting backend emulator verification 50274346452 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50274346452). All seven launch gates OPEN.

### Reconcile competing Premium recovery deliveries on separate SQLite connections

Four workers submit three matching paid events and a replay of the failure for one synthetic invoice. Require one recovery, three duplicate results, no open failure and no Connect receipt after reopening. All 74 local payment tests passed. This exercises local contention only. Next confirm hosted checks and review pending renewal reconciliation. Provider sandbox, physical devices and production capacity remain unverified. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9e98ff63ad628ce2efed95b41506b6cc2ea7b5d5) passed [Boustio payment contracts 50279979643 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50279979643). All seven launch gates OPEN.

### Preserve the earliest Premium invoice event across sparse retries

Reproduced acceptance of a recovery invoice supposedly created after an earlier failed collection. Preserve the earliest recorded event time across out-of-order deliveries. Reject creation or finalisation after that event without consuming the corrected retry. All 75 local payment tests passed, including reopening and competing workers. Next verify hosted checks and the isolated emulator ledger. No live billing or provider calls. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/403e62b4d00fc6c8d5db1a71b58dce0266f78945) passed [Boustio payment contracts 50280250026 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50280250026). All seven launch gates OPEN.

### Verify Premium recovery chronology in the Firestore emulator

Exercise an earlier failed collection without finalisation details. A later inconsistent paid delivery must leave the ledger unchanged before a corrected same-ID retry. Local syntax and in-memory ledger checks passed. Next confirm hosted emulator results. No provider contact or live billing. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4c3d850abbddb70df04bd07d6078df230a77e95f) passed [Boustio payment contracts 50280617170 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50280617170). All seven launch gates OPEN.

### Bound undated Premium invoice retries by verified delivery time

Reproduced a missing event date allowing invoice creation after the first signed failure. Use the authenticated signing time as an upper bound when the event date is absent. Reopening, rejecting the impossible correction and replaying a valid recovery passed in 76 local tests. The Firestore regression and Android emulator passed on the previous revision. Next verify CI and review interrupted recovery reconciliation. Provider sandbox and physical device results remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0d84fae1aeaeb4a2557d903c2869cf148a1c10e5) passed [Shared staging readiness verification 50280989547 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50280989547), [Hosting backend emulator verification 50280989558 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50280989558), [Shared booking Android verification 50280989549 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50280989549). All seven launch gates OPEN.

### Reconcile Firebase audit restoration with owner evidence

Updated the [Firebase case record](firebase-case-10480510.md) with the closed monitoring window and a review using existing records only. Checked the 98-second gap and restoration within 72 hours. Signing attribution, costs and runtime isolation remain unverified. Next review interrupted renewal recovery in isolation. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8e926739a552d3d2face02efbfd6a393726cb5be) passed [Boustio payment contracts 50283435293 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50283435293). All seven launch gates OPEN.

### Verify interrupted Premium recovery across SQLite commit boundaries

All 77 synthetic payment tests passed locally. Exiting the writer before commit preserves the previous failure. Exiting after commit before acknowledging delivery leaves exactly one £24.99 recovery, no duplicate revenue, no Connect revenue and the following invoice pending. Next verify CI and examine renewal ordering after a restart. Provider sandbox and physical device checks remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d017a6bd903519d3b3887ecaba4787589336f789) updated documentation only and had no push workflow. [Prior payment checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50283435293) passed. All seven launch gates OPEN.

### Preserve Premium retry chronology after delayed failure delivery

Reproduced an invoice apparently created after its scheduled retry when the failure arrived late. Retain the earliest signed retry schedule separately from the current plan. Reject contradictory dates after reopening and accept corrected same-ID retries. All 78 payment tests and the in-memory ledger check passed locally. Next verify hosted tests and check interruption during refund reconciliation. No provider calls or entitlement changes. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e34395a22de3f64f9943030b3b5a0268aeb3803c) passed [Boustio payment contracts 50289176248 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50289176248). All seven launch gates OPEN.

### Verify partial refund settlement across interrupted writes

Reused the child-process interruption check on a synthetic Connect refund. Before commit the £5 reservation survives and prevents another refund. After commit a lost response and replay leave £19.99 net before fees on a £24.99 sale. Billing remains separate. All 79 tests passed locally. Next confirm CI and review owner evidence for website-to-Android recovery. No live services or payment activity. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2439a40c34459419a15a3bb5aaf9acd537e4b210) passed [Boustio payment contracts 50289421472 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50289421472). All seven launch gates OPEN.

### Reconcile a lost Android booking receipt after website rescheduling

Added a synthetic Android disconnect after creation, a website move and reuse of the original slot. Require zero extra offline sends, a conflict on explicit stale replay and two matching appointments in the calendar, customer history and emulator storage. Kotlin compilation, 70 local JVM tests and JavaScript syntax passed. Next check the hosted runtime and device jobs. Physical Samsung verification remains outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ca0251a18a21e6094a326797788c3b7a9f6a442e) passed [Boustio payment contracts 50289664798 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50289664798). All seven launch gates OPEN.

### Recover Smart Import approval and undo from Android history before retry

Discard both successful replies and read the ledger before replaying either operation. Check offline clearing after a business switch, one approval with stable time after retry, and removal of undo eligibility. Compilation and 70 local JVM tests passed. Next verify the hosted emulator receipts. A physical handset check remains outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d1841d6b3b2a4da3ad9029efbdc69b4413916fff) passed [Shared staging readiness verification 50293518329 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50293518329), [Hosting backend emulator verification 50293518193 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50293518193), [Shared booking Android verification 50293518303 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50293518303). All seven launch gates OPEN.

### Verify read-only Shop recovery after competing owner decisions

Compare buyer history and both original basket lookups after simultaneous cancellation and fulfilment decisions. Reject the losing basket and require unchanged order and stock document versions before any replay. Syntax and the local 1,000-order cancellation rehearsal passed. Hosted transaction verification pending. Next check device and emulator results and review isolated Shop return recovery. No live orders or payments. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/25e77a9d7a6a3c62d14a99d9268339cd046f3c6f) passed [Shared booking Android verification 50295810970 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50295810970). All seven launch gates OPEN.

### Check Shop fulfilment dates before accepting return evidence

A regression reproduced a request preceding fulfilment despite matching audit copies. Validate recorded milestones in order through the request, allowing equal timestamps and omitted legacy milestones. The three focused synthetic tests passed after the fix, including basket matching and subscription expiry. Next verify emulator results and check refund reporting against the same timeline. No live refunds or stock writes. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/868c864c041bb7ad88eec459abbdfdf511729f7b) passed [Shared staging readiness verification 50298461496 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50298461496), [Hosting backend emulator verification 50298461699 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50298461699), [Shared booking Android verification 50298461543 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50298461543). All seven launch gates OPEN.

### Exclude contradictory Shop return dates from financial reporting

Reproduced a pre-fulfilment return counting as recovered stock. Bound requests, reviews, restocks and refund events by the report time. Preserve independently verified settlement net and keep valid stock recovery separate from inconsistent refund evidence. Three focused return, margin and comparison tests passed locally. Next verify hosted checks and review stock performance against return records. No provider activity. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ac64c26684e8e9c1a0ca55543ea137b6249a3cb5) passed [Shared staging readiness verification 50300995112 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50300995112), [Hosting backend emulator verification 50300995140 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50300995140), [Shared booking Android verification 50300995207 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50300995207). All seven launch gates OPEN.

### Align Shop stock performance with recorded return quantities and dates

Reproduced a dashboard deducting one returned unit despite a pre-fulfilment request. Check recorded return dates, basket quantities and amounts before adjusting units sold, independently of refund status. Three local synthetic tests passed, including cross-report comparisons and legacy stock snapshots. Next verify hosted checks and review remaining owner evidence for launch readiness. No stock records changed. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a79da79c145df6fc46ddf06fb4cf0eb9fcd95aee) passed [Shared staging readiness verification 50303629507 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50303629507), [Hosting backend emulator verification 50303629695 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50303629695), [Shared booking Android verification 50303629928 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50303629928). All seven launch gates OPEN.

### Separate owner observations from independent launch evidence

Added a [Samsung owner review](phase78-8-review-handover.md#samsung-owner-review) using existing records only. Matched five successful jobs to their workflow runs and revisions and checked all fourteen audit entries. No owner acceptance or release sign-off recorded. Next inspect the isolated restore and rollback evidence gaps. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e4bcc7da6a9c5263a47ce9e44e483a4c1ec9baf4) passed [Hosting backend emulator verification 50306339411 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50306339411), [Shared staging readiness verification 50306339406 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50306339406), [Shared booking Android verification 50306339429 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50306339429). All seven launch gates OPEN.

### Compare additional backup fields during isolated recovery

Two failing checks showed a missing, extra or changed collection could pass reconciliation. Compare all remaining fields while retaining order-independent appointment and customer checks. All 16 migration and recovery tests passed locally. This read-only rehearsal grants no write authority. Next check CI and examine rollback evidence. A real isolated restore remains outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7d173eda4f995d8ef21e7f8368719d1910c11fcb) updated documentation only and had no push workflow. All seven launch gates OPEN.

### Reject invisible differences in rollback release identifiers

A synthetic rollback with a formatting-only change reached review. Reject whitespace, control and format characters in both components instead of accepting ambiguous identifiers. All 31 local evidence and pilot tests passed. No deployment or independent approval. Next review the outstanding monitoring and emergency stop evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c352db74c09800c85784c960b53c087ea4ef13ff) passed [Boustio integration readiness 50309059767 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50309059767), [Disabled staging backend package 50309059794 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50309059794). All seven launch gates OPEN.

### Reconcile emergency stop observations with individual worker exits

The offline reviewStop helper compares workersAtStop with unique stopped exits from the same run between stopRequestedAt and observedAt. Both activeWorkers and inFlightRequests must be zero. It never dispatches workloads or authorises cloud operations. All 32 local checks passed, including a synthetic 1,000-record comparison and a missing exit masked by a duplicate. Actual cancellation, monitoring and independent verification remain outstanding. Next review performance reporting against recorded stop evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c0eca63ddb509c1355c8a1543d18a651e8fbee0d) passed [Boustio integration readiness 50310156592 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50310156592). All seven launch gates OPEN.

### Check attached stop records before accepting a performance stage

Reproduced a stop flag overriding contradictory worker records. When stopEvidence is attached, require a matching recorded runId and complete exit and idle evidence. Halt at an invalid stage without losing prior results. All 49 local tests passed. Summary-only fixtures remain non-authorizing. No load dispatched, real stop evidence outstanding. Next inspect the isolated capacity rehearsal against the published metrics. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ca77f5118e733d055c85d3f773fb3573fb451bb5) passed [Boustio integration readiness 50310573602 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50310573602). All seven launch gates OPEN.

### Measure Shop batch completion alongside individual request latency

Record each completion from the start of the 1,000-session batch, including time waiting for earlier waves of 100. Keep per-request latency and the actual peak separate. Nine focused local tests passed, including a controlled clock with 20 ms per wave and 200 ms total. These are fixture values. Next inspect hosted emulator measurements, including any failed requests. Production capacity remains unverified. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/614450aacc3a2a645a4fb7e705c454b4443bf9f6) passed [Boustio integration readiness 50310927969 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50310927969). All seven launch gates OPEN.

### Trace slow Shop reads separately in each 100-client wave

Previous emulator job 155190288897 measured 11,944.9 ms p95 in the second unpaged wave. Paged runs measured 669.67 and 558.95 ms request p95 but 6,104.06 and 5,436.66 ms p95 from batch start. Capture phase means for the same slow five reads in each unpaged group without changing request counts. Nine focused tests passed locally. Next inspect hosted timing samples. No staging load or production capacity claim. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6d9b65ff437a8804d5585a0b5f6422a045f7cf9a) passed [Shared staging readiness verification 50311393820 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50311393820), [Hosting backend emulator verification 50311393772 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50311393772), [Shared booking Android verification 50311394010 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50311394010). All seven launch gates OPEN.

### Compare Shop emulator routes with the same early shoppers

The previous second wave reached 10,484.52 ms p95. Its slowest five averaged 10,502.99 ms between dispatch and handler entry. Add two initial 100-client waves with 50 reads per route, crossing each customer over once. Keep existing reads and receipt checks. Later timings now include extra warm-up. All ten focused tests passed locally. Next inspect hosted route timings without inferring cloud performance. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4b9af2a1127fb5e07649a17e207d3dd0e4c8d7b2) passed [Shared staging readiness verification 50314425591 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50314425591), [Hosting backend emulator verification 50314425712 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50314425712), [Shared booking Android verification 50314425399 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50314425399). All seven launch gates OPEN.

### Show aggregate Shop emulator timings in the Actions summary

The previous backend job passed but its log could not be retrieved, so the route comparison remains unverified. Add a mobile-readable table with validated numeric timings for the two crossover waves and ten sustained groups. No additional load or identities. All 11 focused tests passed locally. Next check the backend run and resume recovery work. Synthetic data only. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/369e2f3d0b0f2f198c8cebb8a1941202c36a1bcf) passed [Shared staging readiness verification 50317214820 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50317214820), [Hosting backend emulator verification 50317215001 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50317215001), [Shared booking Android verification 50317214884 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50317214884). All seven launch gates OPEN.

### Check Android booking recovery after website cancellation and same-slot rebooking

Lose the Android create reply, then cancel and replace the visit on the website for the same person and time. Check both IDs, states and revisions before and after an explicit replay that must return 410. Verify emulator storage independently. Kotlin compiled, 70 local JVM tests passed and the JavaScript syntax check passed. Next verify the synthetic runtime. Physical device evidence and Shop timing values remain outstanding. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b823452a77df5950116bf51a48fb55a41f6f233f) passed [Shared staging readiness verification 50320451582 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50320451582), [Hosting backend emulator verification 50320451622 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50320451622), [Shared booking Android verification 50320451661 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50320451661). All seven launch gates OPEN.

### Check the recovered Android diary across customers and pin Samsung review evidence

The customer-only comparison could miss an overlapping visit for a different customer. Check all active visits for the fixture professional on the recovered day, retaining the exact customer checks. JavaScript syntax and synthetic overlap, adjacent, cancelled, other staff, malformed and reversed interval checks passed locally. Matched three Samsung review links to successful jobs on the same revision. Next verify the new native runtime marker. No handset test or independent sign-off. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/052a90bc1542a04448063f243f5a03c33cdf7ada) passed [Hosting backend emulator verification 50323268875 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50323268875), [Shared staging readiness verification 50323268566 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50323268566), [Shared booking Android verification 50323268549 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50323268549). All seven launch gates OPEN.

### Verify Smart Import undo interruption across two diary days

Interrupt an isolated transaction after staging both days of deletions and receipt changes. Compare appointments, contacts, day revisions, session and recovery pointer before retry. Each day must advance once and a repeated undo must leave the committed snapshot unchanged. JavaScript syntax and the local synthetic transaction exercise passed. Next verify Firestore emulator rollback and the runtime marker. No live data or handset evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2ab12abb4ddca0b5a6634ae591dc5acc7ccd684c) passed [Shared staging readiness verification 50326142359 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50326142359), [Hosting backend emulator verification 50326142460 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50326142460), [Shared booking Android verification 50326142361 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50326142361). All seven launch gates OPEN.

### Protect an edited Smart Import batch during interrupted undo recovery

Run a second isolated two-day import and abort undo before commit. Use the owner reschedule handler to move one visit onto the other day. Verify both booking revisions advance, then require two 409 responses with all visits, contacts, day revisions and recovery records intact. JavaScript syntax and both local synthetic scenarios passed against branch-matched handlers. Next verify both emulator results. No live data or physical device evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/52e26e14c68675d7f6588a7285b444dc56a6e88a) passed [Shared staging readiness verification 50329352015 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50329352015), [Hosting backend emulator verification 50329352158 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50329352158), [Shared booking Android verification 50329352120 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50329352120). All seven launch gates OPEN.

### Verify Smart Import undo order when batches share a customer

After an interrupted undo, a second file uses the same email in uppercase. A different name must yield no approval token. A matching name must reuse the contact. The original undo must conflict until the later visit is removed. Check recovery and repeated undo against stored snapshots. JavaScript syntax and all three local synthetic recovery scenarios passed. Next verify the emulator logs. No live records involved. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/eb6f03f34f93f818d6cb4d317d32210257b4a9f4) passed [Shared staging readiness verification 50332002536 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50332002536), [Hosting backend emulator verification 50332002501 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50332002501), [Shared booking Android verification 50332002473 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50332002473). All seven launch gates OPEN.

### Verify cancelled Shop orders stay out of cash receipts and sales totals

Check zero sales after a lost cancellation reply and one £19.50 sale after an identical basket is fulfilled. Reject cash entry for the cancelled source twice. Check reporting, period comparison, product analytics and absence of a receipt, audit entry or settlement for that order. Kotlin compiled and JavaScript syntax, 70 JVM tests and three focused financial tests passed locally. Next confirm the Android emulator run. Synthetic records only. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/eda2a53075926cabda3911c8560c5854e8728c6c) passed [Shared staging readiness verification 50334631574 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50334631574), [Hosting backend emulator verification 50334631714 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50334631714), [Shared booking Android verification 50334631770 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50334631770). All seven launch gates OPEN.

### Reconcile a Shop receipt correction after a partial stock return

Discard replies to the cash void and bank replacement. Reopen the original source and reject a £9.75 replacement on the £19.50 sale. Check offline clearing, stale retries, retained stock, missing provider settlement and three audit entries. Kotlin compilation, JavaScript syntax, 70 JVM tests, three financial tests and a local audit fixture with four invalid variants passed. Next verify the Android emulator and stored history. Manual practice receipts only. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a7c63f1f8687780ec30a18e14e39adc898fa2cd9) passed [Shared staging readiness verification 50337555812 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50337555812), [Hosting backend emulator verification 50337555732 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50337555732), [Shared booking Android verification 50337555804 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50337555804). All seven launch gates OPEN.

### Verify Premium invoice retries with fresh signatures after a restart

Reopen SQLite after advancing the synthetic clock by a day. Reject expired signatures and changed invoice IDs, deduplicate freshly signed retries and recover two invoices for £49.98 exactly once. Connect totals stay unchanged. Two child-process tests timed out in the sandbox and passed unchanged outside it. All 80 isolated payment tests passed together. Next verify hosted payment contracts. No authentic provider delivery or entitlement activation. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d8102833c5064633ab6ab491c5cc09e745baff11) passed [Shared staging readiness verification 50340392441 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50340392441), [Hosting backend emulator verification 50340392317 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50340392317), [Shared booking Android verification 50340392287 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50340392287). All seven launch gates OPEN.

### Check Shop statement recovery after successive partial refunds

Interrupt a synthetic statement before and after SQLite commit. A stale £5 refund total cannot consume the replacement event ID. After £7.50 cumulative refunds and 57p fees the £24.99 sale reconciles to £16.92 once, including after older deliveries replay. Premium totals stay unchanged. All 81 local payment tests passed. Next verify hosted contracts. No Stripe calls or live settlement evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b7978d9e78085cf5b4b95994ffa5d48de6ba5a69) passed [Boustio payment contracts 50343294632 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50343294632). All seven launch gates OPEN.

### Reconcile equal Shop and appointment refunds delivered out of order

Extended combined settlement coverage with two £2.50 adjustments sharing an operation name. Reject mixed references without consuming the event. Keep the combined total unavailable until both refreshed statements arrive and preserve £12.20 for appointments and £16.89 for Shop after replay. All 81 local payment tests passed. Next verify hosted contracts. Synthetic evidence only. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/fd59eb734c6b251492a0ff3a7ea9a4b836850f82) passed [Boustio payment contracts 50343834268 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50343834268). All seven launch gates OPEN.

### Reject incomplete or ambiguous Firebase review responses

Reproduced seven incorrect outcomes with a mocked HTTP reader. Reject duplicate fields at any depth, oversized responses, non-object roots, nonstandard constants and excessive nesting. Keep a complete 8 MiB page valid. All 25 offline review tests passed. Next check hosted verification. No network calls by the tests, IAM edits, audit monitoring changes or new SignBlob evidence. Owner observations remain separate from independent review. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4d6b8052ba3e5df40b585793000b1bab8df4c30c) passed [Boustio payment contracts 50344303880 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50344303880). All seven launch gates OPEN.

### Keep incomplete IAM policy and hierarchy evidence unverified

Reproduced nine cases covering malformed deny pagination, incomplete policies, invalid etags and inconsistent ancestry. Keep partial observations, reject incomplete coverage and retain review requirements for nonempty page tokens. All 26 offline IAM tests passed. Next verify hosted prerequisites. No cloud queries, permission changes or new audit evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2222ea612df65f112f17c693facbdabf1b10c1b8) passed [Staging booking writer verification 50344760292 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50344760292), [Boustio integration readiness 50344760340 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50344760340). All seven launch gates OPEN.

### Reject duplicate fields in synthetic backup and recovery exports

Reproduced a false recovery match when a later customers field masked an earlier collection. Check decoded names within each object, including escaped names. Suppress malformed record contents in errors. All 18 local recovery and migration tests passed, including the 5,000,000-byte boundary. Next verify hosted readiness. Read-only rehearsal with synthetic data grants no restore or cutover approval. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ee00ad673973d867f1a64a768c9ecfeaffe247f2) passed [Boustio integration readiness 50345244948 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50345244948), [Staging booking writer verification 50345244974 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50345244974). All seven launch gates OPEN.

### Reject numeric precision loss in synthetic backup rehearsals

Reproduced a false export match when distinct decimals rounded to the same value. Validate numeric tokens before comparing snapshots. Reject unsafe numeric integers, overflow, underflow and changed decimal values while accepting equivalent notation and large string IDs. All 19 local migration and recovery tests and a 100,000-value synthetic currency check passed. Next verify hosted readiness. Read-only rehearsal only. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a1a71981d0768b4009cb90c818060fc575cff9f2) passed [Boustio integration readiness 50345739130 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50345739130), [Disabled staging backend package 50345739174 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50345739174). All seven launch gates OPEN.

### Verify Android booking recovery across account changes and sign-out

Switch to a second onboarded synthetic business after the first booking commits and sign out before consuming the cancellation reply. Refuse stale submissions, require only two sends and compare original calendar and customer history with emulator storage. Verify the second diary stays empty. Kotlin compilation, JavaScript syntax and 70 JVM tests passed locally. Next check native runtime results. No physical handset evidence. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4f0c252b2cbea713f97487630192fcb5a0542d59) passed [Boustio integration readiness 50347571598 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50347571598), [Disabled staging backend package 50347571537 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50347571537). All seven launch gates OPEN.

### Verify delayed Android calendar replies after a website edit during sign-out

Hold a 14:00 calendar response while the website moves the appointment to 15:00. Reopen the same Android session and require exactly one published response at revision 1. Check website history and isolated storage. Kotlin compilation, JavaScript syntax and 70 local JVM tests passed. Next verify the native runtime. Physical Samsung verification remains separate. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ef075880b089b7c279dad9e790c3ef07e81b8314) passed [Shared staging readiness verification 50349440238 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50349440238), [Hosting backend emulator verification 50349440366 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50349440366), [Shared booking Android verification 50349440364 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50349440364). All seven launch gates OPEN.

### Apply quota and live-feature safeguards to performance evidence

Reproduced an offline ramp accepting contradictory telemetry. Reject reported live features and invalid or excessive quota pressure using the load monitor’s existing 80% cutoff. Keep earlier results when a stage fails and leave summary-only fixtures non-authorizing. All 38 offline readiness, gate and performance tests passed. Next verify hosted checks. No cloud load, expenditure or proof of 1,000-user production capacity. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a1ea0e70dea51c898ee14627be93036a9e967a36) passed [Hosting backend emulator verification 50352402642 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50352402642), [Shared booking Android verification 50352402250 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50352402250), [Shared staging readiness verification 50352402235 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50352402235). All seven launch gates OPEN.

### Enforce reported spending and duration limits during offline performance review

Reproduced two false passes. Require paired readings and limits when supplied, reject equality or excess at the monitor stop boundary and require consistent limits across the 100, 500 and 1,000 user stages. Summary-only fixtures remain non-authorizing. All 40 local readiness tests passed. Next verify hosted readiness. No cloud work, spending or production capacity claims. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7d22a751ecf9fa727cd7d2930e24b66b19b02cc6) passed [Boustio integration readiness 50355029261 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50355029261). All seven launch gates OPEN.

### Check reported concurrency against observed peaks and load limits

When supplied, concurrencySamples contains simultaneous user counts per observation. Require the measured peak to match concurrentUsers and stay within any declared maxConcurrentUsers. Preserve the cap and sample coverage across stages. Ten waves of 100 cannot support a peak of 1,000. All 42 local tests passed. Summary-only fixtures still lack measured proof. Next verify hosted readiness. No cloud traffic or authorisation. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/f1a2661d9c1828620e881862138b87f9337dbc48) passed [Boustio integration readiness 50355334176 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50355334176). All seven launch gates OPEN.

### Reject malformed Unicode in backup recovery checks

A synthetic damaged name hashed identically to a literal replacement character and passed the previous integrity check. Reject isolated surrogate code units in raw input and escaped keys and values. Valid emoji, replacement characters and literal escape text remain valid. The regression failed before the fix and all 20 local recovery tests passed afterwards. Next verify hosted checks. No live restore or record access. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/41b21fab44cf0e1062218f9a363799f4b06f04e5) passed [Boustio integration readiness 50355773729 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50355773729). All seven launch gates OPEN.

### Keep Android transport failures private after uncertain booking submissions

In the isolated client, a transport exception after sending now requires calendar reconciliation without returning internal exception text. Regression tests check one send for booking, cancellation and rescheduling with permission, JSON and timeout failures. The new test failed before the fix and all 71 JVM tests passed afterwards. JavaScript harness syntax passed. Next verify hosted native and integration checks. Device verification remains separate. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/3ef5aec61794f0c9347b75404d8d74b85dabc1fb) passed [Boustio integration readiness 50356093705 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50356093705), [Disabled staging backend package 50356093692 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50356093692). All seven launch gates OPEN.

### Require packaged Android permission checks before isolated APK uploads

A synthetic shell reproduction continued past a forbidden permission under the previous inverted grep. Inspect aapt badging and permissions for one isolated APK before upload, keeping the separate network emulator and signing checks unchanged. Four local tests passed. Both workflows parsed and all three changed shell steps passed syntax checks. A mock aapt accepted a clean package and rejected tool failure, network access and multiple APKs. Next check both hosted builds. No physical device or live service was used. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0d2f126330a1416c65a24e6ca0b948c930b6492e) passed [Boustio Phase 60.1 isolated Samsung test APK 50357764839 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50357764839), [Shared booking Android verification 50357764945 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50357764945). All seven launch gates OPEN.

### Link Samsung owner checks to verified APK permission and booking results

Verified four linked job IDs against the same revision and checked the recovery, emulator and compiled permission log messages. All three isolated package checks succeeded. The disposable workflow passed four checks and integration readiness passed 101. The five numbered phone-browser steps require no installation. Physical handset evidence, upgrade preservation and independent review remain outstanding. Next verify documentation checks and continue isolated recovery work. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ba046a3982d0ed64ac87bab07f384e833d7cc9ac) passed [Boustio integration readiness 50360712290 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50360712290), [Boustio Phase 60.1 isolated Samsung test APK 50360712366 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50360712366), [Shared booking Android verification 50360712407 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50360712407). All seven launch gates OPEN.

### Preserve Smart Import recovery when a note contains broken Unicode

A synthetic note that changed on UTF-8 conversion previously returned a successful preview. Reject unpaired surrogates before preview, approval and receipt lookup, and apply the same check to stored practice contacts. The new case failed before the fix. All 11 local import tests passed afterwards, including unchanged write counts on malformed requests and recovery of the original emoji preview. Next verify hosted emulator jobs. No customer data or live connections used. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d9e1a92ca6f855862d121e1c25f65628f89a8b31) passed [Boustio integration readiness 50363496380 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50363496380), [Boustio Phase 60.1 isolated Samsung test APK 50363496480 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50363496480). All seven launch gates OPEN.

### Bind isolated Shop receipt recovery to the original shop and order

Copying an identical synthetic basket under another checkout key previously returned HTTP 200. New orders retain a private hash of the shop and order ID. Shop lookup, replay, history, stock and return handling reject mismatches. Older orders without the field retain existing checks and lack this additional evidence. Nine local Shop tests passed after reproducing the failure, including 1,000 synthetic checkout, cancellation and replay cases. No extra stock deduction or writes during recovery. Next verify hosted workflows and check settlement handling separately. No live orders, payments or migration. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/bc0753a26b5b803ea89468d934a20b39c4c7e53d) passed [Shared staging readiness verification 50364310914 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50364310914), [Hosting backend emulator verification 50364310717 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50364310717), [Shared booking Android verification 50364310705 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50364310705). All seven launch gates OPEN.

### Reject copied Shop orders before settlement and manual payment matching

Synthetic mismatches previously reached the simulator, matched a payout and accepted a manual receipt. Apply the Shop checkout identity check before reconciliation and simulated refunds, omit mismatched payment choices and withhold inconsistent reports. Legacy orders retain their previous checks. Ten local finance and recovery tests and nine Shop checks passed with one shared case. Five JavaScript syntax checks passed. Next verify hosted workflows and review settlement evidence timing. No live services or payment activity. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5b5014729785c5c90a67d488c30f181b443952ef) passed [Shared staging readiness verification 50369633030 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50369633030), [Hosting backend emulator verification 50369633004 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50369633004), [Shared booking Android verification 50369633032 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50369633032). All seven launch gates OPEN.

### Preserve Shop settlement evidence across clock rollback and access expiry

The synthetic settlement read accepted a subscription that expired during the last lookup. Recheck before saving and abort owner transactions that cross expiry. Reject checks before fulfilment or an existing newer check. A retry at the same timestamp keeps the original evidence without writing again. The new regression failed before the fix and all 20 local finance, appointment and refund checks passed afterwards. Next verify hosted checks and inspect appointment evidence timestamps. No live payment activity. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7138dcc0462b8b7dfd494abe6d12db35d3110f57) passed [Shared staging readiness verification 50373127786 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50373127786), [Hosting backend emulator verification 50373127655 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50373127655), [Shared booking Android verification 50373127690 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50373127690). All seven launch gates OPEN.

### Protect appointment review timestamps and receipt access during slow reads

Two synthetic regressions reproduced a later review being overwritten after clock rollback and a customer receipt returning after subscription expiry. Recheck before saving a review and after attendance reads. Receipt display, tip selection and retry use the same decision time. Preserve repair of invalid timestamps and unchanged retry evidence. All 21 local finance, receipt and recovery tests passed after the fixes. Next verify hosted workflows and assess delayed attendance decisions. No live payments, customer access or deployment. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/be51e47b3aa99b8d488ba465da32be564cc10876) passed [Shared staging readiness verification 50375650704 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50375650704), [Hosting backend emulator verification 50375650750 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50375650750), [Shared booking Android verification 50375650724 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50375650724). All seven launch gates OPEN.

### Use the same monotonic host clock for Shop emulator latency measurements

The [first backend job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50378220037/job/155423038855) passed both appointment checks but rejected one impossible interval at 100 simultaneous reads. The rerun passed without changes. Separate process epoch estimates can skew short intervals. Use the shared Linux monotonic clock for send, dispatch, handler, headers and body measurements. Preserve timing thresholds, request counts and strict rejection of impossible ordering. Nine local timing checks and 1,000 ordered samples across four local processes passed. Next verify hosted capacity regression. No production load or capacity claim. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b4451e967061cd2c5328bd1fdf9ff4bb0e777f8f) passed [Shared staging readiness verification 50378220072 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50378220072), [Shared booking Android verification 50378220115 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50378220115), [Hosting backend emulator verification 50378220037 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50378220037). All seven launch gates OPEN.

### Recheck synthetic booking session expiry during transaction retries and receipt recovery

G2 and G5 remain OPEN. Three synthetic tests returned 200 after expiry before the fix. Recheck the verified session deadline on transaction entry, after reads, before staging writes and before returning. An expired reply after commit withholds the receipt. The same request ID recovers one booking under a renewed session. All 50 local booking, calendar and recovery checks passed. Independent staging expiry, revocation and concurrency evidence remain outstanding. Next verify the isolated workflows and prepare the seven-gate review pack. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6fd2245929d31ead70a89a685323b2a43544d2da) passed [Shared staging readiness verification 50381707905 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50381707905), [Hosting backend emulator verification 50381707974 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50381707974), [Shared booking Android verification 50381708112 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50381708112). All seven launch gates OPEN.

### Organise seven launch decisions and fourteen audit checks for qualified review

Use the Phase 78.8 handover for the owner checklist and outstanding independent evidence. The application baseline passed 50 booking and calendar, 101 readiness and 27 additional isolated checks. The new checklist coverage test raises the readiness group to 102. The proposed next step is independent effective IAM and session review against an agreed revision. No paid reviewer, real staging test, deployment or gate approval is authorised. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4d23fd60b51db3242e8d3cb31d804f0aff26eab2) passed [Staging booking writer preparation 50386787822 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50386787822), [Disabled staging backend package 50386787819 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50386787819). All seven launch gates OPEN.

### Publish a seven-gate owner checklist and verify booking recovery after renewed sign-in

Use the [Samsung owner review](BOUSTIO-OWNER-REVIEW.md) without engaging a reviewer or spending money. The integrated workflow requires named positive checks, complete totals and no skips before publishing a revision-specific summary. The previous local 50-test booking count omitted eight form tests due to an absent local dependency. The hosted baseline ran 58. The new combined retry check verifies 401 then 200, one appointment and no further writes. All 189 isolated tests passed locally including 59 booking, 103 readiness and 27 additional checks. Missing and duplicate result checks passed. Next verify hosted logs. Owner evidence does not satisfy outstanding independent decisions or grant activation. Previous [commit](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/37d33d2c31c8fee5a4b236f08c618fb789351ae0) passed [Boustio integration readiness 50387953660 success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50387953660). All seven launch gates OPEN.

### 19 December 2026 · Owner-led evidence review

[Gate-by-gate findings](BOUSTIO-OWNER-EVIDENCE-9bf4ce8.md) for [9bf4ce8](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9bf4ce824e164ac08e6aa4231350d2351c23b8cc). Verified [189 hosted passes](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50389484205/job/155463276830), including all 17 named owner checks, plus successful [backend and SDK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50389483988) and [writer preparation](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50389484059) runs. Next record private owner observations and separate disposable-device recovery evidence. Independent requirements remain outstanding. G1–G7 OPEN. NO-GO.

### G5 · Booking edits during sign-in refresh

Reproduced an unconfirmed time change reaching the synthetic transport. The isolated form now compares all four selections after token refresh and requires another submit if any changed. The regression failed before the fix and all 12 submission checks passed locally afterwards. Offline Chromium at 360, 390, 768 and 1440 pixels sent zero requests for an edited time and called the synthetic handler once after explicit resubmission.

The [recovery](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50360712407/job/155361741380), [emulator](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50360712407/job/155361741491), [signed](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50360712407/job/155369239078) and [disposable](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50360712366/job/155361738827) logs contain the expected Phase 78.8 markers for ba046a3 only. Physical Samsung recovery and staged contention remain outstanding. G1–G7 OPEN. NO-GO.

### G5 · Correct invalid booking details before dispatch

The [previous revision](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/27f284b8bc4a0f35b12383544e2ff60973c16077) passed [190 hosted tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50463383052) and [Android emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50463383167). A new regression reproduced a locked form after local rejection with zero booking requests. The staging form now shares validation with the submission client before locking the fields. A lost response still locks the selection and preserves the original request ID.

Local verification passed 14 submission tests. Offline Chromium checks at 360, 390, 768 and 1440 pixels confirmed the default preview stayed disabled. In the synthetic fixture an unsupported date remained editable with zero calls and a corrected date reached the handler once. Physical device recovery and staged contention remain separate. G1–G7 OPEN. NO-GO.

### G7 · Check consistency of measured latency

All six workflows passed for [dd52ff7](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/dd52ff7c9a0740fe3d4c4a28295d5c3663e4dae4), including [192 offline tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50464586305) and [Android calendar recovery](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50464586355/job/155711640558).

Two new isolated regressions exposed inconsistent percentile ordering and dropped latency fields across load stages. The [performance review](phase78-7-performance.md) now checks both. All 24 local performance tests passed. No load was dispatched. The historical 500-user p95 remains unresolved. Next compare the existing emulator timing evidence with the proposed limits and identify missing measurements. G1–G7 OPEN. NO-GO.

### G7 · Booking burst measurement

[9091174](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/909117428e4ee4509bd309ac2c348d631b4fee43) passed [194 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50465181805/job/155713531764). Recovered [six historical measurements](phase78-7-performance.md#historical-emulator-timings-and-instrumentation). Both 500-user bursts exceeded the proposed target. Added bridge and receipt timings, separated outcomes and tightened the 100-user conflict check. Five files passed syntax checks and two synthetic metric regressions passed locally. Next verify same-revision emulator measurements within the isolated test budget. Historical workflows pin older branches. No cloud run or launch approval. G1–G7 OPEN.

### G5 and G7 · Read related booking locks in one transaction call

[678bd78](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/678bd78c5e986fec0793d114cf0747854b743c38) passed [196 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50465516764/job/155714683617). The emulator adapter now batches reads for multi-slot bookings. Two offline regressions and two emulator lifecycle tests passed locally. [Six controlled 100-client bursts](phase78-7-performance.md#local-comparison-of-booking-lock-reads) preserved all expected results. Median full-receipt p95 improved 11.6% but still exceeded one second. Investigate slow transaction attempts and the pair 2 p99 before increasing load. G1–G7 OPEN. NO-GO.

### G7 · Measure transaction attempts before changing retries

[264dfb5](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/264dfb5f59cada600f20aa6ef8d2b5f9f45b9083) passed [198 readiness tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50466069812) and [Android emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50466069828/job/155716395575). Four profiler tests passed locally. [Three 100-client bursts](phase78-7-performance.md#transaction-attempt-profile) recorded 300 transactions with zero callback retries. All missed the proposed full-receipt p95 limit. Keep retry behaviour unchanged. Next measure per-request timing across the HTTP boundary. G1–G7 OPEN.

### G7 · Match booking receipt times to server work

[4152984](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/41529846b7aab9f32d2d4d16b0896566d4296d28) passed [200 checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50466725391/job/155718419631). Five timing regressions passed locally. [Matched HTTP timings](phase78-7-performance.md#matched-http-timings) show a substantial delay before server arrival across three 100-client emulator bursts. Each preserved all expected booking outcomes. Next compare separate client and server processes before attributing cause. No increase in load or gate closure.

### G5 and G7 · Reduce same-slot contention in the local booking handler

[78f35d1](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/78f35d19fbacb42f2ba8281d1c38f83104208a86) passed [201 checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50467004981/job/155719286605). Twelve local 100-client bursts preserved expected outcomes. [Reused connections](phase78-7-performance.md#contention-on-existing-connections) showed 112 retried transactions before scheduling and none afterwards. Fresh-connection median p95 rose 3.2%. Three scheduling checks and three emulator tests passed, including reauthentication after waiting and independent-handler contention. Next investigate fresh connection delays separately. Keep larger bursts on hold. G1–G7 OPEN.

### G2 · Keep account actions closed after navigation

[Previous revision](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c2fbbc1d15e569629d2a281c7f37ff0f392bde68) passed [204 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50467691779/job/155721438543) and [Android integration](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50467691766/job/155721439173). A [fresh connection control](phase78-7-performance.md#fresh-connection-control) left G7 unresolved.

Three recovery regressions reproduced stale form or status restoration. The isolated page now clears the form on navigation and discards late results. Five local tests passed. Chromium with synthetic page lifecycle events and intercepted network requests passed at 360, 390, 768 and 1440 pixels. These checks do not demonstrate native handset behaviour. Next verify [customer account requirements](customer-account-launch-gates.md) for history clearance. Actual time-based expiry and explicit staging revocation remain outstanding. G1–G7 OPEN.

### G2 · Continue checking access during customer previews

[669bad2](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/669bad2b7f1bc3ec65c6d7e0f73769a684550d85) passed [209 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50468595792), [hosting](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50468595771), [responsive](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50468595753) and [backend browser checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50468595775). Two new regressions showed history polling stopped while a customer preview was open. Four isolated tests now pass, including delayed rejection after a session change and read recovery after a 503. Chromium checks with intercepted responses at 360, 390, 768 and 1440 pixels verified history clearance. Next check remaining [account evidence](customer-account-launch-gates.md) against supported isolated verification methods. G1–G7 OPEN. NO-GO.

### G3 · Verify Firestore client access and unchanged records

[7216941](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/721694196be9cef12bfcf689170fa814a6cdf652) passed [213 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50469377500), [backend browser](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50469377463), [hosting](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50469377479) and [responsive](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50469377486) workflows. Added [client rules evidence and owner checks](BOUSTIO-FIRESTORE-OWNER-CHECKS.md) with a branch-only emulator workflow. Four local cases plus the enclosing comparison passed. All nine synthetic records were unchanged after denied operations. Verify the hosted checksum and investigate remaining isolated coverage for the separate hosting rules. Published rules, server IAM and witnessed staging evidence remain outstanding. G1–G7 OPEN.

### G3 · Separate website and root rule checks

[8f8de52](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8f8de5237129cf9fc869f5c5f61057b9b9bf26e0) passed [five client rules checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50470290477/job/155729582652) and [213 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50470290478). The hosted root checksum matched the local file. Added [website-specific coverage](BOUSTIO-FIRESTORE-OWNER-CHECKS.md#website-emulator-rules) using a fresh emulator and the existing website rules. Four local tests passed, covering 75 denials and unchanged records. Next compare both hosted checksums and review the remaining backend evidence. No rules changed. All seven gates OPEN.

### G2 and G3 · Recheck identity before reporting an absent calendar

[27bb9d3](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/27bb9d3e16aef383cabe666c403aff6433efd55c) passed [both client rules suites](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50470469265/job/155730156583) and [213 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50470469269/job/155730156609). Both hosted rules checksums matched local evidence. Three new regressions reproduced missing final verification for an absent calendar. Both backend copies now apply [the same owner and expiry checks](BOUSTIO-FIRESTORE-OWNER-CHECKS.md#backend-calendar-session-checks) to absent and populated results. All 36 isolated calendar checks passed locally. Next verify hosted results and calendar consistency after rescheduling. G1–G7 OPEN.

### G5 · Validate appointment dates and rescheduled times

[8ae2475](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8ae247554e35510ba5c5c0f3e21de104f9eb46b5) passed all five workflows, including [three Android emulator tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50470740036/job/155731023710) and [booking through calendar reads](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50470740057/job/155731023529). Two regressions reproduced acceptance of impossible dates and invalid reschedules. Both backend copies now withhold inconsistent snapshots until dates and time ranges are valid. Corrected the end times in two synthetic reschedules. All 38 focused checks passed locally. Calendar changes now trigger the readiness workflow including the contract tests. Next verify the hosted results and review disabled messaging controls. G1–G7 OPEN. NO-GO.

### G6 · Keep disabled messaging predictable and validate identifiers before storage

[0f06549](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0f06549341191702bfb3616bac575fe6de85ea4d) passed all six workflows, including [223 readiness tests with zero skips](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50471931312/job/155734762986), [Android device emulation](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50471931339/job/155734763399) and [booking through Android calendar reads](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50471931309/job/155734763053). Physical handset verification remains outstanding.

Two isolated failures reproduced a null request throwing while disabled and non-string identifiers reaching the transactional adapter. Check disabled state first and require string IDs. All 18 focused checks passed locally including replay, quota recovery and image and voice limits. The [owner handover](phase78-8-review-handover.md#g6-owner-check-on-samsung) separates client rules evidence from in-memory checks. Messaging stays disabled. Next verify hosted results and review G4 provider evidence. G1–G7 OPEN. NO-GO.

### G4 · Identify Android App Check dependencies by variant

[d461150](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d4611500c1dbd381272985c95b0ba4dfc8171014) passed [227 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50473026138/job/155738194464), including the cases in the [13 messaging checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50473026135/job/155738195158). Both reported zero failures and skips.

Added a read-only Gradle dependency inventory for isolated debug, staging authentication debug and standard release. Four synthetic report tests passed locally. A debug provider in standard release fails the inventory. Provider absence remains a rollout gap. [Samsung review steps](phase78-8-review-handover.md#g4-owner-check-on-samsung) separate dependency results from registration, attestation and enforcement. Next inspect the three hosted results. G1–G7 OPEN. NO-GO.

### G7 · Check the deadline for confirmed emergency stop

[c36bc31](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c36bc31d5cbe8f1ede4d2c278c226af110b55104) passed [231 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50473283932/job/155738994647). The [Android dependency report](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50473284038/job/155738994933) found neither the Firebase debug provider nor Play Integrity in isolated debug, staging authentication debug or standard release. G4 requires an intended provider decision and registration and runtime evidence. Leave enforcement unchanged.

Added [offline stop deadline review](phase78-4-cloud-stop-verification.md#review-the-confirmation-deadline-offline) against a separately supplied maximum. Four local synthetic tests passed, including a confirmation one microsecond late despite a timely worker exit. No operating limit selected or cloud work performed. Next verify hosted readiness and check the remaining recovery requirements. G1–G7 OPEN. NO-GO.

### G7 · Reopen an interrupted synthetic recovery

[231eae9](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/231eae9a6cfcf87ccbf37983b88cc2531703806f) passed [235 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50473445854/job/155739505503) with no skips. The [local SQLite rehearsal](phase78-5-recovery.md#reopen-a-disposable-local-recovery-target) covers interrupted writes, retry, reopening, occupied targets and a changed customer link. All 15 focused recovery tests passed locally. Migration modules and booking lock changes now trigger readiness. No staging restore, runtime rollback or real records involved. Next verify the hosted tests and review release rollback evidence. G1–G7 OPEN. NO-GO.

### G7 · Compare both rollback components with the recovery inventory

[ac301f1](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ac301f12708fbedd3b313733cdb5bcadf1164cd6) passed [237 readiness tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50473638998/job/155740119111), including both SQLite recovery cases. The [two-document rollback check](phase78-6-runtime-independence.md#cross-check-the-separately-retained-inventory) catches mismatches even when a report's target and observation agree. Eight focused rollback and shutdown tests passed locally. No source provenance, actual restoration or live health is inferred. Next check hosted results and the remaining G7 load evidence. G1–G7 OPEN. NO-GO.

### G7 · Reduce round trips during isolated customer creation

[b2763f3](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b2763f3639dbebb1039413285bfb9e27526e419a) passed [241 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50473841279/job/155740705819). [Six 100-client bursts](phase78-7-performance.md#read-the-request-and-catalogue-together) measured a median full receipt p95 of 1335.81 ms before and 1220.21 ms after pairing two reads inside the same transaction. All 600 outcomes matched the fixture. Seven focused unit tests and three authenticated emulator lifecycle tests passed. Keep larger loads on hold. Next verify hosted readiness and investigate remaining request latency. G1–G7 OPEN. NO-GO.

### G7 · Batch appointment and slot reads after customer authorization

[312c7f8](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/312c7f8c20d64e19c94a810601418457ebd8def0) passed [243 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50474241481/job/155741945140) and [SDK emulator integration](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50474241581/job/155741945292). The [next three local bursts](phase78-7-performance.md#read-the-appointment-and-its-slot-locks-together) had a median overall p95 of 1048.17 ms. All 300 booking outcomes were expected. One test fixture incorrectly read mutable state after taking a snapshot. Capturing the value on read fixed the fixture. Ten focused tests and three authenticated lifecycle checks passed locally. Conflict p95 still exceeded one second in each run. Keep larger loads on hold. Next verify hosted workflows and inspect the remaining G7 recovery and performance evidence. G1–G7 OPEN. NO-GO.

### G5 · Competing customer bookings with different starts

[44e8c11](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/44e8c11d6eaebca75ef01fec9ffbbe36cf51402a) passed [246 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50475009473/job/155744350626) and [Android calendar integration](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50475009483/job/155744350860). Two synthetic customers using separate handlers now compete for partially overlapping appointments in the [branch emulator job](phase78-8-review-handover.md#g5-overlap-check-on-samsung). Three local tests passed including the new overlap case. Only one visit was accepted, replay kept all counts stable and the losing customer could book immediately after the winning visit. Next verify this case on GitHub and check recovery after a lost reply. G1–G7 OPEN. NO-GO.

### G5 · Recover a committed booking after the browser loses the response

[1c77aab](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/1c77aab2f0d966fab21e8102ccf4bff4073c23ca) passed [246 readiness tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50475695111/job/155746469973) and the [overlap, Android calendar and token checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50475695360/job/155746470952). Dropping the connection before headers caused Chromium to replay automatically. Interrupting the response body after commit instead exercised the visible pending state. The local browser and emulator portion passed after reload, sign-in, same-request replay and receipt count verification. [Check both hosted outcomes](phase78-8-review-handover.md#g5-lost-response-check-on-samsung) before recording Android verification. No physical device, staging or production access. G1–G7 OPEN. NO-GO.

### G5 and G7 · Reconcile every receipt and lock after load

[93075cd](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/93075cde6fb68edff9b107c17684b5f4877049ec) passed the [browser recovery, Android calendar, overlap and authenticated read checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50476339068/job/155748511677). [Post-burst checks](phase78-7-performance.md#reconcile-every-winning-booking-after-the-burst) now match all winners to both receipts and both slot locks. Thirteen local checks passed. The isolated 100-client run reconciled all 50 visits, 50 stored receipts and 100 locks, with p95 1442.01 ms. Higher loads remain on hold. Next verify hosted tests and isolate the timing before the bridge. G1–G7 OPEN. NO-GO.

### G7 · Verify recovery without changing earlier bookings

[aa40c0d](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/aa40c0dfaef17c499b20730552be6ebfffe24a69) passed [249 readiness tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50477266542/job/155751362813). All 14 focused checks passed locally. [Post-burst verification](phase78-7-performance.md#confirm-recovery-after-a-burst) matched the winning receipt, preserved existing data and checked a new booking and its locks after 100 concurrent synthetic requests. Local full receipt p95 remained above the proposed target. No larger run, staging test or spending. Next verify the hosted results and check which owner evidence is outstanding. G1–G7 OPEN. NO-GO.

### G2 · Distinguish lost account replies from expired links

[9bc3766](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9bc37666447a18548676d66d2d93ff7293748075) passed [250 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50477582292/job/155752324740). Two failing regressions showed that connection loss was reported as an invalid or expired link. [Recovery guidance](customer-account-launch-gates.md#interrupted-recovery-checks-and-submissions) now distinguishes check failures from uncertain submissions and explicit rejection. All eight focused tests and twelve intercepted Chromium cases passed locally. No account service was contacted. Next verify hosted results and reconcile the owner checklist with current evidence. G1–G7 OPEN. NO-GO.

### G1–G7 · Match the Samsung checklist to individual test numbers

[61b9d31](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/61b9d312c16352584c52cbe97c7f270fd931e77a) passed [253 readiness tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50477874203/job/155753244105), [browser recovery](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50477874214/job/155753244247), [backend verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50477874258/job/155753244184) and [responsive dashboard checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50477874231/job/155753244098). Emulator password reset and old password rejection passed in Chromium, Firefox and WebKit. No evidence of actual unused-link expiry or production readiness is inferred.

The [Samsung checklist](BOUSTIO-OWNER-REVIEW.md) now uses per-run test numbers for 31 named outcomes. Seven focused handover tests passed. Replaying the previous hosted results locally matched all seven sections. Next validate the new job summary and preserve owner observations separately. No owner acceptance recorded. G1–G7 OPEN. NO-GO.

### G6 · Match replayed messages to their original content and conversation

[acf8e10](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/acf8e10e6978c06d7e6165eb61c9729f32d6b388) passed [254 readiness tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50478499529/job/155755212333). The owner summary matched 31 distinct results across all seven gates. Two new tests reproduced incorrect duplicate acknowledgements for changed message text and a different conversation. The [disabled messaging core](../security/phase59-6-message-backend.md#replay-matching) now verifies the returned record against trusted membership and the normalized request. All 15 local checks passed. Next verify hosted results and test concurrent writes on a disposable Firestore emulator. No delivery or real accounts. G1–G7 OPEN. NO-GO.

### G6 · Check messaging transactions with independent emulator clients

[5e08c15](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5e08c152c91a8ae82ab9cba8e328a92915f3d773) passed [15 messaging tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50478748202/job/155755984016) and [256 readiness tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50478748190/job/155755984971). Six [local transaction checks](../security/phase59-6-message-backend.md#local-transaction-checks) passed. Concurrent retries persisted one message and one quota entry. Two competing writes produced one winner for the final quota slot. An interruption before commit left both collections unchanged and a retry succeeded once. The test adapter is confined to the demo database. No delivery or actual authentication was exercised. Next verify the hosted job and review remaining G6 evidence. G1–G7 OPEN. NO-GO.

### G6 · Verify the monthly plan before accepting simulated payment outcomes

[9dd7505](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9dd75052bf645806fb6dd8d389e5d8294a82ed84) passed [six emulator checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50478978177/job/155756705151), [15 messaging checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50478978036/job/155756704549) and [256 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50478978045/job/155756704552).

Two new offline tests reproduced acceptance of a missing business and contradictory subscription terms. The evaluator now compares the checkout with the approved £24.99 monthly plan and 30-day trial. Minimal events still work. Supplied terms must match. No outcome grants paid access or charges anyone. Three child processes timed out in the restricted runner. All 83 tests passed on the unchanged local rerun with subprocess support. Next verify hosted results. Provider evidence remains outstanding and needs separate authorisation. G1–G7 OPEN. NO-GO.

### G7 · Measure scheduling during the 100-client booking rehearsal

[4c22e7e](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4c22e7e017b543a17bbb710c2cdcad3aca611f76) passed [83 offline payment checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50479436283/job/155758063491) with zero skips. Five local burst tests passed. The [shared event loop](phase78-7-performance.md#measure-the-shared-booking-event-loop) was active 96.45% of the measured interval. All 100 outcomes reconciled and both recovery checks passed. Overall p95 was 1065.45 ms. A date formatting experiment did not consistently improve booking latency and was discarded. Next verify hosted checks and separate client scheduling from the bridge at the same load. No larger runs or staging changes. G1–G7 OPEN. NO-GO.

### G7 · Separate client and server measurements

[8064902](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/806490201d9bae6a4afafc17df2f1bb821a84733) passed [256 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50479990772/job/155759757932) with zero skips. The [separate client diagnostic](phase78-7-performance.md#separate-client-process-diagnostic) preserved all expected outcomes and recovery, with full receipt p95 1113.79 ms. The bridge process recorded 95.04% event loop utilization. Next measure server-side authentication and transaction intervals separately. No change to authentication, no increase in load and no approval. G1–G7 OPEN. NO-GO.

### G7 · Distinguish initial verification from rechecks after slot contention

[7fd117b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7fd117b2fb5230d1d09403aca63978dfec7a2800) recorded the separate-process result. No workflow appeared for that documentation change. Seven focused tests passed. The [100-client timing checks](phase78-7-performance.md#time-initial-verification-and-queued-rechecks) observed all expected initial verifications, preserved additional checks after waiting and reconciled all winners and locks. Final full receipt p95 was 1020.58 ms. Larger loads remain on hold. Next verify hosted checks and review queued booking recovery when the user session changes. G1–G7 OPEN. NO-GO.

### G2 and G5 · Recover after a queued verification interruption

[558f1be](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/558f1be791251cb58d051fa636c71017bbaf7918) passed [258 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50480512533/job/155761355188) with zero skips. Four local rescheduling and contention checks passed on demo Auth and Firestore. In the new case a predecessor stops before writing and a synthetic interruption during the queued identity recheck prevents transaction entry. All appointments, receipts and locks stayed identical. When verification resumed, the same request added one visit, one receipt and two locks. Replaying it returned the same receipt without changing any value. This exercises injected failure and emulator recovery. Handset evidence and actual session expiry remain outstanding. Next verify hosted workflows and check handset restart coverage. G1–G7 OPEN. NO-GO.

### G5 · Check a new submission after losing the original confirmation

[46c9afd](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/46c9afd9f229bc8107dc3ea775b3ca960d1ecbf9) passed the [disabled backend checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50480657781/job/155761791562) and [Android emulator job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50480657781/job/155761791375). The log confirms four rescheduling and recovery checks, the lost browser response and the booking transaction through Android calendar reads. All 44 local booking and recovery tests passed with a fresh staging submission instance. Losing the in-memory key prevented receipt recovery. Same-slot retries and overlap returned conflicts without changing any saved value. See the [owner checks](phase78-8-review-handover.md#g5-recovery-checks-when-verification-or-the-request-key-is-lost). Next verify hosted results and assess permitted recovery with no browser storage of personal data. Physical restart remains outstanding. G1–G7 OPEN. NO-GO.

### G5 · Preserve the reserved duration during confirmation recovery

[ee8a508](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ee8a508ec6800a8ac60089ef3a5993c3cdd2f5cd) passed [259 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50481319627/job/155763797488), [writer preparation](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50481319648) and [SDK and Android emulator verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50481319653/job/155763797931).

A synthetic retry returned success after a 30-minute appointment was shortened to 15 minutes. Inventory also accepted the shortened interval when trailing locks were removed. New synthetic receipts record the duration at reservation. Both paths reject a mismatch. For older receipts, replay checks for a remaining lock belonging to the visit at its recorded end. No existing record is changed. [Owner checks and legacy limits](phase78-8-review-handover.md#g5-duration-check-on-samsung) cover the evidence gap. All 72 local backend and inventory tests passed, along with the local Firestore emulator concurrency and replay case. Next verify hosted workflows and check the matching Android calendar evidence. Recovery without the original request key still needs a reliable way to identify the visit. No new browser persistence, permissions or routes. G1–G7 OPEN. NO-GO.

### G5 · Match calendar delivery to Android after reconnect

[38a1534](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/38a15348f22da5f937458edec2a27f4854f9b6fc) passed [262 readiness tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50482037305/job/155766007551), [writer preparation](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50482037303) and [backend and Android checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50482037312). Logs confirmed duration mismatch rejection, concurrency, replay and calendar delivery.

A local regression reproduced a successful backend response with a row the Android reader would discard. Both isolated calendar contracts now reject blank labels, control characters and identifiers longer than the Android limit before returning a calendar. Matching tests preserve accented labels. The delivery test checks the same confirmed visit, date, start, end, staff, service and revision before and after reconnect. Local results were seven calendar contract tests, 72 backend and inventory checks, four demo emulator tests and 11 Java tests using emulator fixtures. The local JDK used source and target 17 on Java 21. Next verify the hosted Android build and compare outstanding G2 session evidence. Physical testing is separate. G1–G7 OPEN. NO-GO.

### G2 · Check automatic preview clearance after Auth emulator revocation

[985e255](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/985e2556aa6c9eacc59f18ff6be6795ef30017b5) passed all eight workflows including [263 readiness tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50482691770/job/155767992011), [calendar delivery](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50482691677/job/155767991838), [unified Android](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50482691686) and [shared booking](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50482691756). The [hosting browser step](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50482691754/job/155767992136) reported success. The connector could not return its full log.

Local Chromium at 360 px cleared the open preview and history after a disposable Auth emulator revocation and restored one visit on fresh sign-in. The local history endpoint used a synthetic fixture with SDK verification. Three evidence checks accepted complete browser coverage and rejected missing or duplicate entries. The hosted rehearsal uses the existing emulated backend. See [Samsung review steps](customer-account-launch-gates.md#review-automatic-clearance-after-emulator-revocation-on-samsung). Next check the named three-browser result. Staging expiry and revocation remain unverified. G1–G7 OPEN. NO-GO.

### G7 · Reopen the disposable recovery database after a writer exits

[927db76](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/927db76a71b962655a5e9c6bf04823e3f56da1ac) passed [263 readiness tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50483811359/job/155771407994). GitHub reported success for both the [browser job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50483811236/job/155771407672) and its explicit Chromium, Firefox and WebKit clearance step. Full log retrieval failed at the connector. Record that step result separately from manual or staging evidence.

The [new recovery tests](phase78-5-recovery.md#check-writer-exit-before-and-after-commit-on-samsung) run a separate SQLite writer on either side of COMMIT. The restricted runner denied subprocess creation. All 17 cases passed locally with subprocess support. The uncommitted export was absent and could be restored once. The committed export retained every relationship and refused a second restore. No live storage was involved. Next verify hosted results and review outstanding rollback health evidence. G1–G7 OPEN. NO-GO.

### G7 · Compare measured recovery against advance objectives

[c651c34](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c651c3446bd84431476a2d82fb27c757ce6198c8) passed [265 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50484555064/job/155773681246) with both writer exits confirmed. The [offline comparison](phase78-5-recovery.md#compare-recovery-time-and-recovery-point-on-samsung) checks the report against separately recorded time and data loss limits for the same exercise. All 19 local evidence, rollback, stop and handover tests passed. No targets were chosen. Actual recovery, retained source records and health evidence still require a separately approved exercise. Next verify hosted checks and review G7 pilot readiness against the current owner handover. G1–G7 OPEN. NO-GO.

### G1–G7 · Align the launch handover with owner evidence

[b961a1c](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b961a1cfccd0d458e213a5e08a734e93deecbb24) passed [269 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50484829597/job/155774475894). The [launch handover](phase78-10-final-assessment.md) now separates seven launch decisions from 14 supporting audit checks and records missing evidence for each. The [owner checklist](BOUSTIO-OWNER-REVIEW.md) links to session revocation, duration, writer exit and recovery timing checks. All 20 local review tests passed. Replaying the previous hosted results matched 41 unique named checks. Removing each in turn stopped publication of an incomplete summary. Next verify the updated workflow and review remaining evidence with the owner. G1–G7 OPEN. NO-GO.

### G4 · Check the Android package shown in the staging console

[ebb83d6](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ebb83d6b66559cb3224be799ac24726abba2f161) passed [270 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50484994033/job/155774980513). The [earlier inventory](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50473284038/job/155738994933) covered three `:app` configurations. The staging package is built by `:staging-android`. The inventory now resolves its SDK preparation graph separately and checks the module and Auth dependency before reporting providers. The original three checks retain the Firestore requirement. All 26 local checks passed, including six inventory cases. The workflow and shell parsed successfully. Next verify the resolved graph and compare it with the [owner observations](phase78-8-review-handover.md#g4-owner-check-on-samsung) privately. No registration, enforcement, SDK or service changes. G1–G7 OPEN. NO-GO.

### G4 · Rehearse failed calendar refreshes and document device support decisions

[6fe26c3](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6fe26c333318d261b9392ad52c14a9fcaab85091) passed [272 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50485200382/job/155775610252) and [six provider inventory tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50485200364/job/155775609827). All four inspected configurations lacked both reported providers. The [device support and recovery plan](phase78-8-review-handover.md#g4-device-support-and-recovery-plan) separates those observations from registration, runtime attestation and enforcement. Thirteen local Java tests passed using synthetic responses and previously generated emulator fixtures. Failed replies hid prior visits without an automatic fallback. A late success could not restore a visit after a newer denial. No live calls or configuration changes. Next check hosted results. Current Firestore status, supported-device decisions and physical observations remain outstanding. G1–G7 OPEN. NO-GO.

### G5 · Reconcile a replay with the original operation after a move

[c4a36ec](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c4a36ec9d9bd2627bcc570810f2a46d78edffc75) passed [staging readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50485443670), [calendar verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50485443675), [the disabled backend](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50485443616) and [offline assembly](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50485443615). No device attestation or enforcement was exercised.

The isolated booking handler returned a saved acknowledgement for another appointment when the synthetic request record was inconsistent. It now checks the complete acknowledgement against the verified request and expected resulting revision. A legitimate replay after rescheduling still returns the original acknowledgement. The queue test double now returns the first receipt and asserts a single transaction. All six local emulator lifecycle checks, 14 lock and queue checks and 20 evidence checks passed. The 100-client rehearsal reconciled 50 accepted visits, 50 expected conflicts, 50 receipts and 100 locks with no unexpected outcomes. Receipt p95 was 1354.21 ms. Keep larger loads on hold. Next verify the [replay check](phase78-8-review-handover.md#g5-original-receipt-after-a-move) in Actions. G1–G7 OPEN. NO-GO.

### G7 · Verify timing evidence for each booking

[5ad29ed](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/5ad29eda06600a3f960554be9a2fa593d8b3ea39) passed [integration readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50486220202/job/155778733542) and [Android calendar and replay verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50486220134/job/155778732781). The hosted replay returned the original receipt after a move.

[Four local comparisons](phase78-7-performance.md#compare-test-runner-overhead-at-100-clients) found variable scheduling delays even outside the Node test runner. The observer now rejects inconsistent header and receipt times. The regression failed before the fix. All 11 focused checks and the corrected synthetic 100-client rehearsal passed integrity and recovery. Parsed receipt p95 of 1296.99 ms still exceeds the proposed 1000 ms limit. Keep higher stages on hold. Next inspect hosted checks and isolate scheduling delays. G1–G7 OPEN. NO-GO.

### G5 · Keep booking revisions exact through the last valid edit

[d5595d4](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d5595d4f666f7cd36864658b483be18c23cf3026) passed [272 hosted readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50487367610/job/155782231512). In a local G7 comparison, yielding once with setImmediate before handler entry gave 1112.95 ms full receipt p95 versus 1042.38 ms unchanged. Both 100-client runs reconciled 50 visits, 50 receipts and 100 locks and passed recovery. Discard the scheduling experiment and keep larger stages on hold.

A synthetic owner reschedule at Number.MAX_SAFE_INTEGER was accepted in the demo emulator even though its next revision cannot be represented safely. The shared request contract now rejects edits at that limit before transaction entry. The preceding move still reaches the last exact revision and replays successfully. Rejected rescheduling and cancellation leave all appointments, request records and locks unchanged. Seven local emulator lifecycle checks and 14 focused integrity, lock and queue checks passed.

Next check the hosted Android calendar and “owner edits stop before revision precision is lost” results. Physical handset evidence and required approvals remain outstanding. G1–G7 OPEN. NO-GO.

### G4 · Owner observation of Firestore App Check

[130bf4d](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/130bf4d06717cfe79dfe079a92fd1c4d35edf605) passed [the disabled backend workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50487696043). The [emulator log](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50487696043/job/155783257160) confirms the calendar handoff and last valid revision replay.

The [staging console summary](phase78-8-review-handover.md#g4-owner-observations-from-staging) now separates registration, enforcement and traffic. The owner observed Cloud Firestore Unenforced with 0 / 0 verified requests. The verification rate is undefined. The owner guide links to this evidence so the same observation need not be requested again. No screenshots, keys or account details were added. All 14 local provider inventory and handover checks passed with zero skipped. Check the hosted results for this revision. Test-key restrictions, supported-device attestation and separate review remain outstanding. No Firebase changes. G1–G7 OPEN. NO-GO.

### G4 · Match provider inventory to the Android module under review

[63f6630](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/63f6630cff43811b8ebdb0d39741561bba1cde54) passed [272 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50488322307/job/155785203730). The provider reader accepted an unrelated project's report for an app configuration. Require one matching Gradle project, the requested configuration and a single later successful completion. Synthetic checks cover missing and incorrect module names, mixed reports and misplaced or duplicated success lines. Keep the Firestore dependency check on a correctly labelled app fixture. All 15 local inventory and handover checks passed after reproducing the incorrect acceptance.

Next verify all four reports in the hosted Android inventory. Treat missing evidence as unknown. This change cannot establish registration, key restrictions, device attestation or enforcement. G1–G7 OPEN. NO-GO.

### G5 · Prevent stranded booking locks during owner changes

[d66cca5](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d66cca574c3b5c356093440d5ea4f01389432afb) passed [273 integration checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50488427235/job/155785535229) and [seven Android inventory checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50488427195/job/155785534566). All four configurations reported neither debug nor Play Integrity provider. G4 remains open.

A disposable owner move succeeded after a 30-minute visit was shortened to 15 minutes in storage, leaving a reservation at the old time. Compare the saved interval with the booked duration before releasing locks during rescheduling or cancellation. A present but inconsistent duration stops the transaction. Visits without a duration retain their previous interval and lock checks. The original duration cannot be inferred for those visits.

Eight emulator lifecycle tests, 15 focused booking checks and 15 handover and inventory checks passed. The new fixture compares all appointments, locks and requests on rejection, then verifies slot release after a synthetic repair. An unrelated local-only diagnostic for a discarded formatter optimisation failed its one-formatter assumption. It is absent from the branch and excluded from the counts. Next verify the [duration and recovery steps](phase78-8-review-handover.md#g5-duration-check-on-samsung) in Actions. G1–G7 OPEN. NO-GO.

### G5 · Recover duplicate submissions across two Firestore clients

[b81fcef](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b81fcef1a50d7f9ab425c82a3b1ad33a46636954) passed [274 integration checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50488843944/job/155786807381) and [the hosted emulator suite](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50488843976/job/155786807946), including shortened duration, slot release and the Android calendar.

Two independent Firestore clients on the same disposable emulator submitted identical bookings, changed the slot under one key and reused an appointment ID under separate keys. Exact repeats agreed. Each conflicting pair had one winner. Every pair added one appointment, one receipt and the two expected slot locks. Replays through the opposite clients preserved the full inventory. No handler change was required. Nine emulator lifecycle checks and 15 handover and provider checks passed locally.

Next verify the [duplicate submission check](phase78-8-review-handover.md#g5-duplicate-submission-check-on-samsung) in Actions. The test shares one synthetic customer identity and host. Physical device observations and witnessed staging checks remain outstanding. G1–G7 OPEN. NO-GO.

### G6 · Refuse incomplete message replay acknowledgements

[9053d57](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9053d571a6e64fadc917ea3880f195884cc78bfb) passed [the backend package workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50489607506). The [SDK log](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50489607506/job/155789125935) confirms all three two-client booking races and the Android calendar handoff.

A synthetic replay returned success without a stored creation timestamp. Require the same nonnegative safe integer format used by the server clock. In a disposable Firestore database, a second client received a conflict until the test restored the original record. The valid retry preserved the first timestamp, one message and one quota entry. No live messages or delivery calls were made.

After supplying the existing workflow file to the isolated test directory, the new regression alone failed before the fix. All 21 offline messaging checks, seven transaction checks and 15 handover and provider checks passed after the change. Next verify [the hosted checks](phase78-8-review-handover.md#g6-owner-check-on-samsung). Legacy Functions smoke prerequisites, media validation and delivery evidence remain outstanding. G1–G7 OPEN. NO-GO.

### G6 · Verify message identity and replay with local Auth

[d3c7b8b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d3c7b8ba8d3393256b268451bc0a261d5f35cc43) passed [275 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50490394226/job/155791561192), [16 messaging core checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50490394273/job/155791561009) and [seven transaction checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50490394259/job/155791560927).

The isolated messaging workflow now runs a separate identity test alongside transaction checks. The local Auth emulator verifies synthetic users through the existing integration verifier. Missing authentication, unverified email and nonmembership leave storage unchanged. After one accepted message and an exact replay, disabling the synthetic account stops another replay before transaction entry. One message and one quota debit remain.

All eight local emulator tests and 15 handover and inventory checks passed. Workflow syntax, branch filter and read-only repository permission checked. Next verify the [identity result](phase78-8-review-handover.md#g6-owner-check-on-samsung) in GitHub Actions. The test supplies its own local composition. The legacy Functions smoke check, delivery, media safety and staging evidence remain outstanding. G1–G7 OPEN. NO-GO.

### G7 · Check confirmed shutdown throughout the capacity sequence

[2dbe380](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2dbe380c73857a3b3b3326688e171c74b7db2130) passed [eight Auth and transaction checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50490751783/job/155792642826), [275 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50490751800/job/155792643079) and [16 messaging checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50490751789/job/155792642844).

The [timed ramp review](phase78-7-performance.md#check-the-stop-deadline-at-each-stage) applies a separately supplied confirmation deadline to each stage. An ordinary summary can pass even when confirmation is late. The timed review preserves only earlier verified stages when a stop report is late, missing or mismatched. There is no default deadline. All 29 local performance and stop checks and 15 handover and inventory checks passed. No load was generated.

Next verify [the hosted regression](phase78-8-review-handover.md#g7-stop-deadline-check-on-samsung). Measured latency, witnessed stop controls, budget and approvals remain unresolved. Keep larger stages on hold. G1–G7 OPEN. NO-GO.

### G5 · Require a calendar-readable revision before confirming recovery

[76447e1](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/76447e13bed21d9a40e650cbb6cc09d3f31e3814) passed [276 hosted readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50491059045/job/155793584287), including the shutdown deadline comparison. No capacity or cloud approval follows.

A synthetic retry returned HTTP 200 with a missing appointment revision. The offline inventory accepted the same omission, although the Android calendar requires an integer from zero through the largest safe JavaScript integer. Both checks now reject missing, fractional, negative, unsafe and nonnumeric revisions. Recovery returns HTTP 503 without a confirmation or mutation. No revision is invented.

Both regressions failed before the fix. All 40 local booking and inventory checks, the disposable SDK transaction and calendar test, and 15 handover and inventory checks passed. Next verify the [recovery results](phase78-8-review-handover.md#g5-duration-check-on-samsung) and Android handoff in Actions. Physical device and separate staging evidence remain outstanding. G1–G7 OPEN. NO-GO.

### G6 · Check refund lists before reporting refundable Shop funds

[2e9835c](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2e9835cb2c38c23df9d5a795c77e22bd65fb3f5d) passed [277 integration checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50491405900/job/155794629891), [booking writer checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50491405951) and [Android calendar delivery](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50491405897/job/155794629976).

The offline simulator accepted a £24.99 charge with a pending £5 refund in its expanded list and zero reported refunded amount. If supplied, the list must be complete and empty before this snapshot can establish a fully refundable payment. Reject ambiguous evidence before binding or posting. The tests preserve absent and explicitly empty list cases, verify no report changes after rejection and reuse the original event ID for a corrected delivery and duplicate retry. Premium revenue stays separate.

The new regression failed before the fix. After restoring a missing dependency in the local fixture and permitting subprocesses for three SQLite interruption tests, all 83 offline payment checks and 15 handover and inventory checks passed. Next verify [the hosted payment fixture](phase78-8-review-handover.md#g6-refund-check-on-samsung). No provider calls or financial operations occurred. G1–G7 OPEN. NO-GO.

### G3 · Confirm mixed-owner batch rollback and retry

[609d77e](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/609d77e2f26e1c0bbc7e9f9e581ad6082900ac39) passed [83 hosted payment checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50492497083/job/155797961753), including the expanded refund list case. No provider verification is implied.

Two synthetic verified owners held separate profiles under the same profile ID. Each attempted a batch containing their own edit and the other owner's edit in both orders. All four returned permission denied. Every comparison preserved all ten documents. Each owner could then commit only their own edit without changing the other profile. The unchanged local root rules passed seven checks. All 15 handover and inventory checks passed.

Next compare both hosted client rules suites and [record the batch result](phase78-8-review-handover.md#g3-batch-check-on-samsung). No cloud reads or rules changes. Published rules, server IAM and separate approval remain outstanding. G1–G7 OPEN. NO-GO.

### Owner review · Include recent gate checks in the numbered results

[bf78628](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/bf78628cb5ad881f1024bd98177e49d9f26d72c7) passed [seven root and four hosting rules checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50492783977/job/155798925390). Both reported rules checksums matched the local files. The emulator confirmed all four rejected mixed-owner batches and both permitted retries.

The [Samsung guide](BOUSTIO-OWNER-REVIEW.md) now distinguishes separate job revisions and links to the corresponding gate checks. The owner summary requires eight additional results across G2, G4, G5, G6 and G7. Using the names, plan and totals from [277 hosted checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50491405900/job/155794629891), replacing an expiry result with an unrelated pass previously produced a summary. The updated reader rejected each of eight individual substitutions while retaining the complete results. All 16 local handover and provider checks passed, including the new guide link check.

Next verify the generated summary in Actions. Owner observations, independent requirements and release approval remain separate. G1–G7 OPEN. NO-GO.

### G7 · Reconcile the booked duration before accepting a recovered export

[99f2f75](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/99f2f7557f13df2102736801d76c39de1acf5715) passed [278 readiness tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50493034290/job/155799706749). Reconstructing the summary from the hosted results linked 49 checks across seven gates.

A synthetic source and target both showed a 15-minute interval for a confirmed 30-minute visit. The recovery rehearsal accepted them even though a later owner edit would fail. Use the booking lock helper to reject a contradictory recorded duration before reporting a match. The [offline export check](phase78-5-recovery.md#compare-normalized-synthetic-exports-offline) preserves valid partial slots and legacy visits without a duration. No appointment or backup is rewritten.

The new regression failed before the fix. All 26 local recovery and rollback checks and 16 handover and provider checks passed afterwards. Require the duration result in the owner summary and verify the hosted run next. A witnessed restore, service health and approved recovery objectives remain outstanding. G1–G7 OPEN. NO-GO.

### G7 · Keep rollback evidence tied to one rehearsal

[0c3e2b8](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0c3e2b8a920605a10209df0d856eb65ecaebb574) passed [279 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50493269976/job/155800456100) and the [Android emulator job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50493269980/job/155800456494). The owner summary linked 50 checks.

The offline reviewer accepted two different run IDs with matching releases and an inventory recorded after rollback started. Both synthetic regressions failed before the fix. Supplied run IDs must now agree and the inventory must precede or coincide with a reported start. Older documents without those fields remain subject to the original release and completion checks. All 66 local evidence, rollback, recovery, capacity and handover checks passed.

Next verify [both rollback cases](phase78-6-runtime-independence.md#check-the-rollback-sequence-on-samsung) on the hosted revision. No rollback executed. Release provenance, health evidence and a witnessed rehearsal remain outstanding. G1–G7 OPEN. NO-GO.

### G2 · Require confirmation of the requested account action

[Previous rollback checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/cce65056dc3b7a512bf3b5271b79a15149b7b624) passed in the [readiness job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50494127439/job/155803047139) with 281 passing and zero skipped. G7 still needs operational evidence.

A synthetic HTTP 200 with an empty object could open the password form or claim success. The local account page now requires the expected reset or verification details. The new regression failed before the fix and all nine account action tests passed afterwards. Chromium passed five intercepted scenarios at each of 360, 390, 768 and 1440 CSS pixels. Twelve screenshots cover incomplete replies. No style changes or live requests.

Next check the [account regression](customer-account-launch-gates.md#review-incomplete-account-replies-on-samsung) and successful emulator flows in Actions. Unused link expiry over time and staging revocation remain unverified. G1–G7 OPEN. NO-GO.

### G4 · Reject interrupted Android App Check reports

[Account confirmation 3ab898e](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/3ab898edcbe6574326173b8d92b5f326709e3f52) passed [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50494498130/job/155804175395) with 282 passes and no skips, [hosting browsers](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50494498434/job/155804175652), [responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50494498332/job/155804175524) and [backend emulators](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50494498122/job/155804174729). The backend job steps passed including browser verification and preview clearance. The connector could not retrieve its raw log. Actual staging expiry and revocation remain outstanding.

A blank line previously ended the provider inventory even when more dependency edges followed. Both interrupted and mixed synthetic reports reproduced the problem. The checker now rejects either case and accepts Gradle legends and Windows line endings. All nine local inventory tests passed. See the [Samsung review steps](phase78-8-review-handover.md#g4-owner-check-on-samsung).

Next verify the four Gradle configurations in Actions. Provider presence alone cannot establish runtime attestation, registration or key restrictions. No Firebase settings or application dependencies changed. G1–G7 OPEN. NO-GO.

### G7 · CPU limits during isolated booking tests

[G4 report validation](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e0fc0dfa13330aa2618f07be6861c16df446a568) passed [284 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50495452879/job/155807105015) and [nine Android inventory tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50495452838/job/155807104932). All four Gradle configurations reported both debug and Play Integrity providers absent. Registration and device attestation remain outstanding.

[Four local 100-client runs](phase78-7-performance.md#check-cpu-throttling-during-the-100-client-burst) passed booking integrity and recovery. Throttling affected 43 of 47 observed CPU periods and parsed receipt p95 ranged from 1115.97 to 1187.68 ms. The JVM sizing experiment did not clear the proposed limit. Keep larger stages on hold and separate client CPU from handler work next. G1–G7 OPEN. NO-GO.

### G7 · Separate header latency, parsed receipt latency and CPU usage

[4752ee2](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/4752ee2f91161ccd9dab775e4dad2c7e0b4bc5cb) was documentation only with no push workflow observed. Its table used header timings for receipts. Reconciled all four rows against saved full receipt distributions. The 100-client summary now labels the legacy values and prints the full distribution separately. Seven focused tests and the standard synthetic 100-client regression passed. The summary matched both detailed distributions at p50, p95 and p99. Full receipt p95 was 1195.60 ms.

[Three separate-process measurements](phase78-7-performance.md#separate-client-and-server-cpu) showed higher Node CPU use in the bridge process than the client. One trial using incompatible timing assumptions was excluded. Next profile server work locally. No larger load, staging test or launch approval. G1–G7 OPEN. NO-GO.

### G5 · Reject bookings in the missing UK spring hour

[9807877](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/980787733bf6a6f7ca16dd9ef6b62c20d45417d7) passed [284 readiness tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50496223629/job/155809451641) with zero skips. A local parent CPU profile sampled the London clock function 33 times in 645 samples. The earlier formatter experiment had no demonstrated end-to-end gain. No performance change or larger run follows from this observation.

The shared availability calculation accepted 01:15 on 28 March 2027 although that local time does not exist. The new regression failed before the fix. Owner creation, customer creation and rescheduling now reject intervals using skipped London minutes. The check uses time-zone data and preserves adjacent slots. Existing appointment cancellation and recovery paths are unchanged. All 17 focused checks and nine local Auth and Firestore emulator tests passed.

Next verify [both London checks](phase78-8-review-handover.md#check-uk-spring-appointments-on-samsung) in Actions. Autumn ambiguity, handset behaviour and isolated staging evidence remain outside this result. G1–G7 OPEN. NO-GO.

### G5 · Verify both ends of a recovered synthetic booking

[3db907b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/3db907bdc661135adf43d9b5f975ed7fc13f1b44) passed [286 readiness tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50496573599/job/155810506924), including both UK spring checks. The [disabled package](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50496573590/job/155810506339) and [Android emulator workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50496573590/job/155810506480) passed.

The disabled synthetic writer confirmed a retry when the appointment still held a neighbouring five-minute lock outside its recorded time. The regression failed before the fix. Replay now checks both immediate same-day boundaries within the transaction for current and legacy receipts. An adjacent visit can own either slot. Contradictions return 503 without changes. This adds up to two point reads for a current receipt. Full inventory reconciliation remains necessary.

All 41 local booking and inventory tests and one local Firestore SDK transaction and replay test passed. Next verify the [boundary regression](phase78-8-review-handover.md#check-recovery-at-both-appointment-boundaries) and calendar handoff in Actions. Physical device, staging and approval evidence remain outstanding. G1–G7 OPEN. NO-GO.

### G6 · Confirm the original customer on business message retries

[16c11cd](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/16c11cd3fea9e7c89de15995b360c6724e96f505) passed [287 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50497256129/job/155812555844), [eight booking writer checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50497256134/job/155812556586) and [Android calendar handoff and authentication](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50497256158/job/155812556267). No physical device result is implied.

A business retry previously returned success after the same conversation was assigned to a different customer. Both the in-memory test and two-client Firestore emulator reproduced it. The disabled backend now [checks the original recipient](../security/phase59-6-message-backend.md#business-replies-after-a-conversation-changes-customers). Missing recipient evidence on an older business reply also returns a conflict. Existing records remain untouched. All 22 offline checks and nine local emulator checks passed.

Next check [the hosted recipient and quota results](phase78-8-review-handover.md#g6-owner-check-on-samsung). Media, live delivery, retention and approval remain outstanding. G1–G7 OPEN. NO-GO.

### G7 · Verify historical intervals and reopened recovery records

[08105ee](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/08105ee79a57467044399a9a46fa485b88e8eaac) passed [288 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50498318753/job/155815778227), [17 messaging checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50498318720/job/155815778111) and [nine local-emulator checks in Actions](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50498318743/job/155815778293), including recipient reassignment without a second debit.

Matching exports could carry contradictory completed or cancelled visit durations. The dry run now checks supplied booked durations against the normalized interval while preserving older records without that field. The disposable SQLite reader also missed misplaced keys and extra collections. It now reads every row and checks the storage key against the payload ID. All three new regressions failed before their fixes. All 25 local recovery checks passed afterwards, including child process interruption and occupied target protection.

Next verify [the three hosted results](phase78-5-recovery.md#check-appointment-duration-and-storage-identity-on-samsung). Isolated staging recovery, approved objectives and witnessed rollback remain outstanding. No restore authority. G1–G7 OPEN. NO-GO.

### Owner review · Include recent recovery and account checks

[f528cd1](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/f528cd14fce08264500f2258857ec225a8ab40d8) passed [291 readiness tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50498694873/job/155816961056) and the [disabled backend package](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50498694890/job/155816961416). The [emulator log](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50498694890/job/155816961203) confirms the synthetic booking reached Android, the authenticated owner could read the calendar and the foreign owner was rejected.

The [Samsung checklist](BOUSTIO-OWNER-REVIEW.md) and readiness summary now cover twelve additional results across G2, G4, G5, G6 and G7. Replaying the previous hosted test names and totals produced 62 numbered checks. Replacing each new result in turn prevented the summary from accepting incomplete evidence. All ten local handover tests passed, including the account and recovery link checks.

Next verify the generated mappings against the new readiness run. A result number identifies an offline check in that run only. Owner observations, physical-device evidence, staging and approval decisions remain separate. G1–G7 OPEN. NO-GO.

### G2 and G5 · Close outdated appointment previews

[ea0986f](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ea0986fc8603b5008dd5373553e2fec022dba112) passed [292 readiness tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50499294270/job/155818831089). The generated owner summary mapped 62 results. Rechecking the twelve additions against this run confirmed their gate assignments and detected every simulated omission.

A successful history poll could leave a missing or changed visit available for confirmation. The new regression failed before the fix. The isolated customer page checks the selected visit on each poll, clears stale details and refreshes without submitting a change. An unrelated update leaves the open edit intact. All 15 local account and preview checks passed. Chromium passed 12 intercepted scenarios at 360, 390, 768 and 1440 pixels for cancellation, rescheduling and practice payment panels. Eight local screenshots capture the edit and changed states. No styling or production route changed.

Next verify [both preview results](customer-account-launch-gates.md#check-an-open-appointment-on-samsung) and browser workflows. Physical handset, staging revocation and concurrency observations remain outstanding. G1–G7 OPEN. NO-GO.

### G3 · Verify matching record IDs across two owner accounts

[1a60d09](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/1a60d09bffcade5dc417ba3f73b23e702a6733cd) passed [294 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50499622499/job/155819843930), [hosting browsers](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50499622469/job/155819843421), [responsive dashboard](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50499622450/job/155819843397) and [backend emulators](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50499622515/job/155819843713). Backend step results showed successful preview clearance after revocation. The raw backend log remained unavailable through the connector.

Two verified synthetic owners now read and list separate visits, conversations and messages using the same document IDs. Concurrent permitted edits changed only the intended profile notes and timestamps. The local comparison checks exact document paths and contents across thirteen fixtures. All nine root and four separate hosting emulator tests passed with no skips. Both rules checksums were unchanged.

Next check the [two owner results and checksums](BOUSTIO-FIRESTORE-OWNER-CHECKS.md#check-on-samsung) in Actions. Deployed revisions, staging observations and server permissions remain outstanding. G1–G7 OPEN. NO-GO.

### G1 · Separate launch decisions from supporting evidence

[70d10e3](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/70d10e3be96411c61b0057f052bbb2d017a5932b) passed [the Firestore workflow](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50500544089/job/155822699164). The log includes nine root and four hosting checks with no failures or skips. Both checksums matched the recorded rules. The two owners read distinct records and their concurrent changes affected only their own profile notes and timestamps.

The Phase 78.2 findings mislabelled 14 supporting checks as launch gates. The offline inventory now reports the seven Phase 51 decisions separately and preserves the previous evidence fields for existing consumers. Two regressions failed before the correction and all 54 focused checks passed afterwards. The [G1 Samsung guide](phase78-8-review-handover.md#g1-evidence-on-samsung) separates confirmed monitoring closure from unverified signing dependencies and effective access.

Next verify the inventory and handover results in Actions. No permission, registration, monitoring or approval changes. G1–G7 OPEN. NO-GO.

### G5 · Check calendar labels before confirming website bookings

[6ac8176](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6ac8176af3f896ec7855777af3965f1f1d038a0f) passed [296 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50500848470/job/155823630888), including the separate launch register and supporting evidence counts.

The disabled synthetic writer could acknowledge a booking even when the Android calendar rejected its service or staff name. The two focused regressions and the Firestore SDK replay test failed before the correction. The writer now uses the calendar text validator for new visits and retries inside the existing transaction. A valid rename still permits recovery. No additional database reads or changes to the booking response format.

All 50 local focused checks and the local Firestore transaction test passed. Restoring a synthetic staff name recovered the same receipt without changing the booking inventory. Next verify the [label and Android handoff checks](phase78-8-review-handover.md#g5-calendar-labels-on-samsung) in Actions. Device testing, witnessed staging evidence and approval remain outstanding. G1–G7 OPEN. NO-GO.

### G5 · Separate signed build and emulator evidence

[e38610f](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/e38610fcba5117678946332d1b64a6d865d8c1e0) passed [298 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50501136342/job/155824525888) and [eight writer checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50501136428/job/155824526237). The [backend emulator](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50501136343/job/155824526281) exercised the website transaction through the Android calendar. The [hosting job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50501136385/job/155824525976) reported success at step level. Its raw log was unavailable for inspection.

The [Samsung build guide](phase78-8-review-handover.md#g5-samsung-build-evidence) links the [signed package and recovery jobs](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50501136462) separately from [lifecycle verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50501136365). The signed offline package cannot provide network evidence. Physical Samsung restart, sign-in, reconnect and witnessed staging races remain outstanding. Next verify the handover links and review recovery coverage for interrupted bookings. No installation or staging change. G1–G7 OPEN. NO-GO.

### G5 · Reject ambiguous catalogue entries in the booking and Android calendar

[faecc77](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/faecc770a0f74a7446975a586894166b4dced610) passed [298 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50502622548/job/155829109126) with no skips. The offline Samsung package and emulator checks are documented separately.

Two synthetic entries sharing one ID could give the booking the wrong duration or the Android calendar the wrong staff name depending on list order. Both the focused test and the Firestore emulator reproduced the problem. The disabled writer and calendar now require one matching entry for each selected ID. The change adds no database reads. A corrected catalogue permits the same request to recover its original receipt.

Local results were 51 focused passes and one Firestore SDK transaction pass. Next check the [catalogue and recovery results](phase78-8-review-handover.md#g5-calendar-labels-on-samsung) in Actions, including the mirrored calendar adapter. Physical device and witnessed staging checks remain outstanding. G1–G7 OPEN. NO-GO.

### G7 · Count a shutdown report only once

All six workflows passed for [b81a34b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b81a34bfc509d7a57fa125e6c35bebb516ed0047). [Readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50502897364/job/155829954841) passed 299 checks and [writer preparation](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50502897393/job/155829955095) passed eight. The [SDK log](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50502897403/job/155829955107) confirmed transaction replay and the website-to-Android calendar path. [Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50502897359) covered concurrent reads, lost receipts and the signed offline build. [Lifecycle](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50502897389/job/155829955195) ran separately. The [hosting job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50502897404/job/155829955079) reported successful browser steps. The raw hosting log connection closed on both attempts.

A synthetic copy of the 100-user shutdown record incorrectly passed as 1,000-user evidence. Both performance review functions now stop at the first reused shutdown run ID and retain only earlier verified stages. All 55 focused local checks passed. Next verify the [repeated report regression](phase78-8-review-handover.md#g7-stop-deadline-check-on-samsung) in Actions. No load was dispatched. Measured capacity, actual shutdown observations, spending controls and approvals remain outstanding. G1–G7 OPEN. NO-GO.

### G5 · Match the UK spring clock rule in the disabled booking writer

[b1be380](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b1be3808a212b4ab6d3208ac361363afc20f7c6a) passed [300 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50504161271/job/155833828726), including rejection of a reused shutdown record, with zero skips.

The separate synthetic writer accepted a listed 00:45 appointment lasting 30 minutes on 28 March 2027. The focused test and Firestore emulator both reproduced the incorrect confirmation. New reservations now follow the shared London rule for skipped minutes. Ending at the jump and starting at 02:00 remain valid. This leaves recovery of existing appointments and autumn behaviour unchanged.

All 55 focused booking and calendar checks passed with a New York process time zone. The local SDK transaction regression passed with no visit, receipt or lock after the rejected slot. All 55 evidence checks passed. Next verify the [clock checks](phase78-8-review-handover.md#check-uk-spring-appointments-on-samsung) in Actions. Repeated-hour interpretation and physical handset evidence remain outstanding. G1–G7 OPEN. NO-GO.

### G7 · Preserve original appointment fields during the SQLite rehearsal

[2cfc67b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/2cfc67bb951cab91642f14abd01c281a86581c74) passed [302 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50504463032/job/155834789707) and [eight writer checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50504463033/job/155834789891). The [SDK job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50504463036/job/155834789658) passed transaction replay, website booking to Android calendar and the Android token read.

The disposable SQLite reader previously parsed and serialized each row before comparison. A repeated customer link could disappear and a fractional start minute could round to the expected value. The new regression reproduced a false match. The reader now checks the storage key and passes the original JSON through to the existing export validator. Both damaged targets remain occupied. No runtime restore implementation changed.

All 26 local recovery checks passed, including writer exit before and after commit. Next verify the [stored field checks](phase78-5-recovery.md#check-appointment-duration-and-storage-identity-on-samsung) in Actions. Actual isolated restore, timing and approval evidence remain outstanding. G1–G7 OPEN. NO-GO.

### G7 · Keep unknown local counts out of a backup preview

[c071391](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c071391c635a8e40ee951a6ed2745b356e7d373c) passed [303 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50505472033/job/155837920900), including comparison of the original stored SQLite fields.

The offline reference policy reported zero bookings when the local bookings list was missing. A new test reproduced the false count. The preview now requires explicit arrays for local bookings, services and staff before returning any counts. Known empty arrays still show zero. This does not change the installed Android app or grant write access.

All 27 local recovery checks passed. Next verify the [preview comparison](phase78-5-recovery.md#check-backup-preview-counts-on-samsung) in Actions. Device and separate restore evidence remain outstanding. G1–G7 OPEN. NO-GO.

### G7 · Restore separate SQLite images across a committed booking

[1f1c932](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/1f1c9328ffb9f60c1bbb8adcd0edb67de6d61812) passed [304 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50505638535/job/155838436973), [22 public catalogue and backup checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50505638516/job/155838436912) and [four isolation checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50505638537/job/155838437120). All three jobs reported zero failures and skips.

A new disposable rehearsal took two SQLite images around a third synthetic booking. The older image passed integrity and its own record comparison but failed comparison with the later source. The latest image matched all three visits and both customers. A truncated copy failed before destination creation. Reusing an occupied target failed without changing it.

All 28 local recovery tests and 55 evidence checks passed. The fresh image took 734 microseconds through export comparison in one local run. This excludes backup creation and service health. No recovery objective was assessed. Next verify the [separate image comparison](phase78-5-recovery.md#check-separate-sqlite-backups-on-samsung) in Actions. Approved staging restore, retention, timing and rollback evidence remain outstanding. G1–G7 OPEN. NO-GO.

### G5 · Reject incomplete Android calendar responses before rendering

[0ec86a4](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0ec86a45c2d7183f734a6dedc12d99467d3b503d) passed [305 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50505841532/job/155839074725) with zero skips. The disposable SQLite copy and comparison took 3,294 microseconds on that runner. This is a fixture measurement only.

The offline Android transport passed two calendar objects separated by a literal NUL to its renderer because the JSON reader accepted the first object. Both payload and transport regressions failed before the fix. The validator now rejects raw control characters outside JSON whitespace before parsing. Normal spacing and a later clean refresh still work.

All 13 local JVM payload and transport tests passed. Next verify [Android calendar response handling](phase78-8-review-handover.md#g5-interrupted-calendar-responses-on-samsung) in Actions. Physical device and witnessed staging evidence remain outstanding. No network activation or App Check changes. G1–G7 OPEN. NO-GO.

### G5 and G7 · Include booking and recovery results in the Samsung checklist

[db1830b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/db1830b1a3a0deb0a40fb68a1b2462cc7f196bb8) passed [staging readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50506123251), [unified calendar verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50506123365), the [offline APK build](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50506123259) and [backend emulator checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50506123437). The Android unit task succeeded and the lifecycle log confirmed background, resume, close and reopen. No integration readiness run was observed for that Android revision.

Replaying the 305 results from [0ec86a4](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50505841532/job/155839074725) showed eleven omitted results in the owner summary. The [Samsung checklist](BOUSTIO-OWNER-REVIEW.md) now indexes five additional booking results and six shutdown, restore and preview results. It distinguishes a missing readiness run from separate Android evidence. All eleven result positions were verified in the replay. Removing or duplicating each result independently blocked the summary. The 55 local evidence checks passed.

Next verify the generated summary on this revision and record unavailable observations separately. Physical Android evidence, approved staging exercises and required sign-offs remain outstanding. No launch authority changed. G1–G7 OPEN. NO-GO.

### G6 · Require valid sender quota history across message adapters

[9822889](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/98228890e0864e2b28becb0cd418b545d56588a1) passed [305 checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50507112128/job/155843026811) with zero skips. Replaying its numbered outcomes produced 73 owner-review references across G1–G7.

The isolated Firestore adapter already checked negative and fractional timestamps. The shared quota check accepted them through a second adapter. A failing regression reproduced that difference. The shared check now requires nonnegative integer milliseconds and checks every array position, including missing entries. The one-minute boundary and replay rules are unchanged.

All 18 local backend checks and 10 local emulator checks passed. The two-client rehearsal kept the damaged history intact, then recorded the second message exactly once after fixture correction. Next verify both [quota results](phase78-8-review-handover.md#g6-owner-check-on-samsung) in Actions. No external delivery or real records were involved. Messaging, media and payments remain disabled. G1–G7 OPEN. NO-GO.

### G7 · Separate first and subsequent booking bursts

[7b13ab7](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7b13ab7c1a12d6e1c41d6a0aa16a80d079c78f3a) passed [306 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50507503796/job/155844223897), [18 message backend checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50507503769/job/155844223805), [six chat foundation checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50507503790/job/155844223679) and [ten emulator checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50507503768/job/155844223728). The damaged quota case passed across both clients.

[Three local groups](phase78-7-performance.md#compare-first-and-subsequent-100-client-bursts) showed full receipt p95 over the proposed 1,000 ms in three of three first bursts and two of six subsequent bursts. A separate 12-handler diagnostic took 1,623.03 ms p95 and was discarded. All ten 100-client bursts passed integrity, retry and fresh booking checks. No application change. Next isolate socket acceptance and HTTP dispatch on matched requests. No larger load or staging action. G1–G7 OPEN. NO-GO.

### G7 · Match socket and HTTP timing to slow booking receipts

[0a3dbf9](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/0a3dbf9ead914aac359f4ffd08ef0637f7113a26) recorded the previous diagnostic. No push workflow was observed for that documentation revision.

Eight focused observer tests passed locally. [Six isolated 100-client bursts](phase78-7-performance.md#match-connections-to-the-slowest-booking-receipts) matched all 30 tail receipts. Four bursts missed the proposed one-second p95. The server connection event to HTTP callback averaged 2.62–23.18 ms across the six tail groups. Five groups spent most of the time before the connection event and one in request processing. Integrity, replay and fresh booking recovery passed in every burst.

Next verify the observer in Actions and distinguish client connection timing from server scheduling. No runtime change or larger load. G1–G7 OPEN. NO-GO.

### G7 · Compare client and server observations on two Node versions

[217b41c](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/217b41c20c9493bcf99270405bf77741b1d460ad) passed [307 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50508324015/job/155846751769) with no failures or skips. The socket matching regression passed.

[Six isolated bursts](phase78-7-performance.md#compare-client-and-server-connection-events) matched all 600 client requests. The longest mean interval for each slowest group was between client header dispatch and the server connection event. Both fresh Node runs on each version exceeded the proposed latency target. All reconciliation and recovery checks passed. The temporary observer was removed. No application, runtime or threshold change. Keep 500 and 1,000 clients on hold. Next review outstanding owner decisions and available isolated evidence without repeating the same benchmark. G1–G7 OPEN. NO-GO.

### G3 · Check the rules files behind the owner and website results

[33412c9](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/33412c9f70fa73a001e0345800e2d4802b18ada1) recorded the client timing evidence. No push workflow was observed for that documentation revision. All seven gates still require external evidence or decisions documented in the [handover](phase78-8-review-handover.md#seven-launch-gates).

The client jobs printed local checksums without checking the [reviewed values](BOUSTIO-FIRESTORE-OWNER-CHECKS.md#check-on-samsung). Both fixtures now check the emulator configuration and corresponding rules file before running client assertions. The offline regression rejected swapped paths, swapped files and missing checksums. Separate local Firestore emulators passed nine root checks and four website checks with zero skips.

Next verify both client suites and the G3 summary in Actions. The staging database identity, published revision and publication date still need an owner observation. No published rules, permissions or data were accessed or changed. G1–G7 OPEN. NO-GO.

### G6 · Reconcile customer references before direct charge settlement

[889b814](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/889b814bf112f0e47b0a0fa1bf545015189d7d8e) passed [308 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50509043452/job/155848988859) and [9 root and 4 hosting checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50509043415/job/155848988753) with zero skips and matching rules digests. Published Firestore rules remain unverified.

An offline payment intent and its expanded charge could identify different customers. The new regression reproduced that mismatch. The simulator now checks both explicit references before queueing or settlement, without using the platform billing customer. Matching expanded and plain IDs, guest checkout, correction with the same event ID and duplicate handling passed before and after binding. Node 22 passed all 84 payment tests with zero skips.

Next verify the [G6 evidence](phase78-8-review-handover.md#g6-refund-check-on-samsung) in Actions. Provider verification and approvals remain outstanding. No live services or records involved. G1–G7 OPEN. NO-GO.

### G6 · Reject incomplete message text before Firestore encoding

[9358b07](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/9358b075c324ce578c73d0f830cb84b60a69a1a5) passed [84 offline payment checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50509559743/job/155850587961), including the customer reconciliation regression, with zero skips.

A split calendar emoji reached the local Firestore emulator and caused an invalid UTF-8 RPC error. Text validation now rejects lone surrogates before opening a transaction. A complete emoji at the 4,000-unit limit passed. A corrected send using the same request ID and a replay from a second client left one message and one quota entry.

Local Node 22 passed 24 offline checks and 11 Auth and Firestore emulator checks without skips. Next verify both [messaging jobs](phase78-8-review-handover.md#g6-owner-check-on-samsung) on this revision. The legacy smoke workflow still lacks its prerequisites. No outbound delivery, live account, rules or deployment changes. G1–G7 OPEN. NO-GO.

[24a924b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/24a924be6101900655e00688fc546a26a5486a5f) passed [309 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50509968757), [19 backend checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50509968793) and [11 emulator checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50509968710). The separate [foundation job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50509968705/job/155851863003) rejected a provider name in the new validation comment. Reproduced locally and changed only the comment in the module. All 30 offline messaging checks now pass, including the unchanged isolation check. Verify all four workflows together before using this revision for owner review.

### G6 · Recover the last message after a lost acknowledgement

[Correction d1ead9d](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/d1ead9d62bda8343d597bf49a999ff818bfab3de) passed all three triggered workflows. [Foundation](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50510113549) passed 6 checks, [readiness](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50510113605) passed 309 and [transactions](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50510113536) passed 11. The standalone backend workflow did not rerun. All 19 backend test names passed within readiness.

The previous interruption test stopped before commit. A new [emulator check](../tests/message-transactions.emulator.cjs) drops the reply after the tenth message commits. A second client recovered the original receipt while new sends were rate limited and again after the window advanced. Changed text was rejected. The stored message update time and the new window's quota were unchanged by replay.

All 12 local emulator checks passed with zero skips. Next check the transaction job for this revision. Transport delivery, retention, moderation and the legacy Functions smoke prerequisites remain unverified. No runtime or policy change. G1–G7 OPEN. NO-GO.

### G7 · Verify a reschedule held in the SQLite write-ahead log

[Message recovery a09204c](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a09204c3f5c52b061ba2bd3f8a2e2da9ee8f2ec5) passed [12 emulator checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50510407739), [19 backend checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50510407719) and [309 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50510407687), including recovery of the last quota slot in the emulator.

A [new synthetic recovery check](phase78-5-recovery.md#check-a-reschedule-in-the-sqlite-write-ahead-log-on-samsung) showed that a main-file copy could pass database integrity with matching counts and still omit a committed reschedule. Full comparison rejected the stale time. A second connection captured the committed change while a cancellation was pending. It excluded the uncommitted cancellation and matched the source after rollback.

All 29 local Node 22 recovery checks passed without skips. Next verify the readiness job. No installed app or real backup was accessed. Approved recovery limits, an isolated witnessed service restore and rollback remain outstanding. G1–G7 OPEN. NO-GO.

### G7 · Match recovery plans and reports by a visible exercise identifier

[971641f](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/971641f1a2ddc6d16994feaee63bba3bebb54829) passed [310 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50510757142/job/155854304481) with zero skips, including the SQLite write-ahead log snapshot.

A synthetic plan and report containing the same zero-width run ID reached review. Recovery now uses the same identifier check as stop and rollback evidence. Matching identifiers containing whitespace, controls or formatting characters leave the scope incomplete. No release decision or authorisation changed.

All 27 local recovery objective, stop deadline, rollback inventory and handover checks passed. Next verify readiness and the [owner check](phase78-5-recovery.md#compare-recovery-time-and-recovery-point-on-samsung) on this revision. Approved exercise limits and a witnessed service rehearsal remain outstanding. G1–G7 OPEN. NO-GO.

### G7 · Reconcile stop reports against separate worker inventories

[99b361b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/99b361b8e1994a5ab3067bebaf45ab6ad5ef70ec) passed [311 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50510907524/job/155854764583), including the recovery run ID check, with zero skips.

A synthetic 500-user report omitted one worker from both the reported roster and exits. The previous evaluator accepted it despite a separate two-worker inventory. Both ramp reviews now compare supplied inventories with the run, stop instant and reported workers. Missing or inconsistent coverage stops the review before the next stage. Historical reports without inventories cannot establish roster completeness.

All 54 local evidence and handover tests passed. Next check the [worker omission regression](phase78-4-cloud-stop-verification.md#compare-the-worker-inventory-on-samsung) in Actions. No load was dispatched. Independent observations, alert delivery, approved limits and real stop confirmation remain outstanding. G1–G7 OPEN. NO-GO.

### G7 · Exercise simultaneous competitors in the local booking benchmark

[ec8f7b8](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ec8f7b8ec48963e5b122d4db451e1ef79126aef5) passed [312 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50511198880/job/155855682205) with zero skips, including the missing worker regression.

The original 100-client order separated winners and conflicts by dispatch position. An optional [paired mode](phase78-7-performance.md#separate-dispatch-order-from-booking-outcome-at-100-clients) kept the same workload and exercised 50 queued identity rechecks in each paired run. Nine local timing tests passed. Fresh receipt p95 was 1414.96 ms in the original mode and 1487.10 ms paired. Both passed integrity and recovery but missed the proposed 1000 ms target.

Verify the dispatch regression in Actions. Larger stages remain on hold. No booking implementation, policy, limit or cloud configuration changed. G1–G7 OPEN. NO-GO.

### G5 and G7 · Preserve active same-slot requests across wait timeouts

[6fcc9b1](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6fcc9b1fe28cebeab763a718322d7bccf4a032d8) passed [313 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50511738701/job/155857332207), including paired dispatch, with no skips.

A failing regression showed that a second request could time out waiting, finish first and remove the original request from queue tracking. A third request then started immediately. The isolated scheduler now counts active requests and wakes waiters in order when the slot is idle. The one-second wait limit, identity checks, scheduling cap and Firestore transactions are preserved.

Five local queue tests and nine booking and identity checks passed. [Paired receipt p95](phase78-7-performance.md#check-same-slot-requests-after-a-timeout) was 1649.86 ms. No speed gain claimed. Next verify hosted readiness and emulator results. Keep larger stages on hold. G1–G7 OPEN. NO-GO.

### G5–G7 · Include the new regressions in the Samsung review

[a341e5f](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/a341e5fc4179ecdce14ce44155455634089b84a5) passed [315 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50512147339/job/155858590012), [disabled package verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50512147347/job/155858590224) and the [SDK emulator job](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50512147347/job/155858589935). The latter included nine booking checks, the failed timeout recheck and a successful Android calendar read using local Auth.

The [owner review](BOUSTIO-OWNER-REVIEW.md) now links six topics to the exact reviewed revision. Seven additional results cover both queue completion orders, message text, recovery IDs, SQLite rescheduling, worker inventories and paired dispatch. Replaying the 315 numbered outcomes and totals locally resolved all 82 required references. All 13 handover checks passed, including missing and duplicate results and revision-specific headings.

Next verify the generated summary against its own Actions run. These results cannot substitute for owner observations, independent verification, physical device evidence or approved staging exercises. G1–G7 OPEN. NO-GO.

### G5 · Reject incomplete calendar snapshots before Android delivery

[ee08681](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/ee0868137791216d5d8e123ad14d7a56c32c3d9a) passed [316 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50512986051/job/155861187284) with zero skips. Replaying the numbered outcomes and totals resolved 82 review references.

An injected snapshot reporting one appointment but supplying no documents returned a successful empty calendar. Both isolated adapters now reject inconsistent counts and missing documents before projection. A genuine zero remains valid. The same limit and read-only scope apply. This fixture does not establish that Firestore has returned such a mismatch.

All 24 local adapter, calendar and service checks passed. The local SDK rehearsal returned 500 distinct appointments and refused an incomplete view at 501, leaving all records in the disposable database intact. Next verify the [calendar checks](phase78-8-review-handover.md#g5-calendar-completeness-on-samsung) in Actions. Physical device and staging evidence remain outstanding. G1–G7 OPEN. NO-GO.

### G2, G3 and G5 · Tie browser outcomes to the reviewed revision

[52e685b](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/52e685bdc5e5fd73d549a60bbb43d295f7f42a2f) passed [318 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50513380098), [booking writer checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50513380133), [SDK and Android calendar checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50513379993/job/155862413301), [shared staging checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50513380077) and [Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50513380893). The [offline APK](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50513380893/job/155866423644) lacks network permissions. Physical reconnect remains unverified. GitHub reported [browser success](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50513380112/job/155862412236) including the separate revocation step. The connector could not retrieve its detailed log.

The [Samsung instructions](customer-account-launch-gates.md#review-automatic-clearance-after-emulator-revocation-on-samsung) now cover a compact browser summary. The workflow records engine names only after each existing assertion group succeeds. A new check requires all four outcomes in all three engines at the job revision before writing the summary. No raw test data is copied. Both offline renderer tests passed and the embedded browser script passed syntax validation.

Next verify the new workflow step and the existing browser assertions in Actions. Staging expiry, physical handset evidence and qualified review remain outstanding. G1–G7 OPEN. NO-GO.

### G4 · Include emulator and staging preview dependencies in Android review

[f1ff036](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/f1ff03622767f5b34955deefdbafde2588091531) passed [318 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50515104408), [shared staging verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50515104437), [Android verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50515104440) and [browser verification](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50515104377/job/155867727970). GitHub reported success for the new four-check, three-browser summary step. The connector did not return the full browser log.

The provider inventory omitted the network emulator and staging preview classpaths. The added test reproduced the missing configurations. The inventory now validates five app reports and the separate staging SDK preparation report before printing any provider results. All ten local parser tests passed. A synthetic CLI check matched six reports and printed no results when the last report was incomplete.

Next verify the [six Gradle reports](phase78-8-review-handover.md#g4-owner-check-on-samsung) in Actions. No app, provider or Firebase settings changed. Registration, initialization, real attestation and device support decisions remain separate. G1–G7 OPEN. NO-GO.

### G7 · Keep the pilot scope, stop criteria and fallback separate

[168f347](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/168f3478be0d5d6dfe6ae5789f55ab3f8402c275) passed [319 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50516658024/job/155872573204) and [10 inventory tests](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50516657974/job/155872572289) without skips. None of the six Gradle reports included the debug or Play Integrity provider. Distribution and attestation decisions remain open.

The offline pilot checklist could report completion without three decisions listed in the handover. A synthetic regression reproduced that gap. [Pilot scope, stop criteria and manual fallback](phase78-9-pilot-readiness.md#review-the-pilot-safeguards-on-samsung) now each require their own recorded flag. All 33 local pilot and handover tests passed. No flags were set for an actual pilot.

Next verify the updated G7 summary in Actions. Consent, an agreed scope, fallback rehearsal and separate approvals remain outstanding. G1–G7 OPEN. NO-GO.

### G3 · Compare the Android backup candidate separately

[Previous pilot safeguards](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/c6d751b9fae58a0d829029ed3b9243268c76f857) passed [323 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50516962720/job/155873523987) with no skips. No pilot was authorised.

The owner supplied release metadata for both staging databases. The pasted backup and booking-mode clauses resemble Phase 57.9 and differ from the root reference. Keep all three [rules references and the owner source comparison](BOUSTIO-FIRESTORE-OWNER-CHECKS.md) separate. Add coverage for the checksum helper and guide to Firestore CI. In fresh local demo emulators, root passed 9 tests, hosting 4 and the candidate 10, including rollback across migration and a backup retry. Two offline preflight tests passed. Mock release metadata checked the comparison steps. No published source was fetched.

Next inspect the hosted suites, confirm the two source digests privately and obtain separately approved staging evidence. No rules, deployment or cloud changes. G1–G7 OPEN. NO-GO.

### G5 · Drop interrupted calendar pages before assembling the schedule

[19c6bcb](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/19c6bcb7f2e4278b04196c1ad5604bb8560e10fd) passed [324 readiness checks](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50549259253/job/155974399843) and [root 9, hosting 4 and candidate 10](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50549259254/job/155974399826). All three hosted checksums agreed with the local files. Staging source comparison remains outstanding.

A damaged final page could end a calendar sequence on a valid prefix. One of 17 isolated Java tests reproduced this. Both paths now check the complete original text before using a parsed object. The failed sequence cannot finish or accept a retry in place. A fresh two-page retry succeeds. All 17 local tests passed after the fix. The owner chose Google Play only, with signing and provider decisions still pending.

Next verify [Android calendar recovery](phase78-8-review-handover.md#g5-interrupted-calendar-responses-on-samsung) in Actions. No physical handset, deployment or service activation. G1–G7 OPEN. NO-GO.

### G5 · Require complete booking snapshots before treating records as absent

[b3431e5](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/b3431e50206a784f05ba94fd31f4ec9eb6a0c08a) passed [staging readiness 50549568575](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50549568575), [unified calendar 50549568572](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50549568572), [disabled backend 50549568594](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50549568594) and [offline build 50549568555](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50549568555). The emulator lifecycle log confirmed background, resume, close and reopen. This does not establish handset behaviour.

Two injected failures reproduced missing booking snapshot metadata being interpreted as a free slot or missing record in the emulator adapter. Only explicit absence now represents a missing document. Missing bodies stop single and batched operations before writes. The focused unit suite passed 21 checks and fresh Auth and Firestore demo emulators passed nine handler checks including contention, retry and cancellation. No application data or real permissions were used.

Next review hosted transaction checks. Physical reconnect, production separation and required approvals remain outstanding. G1–G7 OPEN. NO-GO.

### G6 · Defer recovery while uploads are pending

[6b11012](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6b11012ab6feea1115bf8dd18b3d51032baca9cc) passed [Boustio integration readiness 50550352238](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50550352238) and [Disabled staging backend package 50550352149](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50550352149).

Six synthetic fault cases exposed unsafe recovery assumptions involving unfinished uploads, timestamps, unrelated objects, sweep options and generation numbers. [The disabled emulator module](../security/phase59-14-crash-recovery.md) now defers the whole conversation when an upload is pending. Dry-run verification preserved both the linked and unlinked fixtures in an idle thread. All 11 local checks passed, including six with in-memory dependencies. Only test doubles exercised non-dry-run options. No deletion enabled.

Next check the hosted Firestore and Storage suite. Cross-process coordination, media validation, retention and live delivery remain outside these results. G1–G7 OPEN. NO-GO.

### G7 · Reconcile every synthetic booking replay fingerprint

[8e6aa05](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/8e6aa051a0394e8ac996d56f7560135c9329126e) passed [Boustio Phase 59.14 crash recovery emulator 50551193623](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50551193623) and [Boustio integration readiness 50551193552](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50551193552).

A stored acknowledgement could pass reconciliation even with the wrong replay fingerprint. The [updated integrity comparison](phase78-7-performance.md#verify-recovery-for-every-accepted-booking) now checks each accepted request and the separate recovery booking. The readiness summary requires this check and all three incomplete booking snapshot cases. Local results were 14 burst and integrity checks plus 40 handover and performance checks, all passing.

One paired demo reached 100 client requests in flight. It reconciled 50 visits, 50 matching receipts and 100 locks with 50 expected conflicts, no unexpected results and successful replay and recovery. Full receipt p95 was 1,262.70 ms. This misses the proposed 1,000 ms. No larger test, cloud load or performance approval. Next inspect the hosted readiness summary and keep 500 and 1,000 on hold. G1–G7 OPEN. NO-GO.

### Overnight evidence and Samsung checks

[22fc70d](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/22fc70d6511cc1d5a08fcaaf167598178275cb6b) passed [Boustio integration readiness 50551359549](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/50551359549).

The final implementation run passed 328 checks with zero skips. The [overnight handover](BOUSTIO-OVERNIGHT-HANDOVER.md) links all 11 successful push workflows and records local failures, corrected cases, the missed latency target and remaining approvals. Start with the read-only staging source comparison. Confirm alert delivery and stop controls independently. No larger test, pilot or release authorised. G1–G7 OPEN. NO-GO.
