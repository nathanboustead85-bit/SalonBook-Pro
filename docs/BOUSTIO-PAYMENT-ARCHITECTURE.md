# Boustio payment architecture and commercial policy

**Owner approved · 12 December 2026 · Permanent requirement**

**Your business. Your money. Your choice.**

This decision governs onboarding, product copy, financial reporting and future provider work. Changing the price, commission model, funds flow or provider choice requires an explicit owner decision. The [delivery roadmap](BOUSTIO-DEVELOPMENT-ROADMAP.md) tracks readiness. Approval of the architecture grants no authority to activate payments.

## Separate money flows

| Flow | Destination | Rules |
| --- | --- | --- |
| Premium subscription | Boustio through Stripe Billing | £24.99 GBP per month after one 30-day free trial. Automatic monthly renewal, invoices, failed payment recovery, payment method updates and cancellation through hosted interfaces. |
| Customer payments | The individual business through its chosen provider | Zero Boustio booking commission and zero Boustio Shop commission. No Boustio custody, platform application fees or compulsory provider. Standard third-party processing fees may apply. |

Keep platform customers, invoices, signing secrets, account mappings, idempotency keys, event receipts, permissions, reconciliation and revenue reports separate from each business's sales. A salon payment cannot unlock Premium. A subscription invoice never counts as salon turnover. Preserve records on cancellation. Never restart the trial on a retry or use a browser redirect as proof of payment.

## Registration and choice

Offer salons, barbers, nail technicians and beauty professionals their existing provider or terminal, Stripe, Square, SumUp, PayPal, Worldpay, another external provider, cash, bank transfer or setup later. A preference grants no payment authority. External payments need manual recording with an authorised actor and audit trail. Label a method integrated only after implementation, end-to-end verification and business-specific onboarding. Allow businesses to retain their own arrangements.

Apply Boustio Signature Design 1.0, [the owner-approved visual target](BOUSTIO-WEBSITE-VISUAL-TARGET.md), premium teal and white, consistent icons, typography, spacing and responsive layouts on Android, tablets and web.

## Integration contract

Stripe Connect direct charges are the first online business integration. Create the hosted checkout on the verified connected account belonging to the business. Never route proceeds through a Boustio balance. Reuse a modular interface for deposits, full appointment balances, shop purchases and tips, payment history, refunds, reporting and reconciliation. Refund against the same account and original charge. Reconcile gross receipts, tips, refunds, provider fees and net settlements separately in integer minor units. Show manual records separately from verified settlements.

The server authenticates the principal, verifies ownership or current employee permissions, binds the business and provider account, and recomputes amounts from trusted records. Never accept a client-supplied paid flag, amount, account or role. Never collect or store raw card details. Use provider-hosted interfaces and keep credentials outside source, clients, logs and receipts.

Persist intent and idempotency keys before dispatch. On interruption reconcile with the provider before any retry. Verify the original webhook bytes, endpoint signature, timestamp, mode, event identity, account, object, currency, amount and valid transition. Atomically deduplicate events with ledger changes. Reject replays, stale status changes and cross-business references. Keep an auditable history with minimised data. Fail closed on uncertainty.

Only isolated environments and provider sandboxes are permitted. No live payments, production deployment, cloud permission changes or launch gate changes. Preserve existing tests, protections, DEV appointments and customer records.

## Appointment deposits · approved 13 December 2026

Default to 25% of the agreed appointment price. Each business controls its own percentage. Preserve the terms already agreed for existing bookings. A £65 appointment at the default rate requires £16.25 upfront and leaves £48.75. Tips are separate.
