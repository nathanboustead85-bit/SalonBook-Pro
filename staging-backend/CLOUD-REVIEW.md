# Staging backend cloud review — blocked
Project: boustio-staging (1035453677284). Region: europe-west2.
Runtime identity: boustio-staging-calendar@boustio-staging.iam.gserviceaccount.com.
Candidate roles: roles/datastore.viewer and roles/firebaseauth.viewer (includes firebaseauth.users.get). Neither is granted by this change. Firestore viewer is not collection-scoped; verify synthetic-only database before granting. Verify actual transaction and revocation lookup permissions.
Sources: https://docs.cloud.google.com/functions/docs/concepts/iam and https://docs.cloud.google.com/iam/docs/roles-permissions/firebaseauth
## Evidence required before deployment
- Verify project and dedicated runtime identity, no user-managed keys, effective inherited roles and impersonation principals; no production access.
- Verify database contains synthetic fixtures only, direct client rules deny access, Auth provider and verified test users.
- Review build/deploy identity separately; no reuse of Hosting deploy identity. Verify exact actAs scope.
- Review App Check, quota and budget alerts, rollback and endpoint access.
- Private invoker remains mandatory for initial disabled deployment. Firebase ID tokens alone do not satisfy Cloud Run IAM; client transport requires separate reviewed design.
- Independent review and separate owner approval remain outstanding.
No cloud commands, grants, deployment, or activation are authorized by this document. All production gates remain open.
