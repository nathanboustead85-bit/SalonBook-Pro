# Unified integration

Local preflight is invoked before initializing Firebase. Existing native JVM connector creates a booking through authenticated loopback HTTP, business web connector reschedules and cancels it, then customer request contract submits a new booking into the released slot and business connector reschedules and cancels it. Checks revisions, replay, ownership, receipt and lock totals. This is connector-level integration, not running full Android or customer browser UI. No cloud staging, deployment or real records.
