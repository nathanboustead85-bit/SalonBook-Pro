'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs');
test('legacy direct deployment fails closed',()=>{const s=fs.readFileSync('.github/workflows/deploy-website.yml','utf8');a.match(s,/exit 1/);a.match(s,/permissions: \{\}/);a.doesNotMatch(s,/firebase deploy|secrets\.|GOOGLE_APPLICATION_CREDENTIALS/)});
test('production preparation workflow does not execute deployment',()=>{const s=fs.readFileSync('.github/workflows/production-deployment.yml','utf8');a.doesNotMatch(s,/^\s*(?:firebase|gcloud|wrangler)\s+deploy\b/m);a.match(s,/does NOT deploy Firebase/)});
