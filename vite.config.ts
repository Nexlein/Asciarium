/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { localApi, vercelHeaders } from './vite-plugins/api.ts';
import { sharedHead } from './vite-plugins/head.ts';
import { PAGES, sitePages } from './vite-plugins/pages.ts';

// Serve `vite preview` with the same security headers as production, so CSP issues show up locally and in e2e tests
const securityHeaders = vercelHeaders('/(.*)');
// WebKit applies upgrade-insecure-requests to http://localhost, so every asset fails locally (it matters on https only)
// If the directive moves, the replace would silently find nothing: fail instead
const UPGRADE = '; upgrade-insecure-requests';
const csp = securityHeaders['Content-Security-Policy'];
if (!csp?.includes(UPGRADE)) throw new Error(`vercel.json: no Content-Security-Policy with "${UPGRADE}" for /(.*)`);
securityHeaders['Content-Security-Policy'] = csp.replace(UPGRADE, '');
// Playwright's WebKit stalls on the process swap a COOP page triggers: the navigation is answered but never commits, or
// the page URL reads "" after a redirect. Its e2e server runs without COOP (playwright.config.ts); the others keep it
if (process.env.PREVIEW_WITHOUT_COOP) delete securityHeaders['Cross-Origin-Opener-Policy'];

export default defineConfig({
    // Like Vercel, answer a missing file with 404, not with the home page (Vite's SPA fallback would hide broken links)
    appType: 'mpa',
    // The shared head (icon, theme colours, head script) in every page; each page once per language: English /,
    // French /fr/; /api/* on `npm run dev` and `npm run preview`: the same routes, the memory store
    plugins: [sharedHead(), sitePages(), localApi()],
    // Ports of their own: the portfolio's dev server and preview (5173, 4173) can run at the same time
    server: { port: 5180, strictPort: true },
    preview: { port: 4180, strictPort: true, headers: securityHeaders },
    // Every template is a build input; vite-plugins/pages.ts writes it out once per language
    build: {
        rolldownOptions: {
            input: Object.fromEntries(
                PAGES.map(({ template }) => [template.replace(/\.html$/, ''), resolve(import.meta.dirname, template)])
            ),
            // A licence's notice stays in the script it covers
            output: { comments: { legal: true } }
        }
    },
    test: {
        // Unit tests sit next to their code; tests/ the repo-wide ones (docs, headers, functions). e2e/: Playwright
        include: ['{src,server,shared,scripts,tests,vite-plugins}/**/*.test.ts']
    }
});
