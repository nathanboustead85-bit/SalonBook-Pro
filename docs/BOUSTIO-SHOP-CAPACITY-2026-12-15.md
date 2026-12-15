# Boustio Shop capacity evidence · 15 December 2026

## Scope

All readings come from the disposable backend emulator. Each pass reads one history per synthetic customer across 20 shops. Twenty workers share 1,000 customer identities. Every result must contain only the expected order and amount. Each pass uses the same fixture. The first 20 requests measure the start of a sample after fixture writes. No test recreates a production cold start.

## Repeated handler measurements

| Revision and job | Pass | Histories per second | Initial 20 p95 (ms) | Overall p50 (ms) | p95 (ms) | p99 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [7f36ba6](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532385831/job/152499791883) | 1 | 286 | 137.02 | 67.49 | 100.89 | 132.39 |
| [7f36ba6](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532385831/job/152499791883) | 2 | 449 | 47.67 | 42.24 | 64.16 | 87.7 |
| [7f36ba6](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532385831/job/152499791883) | 3 | 541 | 35.59 | 35.69 | 47.21 | 59.85 |
| [6657a05](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532737637/job/152500998558) | 1 | 354 | 110.13 | 54.77 | 80.66 | 108.82 |
| [6657a05](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532737637/job/152500998558) | 2 | 510 | 43.66 | 37.14 | 60.87 | 74.78 |
| [6657a05](https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/49532737637/job/152500998558) | 3 | 677 | 29.4 | 28.78 | 36.62 | 48.02 |

Both jobs recorded faster later passes. Report each pass independently. The runner, emulator caches and other work can affect timing. Two samples cannot establish a sustainable production rate.

## Separate website measurements

The website batch starts after emulator sign-in and includes API token verification. The mixed batch races each pair of requests for the same slot in five businesses while ten order histories load. The winner retry and attempts by the other customer to reuse the winning key run afterwards.

| Revision | 20 authenticated histories | Mixed batch | Confirmed | Conflicts | Successful winner retries | Rejected foreign retries |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [7f36ba6](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/7f36ba68126e4b8f0d496aa1b6d365849bd198a8) | 3.251 s | 4.169 s | 5 | 5 | 5 | 5 |
| [6657a05](https://github.com/nathanboustead85-bit/SalonBook-Pro/commit/6657a05c6859f269a3bc16818916f5177588f71e) | 2.490 s | 1.718 s | 5 | 5 | 5 | 5 |

Both website batches passed 20 cross-shop privacy checks. The second job also read 51 orders with identical timestamps across three pages. Marker rejection and continuity assertions ran separately from timed samples.

## Remaining evidence

Verify larger histories with statement lookups, sustained mixed workloads and interrupted requests in isolation. The current measurements do not establish capacity for 1,000 simultaneous connections, production identity checks, deployed indexes or external payment processing. Keep all seven gates OPEN. No deployment, real data or permission changes are part of this procedure.
