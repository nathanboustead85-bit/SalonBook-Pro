# Boustio campaign review

**Awaiting explicit owner approval. No public deployment.** This is a temporary static page for boustio.co.uk. All seven launch gates remain OPEN. Approval for this page does not authorise an application launch.

## Review images

[Android layout](coming-soon/chromium-412.jpg) · [iPhone layout](coming-soon/webkit-390.jpg) · [Tablet](coming-soon/chromium-768.jpg) · [Desktop](coming-soon/chromium-1440.jpg) · [Social card](../campaign/public/share.jpg)

Full-page Playwright captures use browser viewport emulation. The dashboard images are genuine isolated Boustio dashboard captures from fd96a2a1a09ff09236ac3330e1301e99430e80ca. Open the previous day at 390 CSS pixels, capture the header through Quick navigation and capture the weekly report separately. The images contain sample totals only. Do not substitute a screen containing customer rows.

The only outbound destination is the owner-supplied Instagram profile. Visitors can message the business there. No forms, analytics, tracking pixels, third-party embeds, application code or checkout. Open Graph metadata supports Facebook sharing. After the owner confirms the official Facebook URL, add a plain external link with noreferrer in the footer, update the link allowlist and repeat review. Do not enable an SDK, tracking or automated messages.

## Reproduce checks

Run from the repository root with Node, Python Playwright, Chromium, WebKit and a local axe-core 4.10.3 installation.

```sh
node tests/coming-soon.test.cjs
AXE_CORE=/path/to/axe.min.js python tests/coming_soon.py
sha256sum -c docs/coming-soon/SHA256SUMS
```

Set CHROMIUM to a local browser executable if needed. The tests intercept all requests. They check navigation, link targets, rendering, accessibility and unavailable paths in an isolated static fixture. They cannot establish the live domain configuration, third-party account ownership or real-device behaviour.

## Reversible release procedure

1. Obtain explicit owner approval for the exact reviewed revision and screenshots. Confirm the intended static hosting target, domain control and TLS. Stop if the domain shares an operational origin, app cookies, a service worker, backend proxy or a fallback to development. Do not change Firebase hosting, permissions, policies, staging access or application routes.
2. Record the existing domain routing, cache settings and known-safe static release ID. If there is no safe predecessor, prepare a static maintenance response as the rollback. Never restore an application preview on the public domain.
3. Verify the checksums. Stage a clean, empty static release containing exactly the five files in campaign/public. Never publish the repository, website, docs or a Firebase deployment. Use only an existing approved static host. Disable directory listings, proxies, auto-injected scripts, analytics and fallback rewrites. Serve only GET and HEAD for / and these five file paths. Return 404 for everything else, including reserved application endpoints. Send correct MIME types, nosniff, no-referrer and a restrictive CSP including frame-ancestors 'none'. Use revalidation for HTML and short asset caching.
4. Verify privately before switching. Compare all five hashes, test the root, share card and Instagram destination, and require 404 on /book/demo, /dashboard/, /manage/, /api/catalogue, /shop/, /__/firebase/init.js and unknown paths. Check no app shell, cookies, records or active services are reachable. Preserve the existing authorised routes on their separate origins.
5. Only after approval and successful preflight, switch the campaign hostname atomically. Repeat those checks over HTTPS, including mobile layout and social metadata. Record revision, time and outcome. If checks fail, immediately revert the static release pointer to the known-safe predecessor or maintenance response, invalidate the campaign cache and repeat the route checks. No data migration or IAM change is required.
