# Boustio private website preview — source selection and safety

## Branch search findings (2026-11-30)

Searched GitHub branch families for website, web, PWA, staging, deployment, milestone, booking and the Phase 70/73/77 history. The current Phase 77 development branch contains browser and emulator integration work, but its `firebase.json` contains only emulator/Firestore settings and has **no Hosting section**. The `milestone-customer-booking-experience` branch contains the existing customer website (`website/index.html`), teal booking UI (`website/book/index.html`), demo catalogues (`website/data/demo-business.json`, `website/data/kody-blends.json`) and a Hosting config with a **real Cloud Function rewrite**. Phase 70 and 73 branches contain later website/browser and recovery components; these should be assessed separately before integrating live services. Do not blindly merge unrelated histories or replace Android data.

## Preview preparation

This branch is based on the actual website source, not the emulator-only Phase 77 Firebase config. `firebase.preview.json` is a **static-only** Hosting configuration: no Functions, no database rules deployment, no production project ID, no live API rewrite. Only fictional/demo booking catalogues should be exercised. The booking page currently disables booking submission and the chat client has `CHAT_ENABLED = false`. Real business profile API requests must not be enabled for this static preview.

**This is not private access by itself.** Firebase Hosting preview channel URLs are accessible to anyone with the URL. Before publishing, establish authenticated access control (for example Cloudflare Access in front of a custom preview hostname), choose an isolated hosting project/site and verify access enforcement. Do not publish customer data or credentials. A preview must not be deployed to the production project `salonbook-pro-ad5ff` or overwrite the existing `boustio.co.uk` DNS.

## Required before deployment

1. Review the website's script imports, assets, content security, and demo-only behavior.
2. Choose isolated hosting project and access-control mechanism, verify budget and permissions.
3. Run a non-deploying static safety check and browser smoke tests.
4. Ask for explicit confirmation of the actual preview hostname and hosting target.
5. Only then deploy static assets; do not use the old `deploy-website.yml` workflow (targets production using a service account key).

Phase 77.10 final sign-off is a separate workstream. Preserve the two original DEV appointments and customer records.
