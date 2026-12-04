# Disabled staging backend package

This is a private, fail-closed Cloud Functions candidate, not a deployed calendar endpoint. No Admin SDK is initialized. The proposed roles are review candidates, not grants; Firestore viewer is project-wide and does not enforce document scope. A dedicated runtime identity must be verified before activation. The existing offline adapters must be integrated and tested before enabling any data access. No production deployment or DEV migration is authorized.
