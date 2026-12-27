// The site's own share pictures, one per language (public/, drawn by scripts/brand-images.ts), and the size every share
// picture takes, a fish's too (server/picture/). Pure, with relative imports only: the build, the server and the
// scripts run it.
import type { Lang } from './lang.ts';
import { DEFAULT_LANG } from './lang.ts';

/** A share picture's size in pixels, the size LinkedIn, Facebook and X ask for. */
export const OG_SIZE = { width: 1200, height: 630 } as const;

/** The file of the site's share picture in a language, in public/. */
export const ogImage = (lang: Lang): string => (lang === DEFAULT_LANG ? 'og-image.png' : `og-image-${lang}.png`);
