#!/usr/bin/env bash
# Owner Cloud Shell. Summarise only direct service account bindings.
(
set -eo pipefail
date -u
for id in calendar booking-writer; do
  echo "$id"
  gcloud iam service-accounts get-iam-policy \
    "boustio-staging-$id@boustio-staging.iam.gserviceaccount.com" \
    --project=boustio-staging --quiet --format=json |
  jq -e --arg pool "${id#booking-}" '
    if type!="object" or (.etag|type)!="string" or .etag=="" or ((.bindings // [])|type)!="array" then error("Incomplete policy") else
    [.bindings[]? | .role as $r | has("condition") as $conditional | .members[] |
      (($conditional|not) and $r=="roles/iam.workloadIdentityUser" and
       startswith("principal://iam.googleapis.com/projects/1035453677284/locations/global/workloadIdentityPools/boustio-github-\($pool)-staging/subject/"))] |
    {unconditionalPoolSubjects:map(select(.))|length,otherGrants:map(select(.==false))|length}
    end'
done
)
