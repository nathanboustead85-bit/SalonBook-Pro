# Runtime independence and deployment audit
The existing GitHub independence gate requires real deployed website/backend verification, independent source and release backups, rollback and offline recovery. Current branch firebase.json contains Firestore rules and emulator configuration only; no hosting or functions declaration. Do not infer deployed runtime from this file.
Found legacy manual deploy-website.yml using a service-account secret and direct hosting deployment to salonbook-pro-ad5ff. Replaced with fail-closed workflow on this preparation branch only. Other branches and repository secrets unchanged; audit their active workflows before release. Production-deployment.yml is preparation-only and does not deploy.
Future approved isolated runtime test: identify hosting and backend endpoints, verify no GitHub API or Actions dependency in request path, observe synthetic bookings and reads while no Actions jobs run, verify independent uptime monitoring and offline recovery, retain independent release/source backups and rehearse rollback. Do not simulate production outage. Real runtime independence remains unverified; no deployment authorized.

## Review a rollback report offline

Use `reviewRollback(record)` in `security/phase78-evidence.cjs` to check an independently collected staging report. The general inventory tracks documentation only. This additional check compares both components and never contacts a service.

| Field | Evidence to supply |
| --- | --- |
| `environment`, `projectId`, `syntheticOnly` | `staging`, `boustio-staging`, `true` |
| `reference`, `reviewer` | Report reference and reviewer identifier |
| `previousWebsite`, `previousBackend` | Release IDs running immediately before the rollback |
| `targetWebsite`, `targetBackend` | Intended recovery versions from the release inventory |
| `observedWebsite`, `observedBackend` | Versions actually observed during the health check |
| `completedAt`, `observedAt` | Rollback completion and subsequent health observation timestamps with time zones |
| `websiteHealthy`, `backendHealthy`, `schemaCompatible` | Explicit boolean results from the recovery checks |

At least one component must have changed. Both observations must match their targets, including any component that stayed in place. Retain the underlying release and health records for independent verification. A consistent report cannot establish service health on its own or authorize deployment.
