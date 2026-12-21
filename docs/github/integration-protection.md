# Integration branch protection · G1

**Verified active · 21 December 2026, 06:43 UTC.** The owner imported [ruleset 30097511](https://github.com/nathanboustead85-bit/SalonBook-Pro/rules/30097511). GitHub reported the branch protected at [6694e82](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6694e82e176c05bf7456a9124c5826ad57fe76e4). The live read-only comparison matched the exact integration branch, active enforcement, blocked deletion and non-fast-forward updates, and an empty bypass list. Normal commits remain allowed. No import is needed.

## Original import procedure for reference

1. [Download the verified ruleset JSON](https://github.com/nathanboustead85-bit/SalonBook-Pro/raw/028f48c51eb8b7c64575dc2d600788f8eb7134c9/docs/github/boustio-release-integration.json). If GitHub opens the file, use **Download raw file** on the [file page](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/028f48c51eb8b7c64575dc2d600788f8eb7134c9/docs/github/boustio-release-integration.json).
2. In the browser open [Settings → Rules → Rulesets](https://github.com/nathanboustead85-bit/SalonBook-Pro/settings/rules). If this ruleset already exists, inspect it before adding another. Leave the production and staging identity rulesets unchanged.
3. Choose **New ruleset → Import a ruleset** and select the downloaded JSON. If import is unavailable, choose **New branch ruleset** and enter the same settings below.
4. Verify the preview before saving. The name is **Boustio integration history protection**, enforcement **Active**, bypass list empty. Under target branches include only the exact branch **boustio-release-integration**. Use **Include by pattern** with the literal branch name if entering it manually. No wildcards, exclusions, default branch or all branches. Select **Restrict deletions** and **Block force pushes** only. Choose **Create**. Stop if GitHub proposes a paid upgrade or changes to other branches.

SHA-256 of the pinned file is `02a7432851bd9276b8a8076b1ebb79d8416243be8f10fc01bbd42810256ac0fb`.

## Verification for Codex

From a reviewed checkout, run `python3 -B tools/g1_branch_check.py`. The [read-only check](../../tools/g1_branch_check.py) compares the repository and exact branch, both active rules, common ruleset ID, active status, exact target and empty bypass list. Record the observed UTC time, branch revision, live rule ID and result in the [progress log](../launch-progress.md). Missing bypass visibility or unexpected rules need manual review. Preserve stronger protections. Do not test by deleting the branch or force pushing.

## Findings and scope

Before the owner import, GitHub reported the public integration branch unprotected with zero active rules. The two existing rulesets target only the identity branch and production respectively. The staging environment still restricts deployment to the two named branches, requires one reviewer, allows self-review and disables administrator bypass. GitHub returned HTTP 403 for the app's create-ruleset request. A live check at 06:36 UTC still returned OPEN. The owner import and subsequent live verification resolved that finding.

The active rules preserve normal pushes and merges. They protect history only. Anyone with authorised write access can still change workflow code through a normal commit. No pull request requirement or required status check was added. Existing integration readiness runs on selected push paths and manual dispatch. Requiring it on every pull request without a corresponding PR trigger could leave merges waiting indefinitely. A mandatory second reviewer would also require a separate eligible person.

The [inspector revision](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/028f48c51eb8b7c64575dc2d600788f8eb7134c9) pins setup-gcloud to the verified v2.2.1 commit that v2 resolved to at review time. Both inspector jobs require the expected repository, numeric repository and owner IDs, exact integration branch, manual dispatch and staging environment. Continue checking each queued revision and its dependencies before approval. A local test or a protected history does not certify cloud access or close G1.
