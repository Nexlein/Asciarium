/** Text made safe between two tags or in a quoted attribute. The pages are written with it, at build time
 * (vite-plugins/pages.ts) and for a fish's page (server/fish-page.ts); a script in the page uses `textContent`. */
export const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (char) => `&#${char.codePointAt(0)};`);
