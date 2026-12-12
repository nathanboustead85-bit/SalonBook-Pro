# High-priority deferred commercial features

Owner requested both features on 11 December 2026, towards the end of development, before final production readiness and commercial launch. Do not interrupt current reliability/security work.

## Boustio Smart Import
Owner-authorised CSV/Excel migration from Fresha and other platforms where supported. Customers, services, pricing, staff and appointments where available; preview, validation, duplicate prevention, conflict protection, interruption recovery, privacy and tenant isolation. No unauthorised bulk copying or publication. Verify actual export formats before implementation.

## Boustio Shop
Optional business storefront on its Boustio website: merchandise, photos, descriptions, prices, stock, basket, checkout, collection/delivery, discounts, receipts, orders, employee permissions and reporting. Payment provider integration subject to separate review and approval. Proposed commission-free Boustio sales; processing fees may apply.

Both are intended for the £24.99 Premium package. Complete and test both before final launch review. Preserve premium teal-and-white design, existing tests, original DEV appointments and customer records, and all seven launch gates. Use isolated emulators; no deployment, live payments or cloud permission changes authorised by this document.

Status — Both features have isolated Android implementations. Commercial launch scope remains incomplete. See the [integration audit](integration-readiness.md) for tested capabilities and outstanding checks.

### Individual subscriber shops

Every eligible subscribing business must be able to enable its own branded shop at `/shop/{business-slug}/`, linked from its booking page. Keep products, baskets, stock, orders, customer history and reporting scoped to that business.

The website currently includes two isolated synthetic storefronts at `/shop/kody-blends/` and `/shop/demo-boustio/`. The sample dashboard manages Kody Blends only. Shop data lasts for the browser tab session and is independent of the dashboard's optional diary recovery. Use fictional product data only. Packaging illustrations, prices and delivery fees are samples.

Before launch, verify server-side subscription checks, shop provisioning and publication, authenticated owner and employee access, cross-business denial, transactional stock across devices, customer-specific receipts and history, product media and fulfilment. Browser storage and URL routing alone provide no production authorisation. No real payments or deliveries are enabled.

### Individual subscriber shops in the Firebase emulator

Completing a new synthetic business setup creates a private catalogue at `/shop/test-<business hash>` under the local hosting emulator. Each owner can edit their products in business setup and toggle the public preview. The API checks the current trial or active subscription on every request. Expiry hides the catalogue without erasing it. Retrying setup cannot extend the trial.

Employee API access requires the matching business claim and an active membership with `SHOP_READ`. Editing requires `SHOP_PRODUCTS` as well. Only the owner can open or close the whole preview. Public responses exclude hidden products, exact stock counts and private account details. Orders, payment processing and live subscription provisioning remain disabled.

## Owner-approved payments

Follow the [payment architecture](BOUSTIO-PAYMENT-ARCHITECTURE.md) and [development roadmap](BOUSTIO-DEVELOPMENT-ROADMAP.md) for all subscription, booking and individual shop payment work.
