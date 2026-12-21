# Read-only staging IAM review

Physical Samsung connectivity remains blocked. This review uses repository evidence and historical workflow results. It does not run cloud probes or grant approval.

## Evidence and gaps

| Evidence | Established | Still required |
|---|---|---|
| [Writer workflow run 48006201637](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/48006201637) | The federated writer identity passed named synthetic database create, read and update checks, named database delete denial, default database read denial and a non-creating conditional update denial on the default database. | Effective default database create and delete denial, transaction permissions and actual Functions runtime identity. A conditional update denial does not establish create denial. |
| [Tester IAM evidence](phase78-2-iam-runtime-evidence.md) and [runtime evidence](phase78-2-staging-runtime-evidence.md) | Historical tester federation and impersonation, selected metadata denials, a staging synthetic document GET denial and one combined negative federation case. | Individual negative federation cases and independent effective-access evidence for the reader, writer, verifier and deploy identities. The historical tester results cover a different identity. |
| [Hosting observations](../staging-hosting/MANUAL-SECURITY-EVIDENCE.md) and [static approval](../staging-hosting/STATIC-RELEASE-APPROVAL.json) | Owner-assisted inspection recorded a dedicated Hosting deployer and a Firebase Admin SDK project-level Token Creator grant. The review waiver covers the static Hosting release. | Independent evaluation of the Token Creator grant, impersonation and inherited/cross-project access. The static waiver supplies no backend or physical-demo approval. |
| [Reader plan](../staging-backend/permission-plan.json), [writer plan](../staging-backend/writer-permission-plan.json) and emulator regressions | Candidate identities, intended scope and synthetic isolation in code. | Published client rules and effective cloud permissions on the actual resources. The Admin SDK bypasses Firestore client rules. |

## Checks for an independent reviewer with existing read access

Use Cloud Asset Inventory or IAM Policy Analyzer for inventory and IAM Policy Troubleshooter for individual effective permission decisions. Record the exact principal, full resource, permission, relevant condition context, observed time, result and evidence reference. Treat indeterminate results, incomplete group expansion, unavailable ancestor policies and unsupported evaluations as open. Leave permissions as they are. Use policy evaluation for denied operations rather than attempting writes, creates, impersonation or deployment.

| Preflight check | Read-only procedure and pass evidence |
|---|---|
| `inheritedPolicy` | Inspect organisation, folder and project allow and deny policies and applicable principal access boundaries. Expand custom roles, group membership and conditional bindings. Record how each relevant grant is acquired, including inheritance and impersonation paths. |
| `runtimeIdentities` | Inspect existing Functions/Cloud Run service and revision metadata in staging, if present. Identify the actual calendar reader, restricted booking writer and separate auth verifier. Verify the configured runtime principals and project/database against the reviewed release. Missing runtime evidence stays open. |
| `calendarReader` | Evaluate the read-only transaction permissions on `boustio-synthetic` and denial of document create, update and delete for the calendar identity. Review any auth lookup separately from the reader's database permissions. |
| `bookingWriter` | Evaluate required named-database transaction permissions for the actual writer and denial of delete, Firebase user administration, IAM administration and service deployment. Confirm no broad inherited role expands its scope. |
| `defaultDatabase` | Evaluate `datastore.entities.get`, `datastore.entities.create`, `datastore.entities.update` and `datastore.entities.delete` on `(default)` for the reader and writer. Record each denied decision. Use no document data or live write probe. |
| `verifier` | Inspect verifier IAM and invoker bindings. Establish the minimum permission for revocation-aware user lookup, denial of unrelated user administration and Firestore access, and invocation limited to the approved service caller. |
| `impersonation` | Inspect key metadata and effective `iam.serviceAccounts.actAs`, token-creation and workload-identity grants. Review project-level Firebase Admin SDK Token Creator and inherited access paths. Check distinct Hosting, CI, build, runtime and deploy principals and the resource scope of deployment identity grants. |
| `federation` | Compare existing provider mappings and conditions to the exact repository and owner IDs, branch, environment, workflow and event. Review evidence for separate negative cases. Record missing runtime results as open without dispatching new cloud probes under this review. |
| `protectedProjects` | Evaluate resource-level access and impersonation paths for all scoped identities against protected DEV and production. Use IAM policy metadata only. No document or customer record reads. |
| `clientRules` | Inspect published rules revision and database association, synthetic-only boundary and direct client denial evidence. Reconcile older console observations with the published revision. |

The offline preflight expects `iamEvidence` to identify the staging project, named database, the three service account fields (`readerIdentity`, `writerIdentity`, `verifierIdentity`), an independent reviewer, a UTC observation timestamp and a review reference. Each listed check needs a verified result and a reference. The owner approval must be separate, scoped to the synthetic physical demo and tied to the same review. These fields record evidence. The preflight does not authenticate attestations or query cloud IAM. Keep them unset until verified.

Other preflight blockers include approved staging HTTPS and synthetic authentication evidence, named-database isolation and effective writer permissions, independent sign-off and separate activation and deployment authorisation. App Check, budget alert delivery and rollback controls remain open. Public bookings, payments, messaging and DEV migration stay disabled. Preserve both original DEV appointments, customer records, the design and all seven open launch gates.
