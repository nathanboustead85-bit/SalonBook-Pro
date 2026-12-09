# Calendar verification preparation

Owner console inspection on 2026-12-09 showed the existing GitHub principal has View Service Accounts on the calendar account, not a direct Workload Identity User binding. The existing provider condition permits only the staging identity and runtime IAM inspection workflows. Preserve that provider and its bindings.

Proposed separate verification workflow: staging-calendar-reader-verification.yml. Manual dispatch only, integration branch, exact repository and owner IDs, protected boustio-staging environment, exact workflow reference, temporary credentials only. Proposed identity is the existing calendar reader. No new authorization is granted by this document.

Before implementing credential acquisition, review the proposed federation binding and obtain explicit owner approval for any permission change. Confirm protected environment configuration and scope of existing effective grants. Do not use the inspector identity to impersonate the reader.

Verification design: read-only GET of a known synthetic fixture and default database denial using a nonexistent document identifier. No writes, no customer data output, no deployment. Read-only observations cannot establish write denial; obtain separate supported policy evidence. Unknown results block activation.

All seven launch gates and existing independent review requirements remain unchanged. No cloud changes authorized.
