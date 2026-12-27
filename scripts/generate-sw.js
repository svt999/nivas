/**
 * Generates dist/sw.js after `expo export -p web` (research R19, T079).
 *
 * App shell only: the exported HTML, JS, CSS, fonts and icons are precached so the installed web
 * app opens fast and works as a PWA. Data is never cached: Supabase requests (REST, auth, storage,
 * functions) always go to the network, so nobody sees stale or someone else's data offline.
 */
const path = require('node:path');
const fs = require('node:fs');
const { generateSW } = require('workbox-build');

const distDir = path.resolve(__dirname, '..', 'dist');

async function main() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    console.error('dist/index.html not found. Run `npx expo export -p web` first.');
    process.exit(1);
  }

  const { count, size, warnings } = await generateSW({
    globDirectory: distDir,
    globPatterns: ['**/*.{html,js,css,json,png,ico,svg,ttf,woff,woff2}'],
    globIgnores: ['sw.js', 'workbox-*.js', '_redirects'],
    swDest: path.join(distDir, 'sw.js'),
    // Expo bundles can exceed Workbox's 2 MB default.
    maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
    // Single-page app: every in-app URL is served by index.html.
    navigateFallback: '/index.html',
    navigateFallbackDenylist: [/^\/_/, /\/[^/?]+\.[^/]+$/],
    // Hashed bundle names already change per build; no cache-busting query needed.
    dontCacheBustURLsMatching: /\.[0-9a-f]{8,}\./,
    cleanupOutdatedCaches: true,
    clientsClaim: true,
    skipWaiting: true,
    inlineWorkboxRuntime: true,
    sourcemap: false,
    // No runtimeCaching on purpose: API data is never cached.
  });

  for (const warning of warnings) console.warn(warning);
  console.log(
    `Service worker written to dist/sw.js: ${count} files precached (${(size / 1024).toFixed(0)} KB).`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
