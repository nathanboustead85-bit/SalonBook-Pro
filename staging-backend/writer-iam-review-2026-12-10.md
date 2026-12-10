# Writer IAM review — 2026-12-10

Owner console screenshots show the writer service account has one visible custom role, Boustio Staging Booking Writer, conditioned by SyntheticBookingWriterOnly:

```cel
resource.type == "firestore.googleapis.com/Database" && resource.name == "projects/boustio-staging/databases/boustio-synthetic"
```

The role lists exactly datastore.databases.get, datastore.entities.create, datastore.entities.get, datastore.entities.update. Delete and list are absent from this role. This is visual configuration evidence, not a complete effective or inherited grant audit.

Workflow 48494738833 authenticated the writer, verified synthetic single-document read and default database read denial (403). Database testIamPermissions returned HTTP 501; the permission probe remains failed, not waived. Policy Troubleshooter console did not offer Firestore or Datastore resource types.

Next: isolated emulator transaction regression tests may proceed without cloud access. Independent effective/inherited grant review and transaction SDK permission requirements remain unresolved. No cloud writes, deployment, activation, permission changes or launch gate closure authorised. Preserve DEV appointments and customer records.

## Follow-up verification

Run 48503455982, job 149003359720: writer identity verified, synthetic read HTTP 200, default read denied HTTP 403. Both database testIamPermissions requests returned HTTP 501. Effective IAM verification failed closed. Do not repeat this unsupported probe as a substitute for independent review.

Independent reviewer checklist: inspect complete project allow policies and conditional bindings for reader, writer and verifier; inspect service-account impersonation grants, group-derived access, applicable deny policies and inherited policies; evaluate the exact synthetic and default database resources for required and forbidden permissions; record reviewer identity, timestamp, source references, limitations and explicit findings. No additional grants to runtime identities are required or authorized for this review. If the reviewer cannot establish effective access, retain the blocker. No live mutation probes or deployment.

Emulator run 48497124286 passed both jobs, including conflicting request replay and Android delivery. Emulator evidence does not establish cloud IAM permissions.

## Owner console follow-up (08:31–08:49 UTC)
Policy Analyzer principal-only query scoped to Boustio Staging with resource and permission expansion returned visible rows for the expected custom role, including datastore.databases.get. Two inspected binding JSON views omitted the condition. Direct project IAM edit view subsequently showed one visible role with SyntheticBookingWriterOnly attached; condition editor confirmed the exact expression above. No changes requested. This discrepancy remains unresolved in analyzer output; neither the screenshots nor the read probes constitute independent effective write permission verification. Retain all activation blockers. Obtain authoritative version-3 project allow policy and independent review of applicable policies before activation.
