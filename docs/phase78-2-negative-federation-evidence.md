# Negative federation runtime evidence

Run https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/46442199647, commit 03955140a9b8c2b29dd8b525d5e0afadcbc5547f, job 141929950928: successful. Exact workflow inspected and raw log confirms at 2026-11-30T14:43:52.3238841Z: PASS: Google STS rejected unauthorized identity by attribute condition.

Probe uses the same repository but a non-authorized branch, different workflow, push event and no staging environment. This is a combined negative case, not isolated proof of each predicate. No resource access attempted. Independent review and full negative matrix remain open. No deployment or permission changes.
