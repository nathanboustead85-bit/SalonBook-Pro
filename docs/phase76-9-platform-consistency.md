# Platform consistency

Two verified synthetic businesses accept the same customer at the same time with identical appointment and request identifiers. Cross-business owner cancellation and spoofed actor reschedule must fail. Cancelling one business booking must leave the other record, locks and receipt intact. This tests booking isolation at the authenticated connector/backend boundary, not all customer directory or UI flows. Existing emulator and native regressions retained; no production access or deployment.
