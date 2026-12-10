# Writer IAM review — 2026-12-10

Owner console screenshots show the writer service account has one visible custom role, Boustio Staging Booking Writer, conditioned by SyntheticBookingWriterOnly:

```cel
resource.type == "firestore.googleapis.com/Database" && resource.name == "projects/boustio-staging/databases/boustio-synthetic"
```

The role lists exactly datastore.databases.get, datastore.entities.create, datastore.entities.get, datastore.entities.update. Delete and list are absent from this role. This is visual configuration evidence, not a complete effective or inherited grant audit.

Workflow 48494738833 authenticated the writer, verified synthetic single-document read and default database read denial (403). Database testIamPermissions returned HTTP 501; the permission probe remains failed, not waived. Policy Troubleshooter console did not offer Firestore or Datastore resource types.

Next: isolated emulator transaction regression tests may proceed without cloud access. Independent effective/inherited grant review and transaction SDK permission requirements remain unresolved. No cloud writes, deployment, activation, permission changes or launch gate closure authorised. Preserve DEV appointments and customer records.
