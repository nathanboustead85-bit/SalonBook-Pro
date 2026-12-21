#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/job"
image=boustio-s1-offline:review
docker build --network=none --pull=false -t "$image" .
flags=(--rm --network=none --read-only --cap-drop=ALL --security-opt=no-new-privileges --pull=never)
docker run "${flags[@]}" --entrypoint node "$image" -e "require('google-auth-library');require('./caller.cjs');if(!process.getuid())process.exit(1)"
if log=$(docker run "${flags[@]}" "$image" 2>&1); then exit 1; else code=$?; fi
[[ "$code" == 1 && "$log" == 'S1 stopped. No retry.' ]]
echo 'Caller loads as non-root, missing approval stops before network use'
