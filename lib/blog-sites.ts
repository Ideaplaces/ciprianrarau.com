/**
 * The sites a post is published on, beside ciprianrarau.com.
 *
 * One blog, three readers. Every post lives here; its frontmatter `sites`
 * names which of the other two sites also show it, from this one source.
 * ciprianrarau.com is always implied and never listed. A post with no
 * `sites` is on ciprianrarau.com alone. An unknown site is a build error,
 * not a silent omission.
 *
 * The other sites render the post in their own chrome from the per-site
 * feed (/api/sites/<site>/posts), so the HTML a site gets has its images
 * absolute and its links pointing at the post's home on that site when the
 * linked post is also there, and back here when it is not.
 *
 * Spec: docs.ideaplaces.com/active-projects/website/shared-blog
 */

export const SITES = ['ideaplaces', 'tourcockpit'] as const;
export type Site = (typeof SITES)[number];

export const SITE_URLS: Record<Site | 'ciprianrarau', string> = {
  ciprianrarau: 'https://ciprianrarau.com',
  ideaplaces: 'https://ideaplaces.com',
  tourcockpit: 'https://tourcockpit.com',
};

export const HOME = SITE_URLS.ciprianrarau;

export function isSite(value: string): value is Site {
  return (SITES as readonly string[]).includes(value);
}

/** The `sites` frontmatter, validated: an array of known site names or nothing. */
export function parseSites(value: unknown): Site[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new Error(`frontmatter "sites" must be a list of ${SITES.join(', ')}`);
  }
  return value.map((v) => {
    if (typeof v !== 'string' || !isSite(v)) {
      throw new Error(`unknown site "${String(v)}" in frontmatter "sites": use ${SITES.join(', ')}`);
    }
    return v;
  });
}

/**
 * Rendered post HTML, made safe to show on another site: every image and
 * root-relative link becomes absolute to ciprianrarau.com, except a link to a
 * post that is also on `site`, which stays local so the reader keeps reading
 * where they are. Hash links and already-absolute URLs are untouched.
 */
export function rewriteHtmlForSite(html: string, slugsOnSite: ReadonlySet<string>): string {
  return html
    .replace(/(src|href)="\/([^"/][^"]*|)"/g, (whole, attr: string, rest: string) => {
      const post = rest.match(/^blog\/([^/?#]+)(.*)$/);
      if (attr === 'href' && post && slugsOnSite.has(post[1])) return whole;
      return `${attr}="${HOME}/${rest}"`;
    })
    .replace(/srcset="([^"]*)"/g, (_whole, list: string) => {
      const rewritten = list
        .split(',')
        .map((candidate) => candidate.trim().replace(/^\/(?!\/)/, `${HOME}/`))
        .join(', ');
      return `srcset="${rewritten}"`;
    });
}
