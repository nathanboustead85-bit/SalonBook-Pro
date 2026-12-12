# Boustio integration readiness • 12 December 2026

**Launch decision — hold.** Source review began at `685936024c88d48732af1496a60925dfeb12fe87` on `boustio-release-integration`. The review covered the repository tree, workflow inventory, Android source, selected tests, launch evidence and commercial requirements. No live service, cloud settings or customer records were changed.

## What the numbers measure

| Measure | Evidence | Interpretation |
|---|---|---|
| Offline safeguards | [66 passed, 0 failed, 0 skipped](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/48985688159) | These tests verify local safeguards and refusal to self-authorize. |
| Staging gates | [0 of 7 closed](../security/phase51-consolidated-gates.json) | G1–G7 remain OPEN with no independent approval recorded. |
| Independent launch evidence | [0 of 14 verified in the handover](phase78-8-review-handover.md) | Separate inventory. Do not add these to the seven staging gates. |
| Mandatory commercial feature sample | 10 of 20 checks demonstrated locally (50%) | Equal-weight scope sample below. Partial work receives no credit. |

The earlier 80% overall estimate has no agreed denominator. None of these measures estimates total development effort or time remaining. A green build alone cannot authorize a release.

## Mandatory commercial features

The [commercial brief](pre-launch-commercial-features.md) remains the scope reference. Each numbered item counts once. Evidence means an implementation in the isolated branch with relevant automated coverage. Outstanding includes work that could not be verified in the intended product.

### Smart Import • 5 of 10

[Implementation](../app/src/main/java/com/salonbook/pro/SmartImport.kt) · [Tests](../app/src/test/java/com/salonbook/pro/SmartImportTest.kt) · [Run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/48979790807)

1. Demonstrated — bounded customer CSV parsing.
2. Demonstrated — automatic and manual column mapping.
3. Demonstrated — preview, validation and skipped rows.
4. Demonstrated — duplicate checks against profiles, diary names and earlier rows.
5. Demonstrated — append and guarded undo including linked-record checks.
6. Outstanding — verified representative vendor exports and Excel workbook handling where supported. A CSV MIME association does not demonstrate workbook parsing.
7. Outstanding — service catalogue and pricing migration.
8. Outstanding — staff migration.
9. Outstanding — appointment migration with relationship and scheduling conflict checks.
10. Outstanding — end-to-end interruption recovery and tenant isolation verification with synthetic fixtures.

### Boustio Shop • 5 of 10

[Implementation](../app/src/main/java/com/salonbook/pro/PracticeShop.kt) · [Tests](../app/src/test/java/com/salonbook/pro/PracticeShopTest.kt) · [Run](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/48979790752)

1. Demonstrated — local products, prices and stock movements.
2. Demonstrated — multi-product basket and practice checkout.
3. Demonstrated — order receipts and linked customer histories.
4. Demonstrated — returns, refunds and restocking.
5. Demonstrated — cost, supplier and sales reporting.
6. Outstanding — optional public business storefront with product photographs and descriptions.
7. Outstanding — customer checkout with collection and delivery fulfilment.
8. Outstanding — customer-facing discounts and order lifecycle verification.
9. Outstanding — enforced employee permissions and tenant separation across the storefront.
10. Outstanding — end-to-end commercial checkout and reconciliation evidence. Provider integration needs separate review and approval.

## Workflow review

The [initial scan](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/48985605641) inspected 476 workflow sources and flagged 25 for review. The scanner matches selected task names, including examples and aggregate tasks. It does not execute every workflow. The last 100 integration runs sampled before this audit covered 15 distinct workflow names. Historical branch filters and pinned checkouts limit what can be inferred about this branch.

The integration workflow runs existing offline tests on the integration revision. The older Phase 78.1 workflow targets its own branch. Fourteen Phase 54–56 and 58 recovery workflows now specify Standard release or debug unit tests, keeping the original filters. Eleven scan hits remain for review when their targets change — four separate staging-module workflows, five historical pinned checkouts and two aggregate assembly workflows. These are not eleven observed failures.

## Release work in order

1. Use synthetic data to test the missing migration and storefront paths. Keep isolated practice payments, messaging and customer consent previews disabled for real use.
2. Verify Android navigation, calendar, payments, import undo and Shop checkout on small and large screens with enlarged text, keyboard and screen reader. Capture evidence for the exact build. Protect the chosen **10/10 premium teal-and-white design** — rounded cards, subtle shadows, readable type, professional icons, generous spacing and consistent navigation. The [design source](../app/src/main/java/com/salonbook/pro/BoustioDesign.kt) is the baseline. Visual acceptance is outstanding.
3. Follow the [Samsung acceptance plan](shared-staging-physical-acceptance.md) only when its prerequisites are independently satisfied. Firebase Support's response is pending according to the owner. No staging verification is inferred.
4. Resolve the [commercial integration gaps](phase75-14-commercial-audit.md) and [independent evidence requirements](phase78-8-review-handover.md), including security review, IAM, denial tests, budget and alerts, monitoring, worker cancellation, recovery, rollback, runtime, load and pilot approval. Keep all launch flags unchanged.
