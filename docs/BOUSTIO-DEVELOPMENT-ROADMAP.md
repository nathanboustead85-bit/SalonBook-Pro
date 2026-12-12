# Boustio development roadmap

Owner target for total completion **24 January 2027**. This is a planning target. It grants no launch approval. Follow the [permanent commercial requirements](BOUSTIO-PAYMENT-ARCHITECTURE.md).

| Priority | Isolated work | Evidence still required |
| --- | --- | --- |
| 1. Stripe Billing | Reuse the commercial policy and lifecycle. Exercise hosted subscription requests, trial, invoice failure, recovery, renewal and cancellation locally. | Test-mode price and portal configuration, durable subscription and invoice mapping, authentic signed deliveries, dunning and trial clock tests, payment method changes and entitlement reconciliation. |
| 2. Provider freedom | Test registration preference storage and the Android local profile. Default to setup later. | Authenticated Android synchronisation, audited manual payment entry and correction, device and accessibility checks. |
| 3. Stripe Connect | Exercise direct account routing, idempotent retries, refunds and event isolation with local fixtures. | Test account onboarding and capabilities, hosted checkout, remaining balances, tips, partial refunds, disconnected recovery, durable webhook inbox and settlement reconciliation across multiple businesses. |
| 4. Business reporting | Keep practice orders separate from money received. | Date filters, product costs and profitability, trends, financial exports and fee reconciliation. |
| 5. Mandatory pre-launch work | Continue [Smart Import and individual Boustio Shop](pre-launch-commercial-features.md) and the approved responsive website. | Import recovery and tenant isolation, order fulfilment and stock, provider sandbox evidence, complete security and regression review. |
| 6. Further native providers | Evaluate after Billing, choice and Connect. | Independent provider verification before advertising any integration. |

Local fixtures do not establish provider readiness. Keep all seven launch gates OPEN. Firebase Support's staging permission response remains a dependency. Continue isolated work while waiting. Review the January forecast weekly against test evidence, provider access and remaining integration work.
