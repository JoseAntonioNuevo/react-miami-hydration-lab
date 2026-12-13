# Hydration Lab

An independent browser experiment for *Can You Click Faster Than React Can Hydrate?*

**[Try the live demo](https://react-miami.josenuevo.dev/)** · [React example](experiment.tsx) · [Browser checks](client.ts)

Both versions reach Saved. Only one preserves what you typed when you switch tabs before hydration.

## Build and open

Use Node.js 22+ with npm. In this directory, run `npm ci` and `npm run build`.
Open `dist/index.html` directly or serve that file as the root document of a static host.
Publish only `dist/`, never the parent directory. Scripts, styles, fonts, the illustration and license notices are inline. A host that blocks inline scripts or styles needs matching CSP hashes. No API, telemetry, cookies or runtime CDN is required.

The production target in `wrangler.jsonc` is a standalone Cloudflare Worker serving static assets. Keep `dist/_headers` in the deployment so the proxy does not inject Web Analytics into the experiment. Deployment is manual, not triggered by pushes. For a fork, change the Worker name, domain and canonical URL before deploying.

## Reproduce

1. Type “Miami” or another value. The search box is shared between both lists.
2. Tap Saved, then release the header. Look at the active tab, original input identity, search value and recovery error.
3. Enable Apply fix and repeat the same actions. Then reset and reverse the order of the tap and header release.
4. Use Run regression checks for each order. The table is computed in fresh React roots separate from the manual example. The optional batch chooses an order for each pair with a seeded generator. It does not simulate real-world timing frequencies.

The initial HTML is server-rendered at build time. Both implementations use the same tree, subscriber and navigation. A promise gates the lazy header, not the navigation. Only the third argument to useSyncExternalStore changes. The failing case reads the current destination during hydration instead of returning the initial server selection. The fix does not restore or reinsert the text.

A test that only checks for Saved should pass in both implementations. For an early tap the unfixed version should fail the input identity, text preservation and recovery checks. Releasing the header first should pass all checks with either implementation. The check runner waits for commits with a timeout only to report a stalled run.

The search box and controlled delay are teaching devices, not a claim of user data loss in production.
