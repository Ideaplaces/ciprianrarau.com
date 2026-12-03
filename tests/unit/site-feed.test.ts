import { describe, expect, it } from 'vitest';
import { parseSites, rewriteHtmlForSite } from '@/lib/blog-sites';
import { getAllPosts, normalizeFrontmatter, postsForSite } from '@/lib/blog';
import { GET as listPosts } from '../../app/api/sites/[site]/posts/route';
import { GET as onePost } from '../../app/api/sites/[site]/posts/[slug]/route';
import { GET as allPosts } from '../../app/api/posts/route';
import { generateMetadata as postMetadata } from '../../app/blog/[slug]/page';

// A post names the sites it is on; a site's feed carries those posts and no
// other, with HTML that reads right in that site's chrome.
// Spec: docs.ideaplaces.com/active-projects/website/shared-blog

const params = <T extends Record<string, string>>(p: T) => ({ params: Promise.resolve(p) });
const req = new Request('http://localhost/api/sites/x/posts');

describe('frontmatter sites', () => {
  it('accepts the known sites and nothing by default', () => {
    expect(parseSites(['ideaplaces', 'tourcockpit'])).toEqual(['ideaplaces', 'tourcockpit']);
    expect(parseSites(undefined)).toEqual([]);
    expect(normalizeFrontmatter({ title: 't', publishDate: '2026-01-01' }).sites).toEqual([]);
  });

  it('refuses an unknown site, so a typo cannot drop a post from a site in silence', () => {
    expect(() => parseSites(['tourcockpit', 'medium'])).toThrow(/unknown site "medium"/);
    expect(() => normalizeFrontmatter({ title: 't', publishDate: '2026-01-01', sites: 'tourcockpit' })).toThrow(/list/);
  });
});

describe('postsForSite', () => {
  it('holds the posts marked for the site and none of the others', () => {
    const all = getAllPosts();
    const tc = postsForSite('tourcockpit');
    expect(tc.length).toBeGreaterThan(0);
    expect(tc.length).toBeLessThan(all.length);
    for (const p of tc) expect(p.frontmatter.sites).toContain('tourcockpit');
    const unmarked = all.filter((p) => !p.frontmatter.sites?.includes('tourcockpit'));
    for (const p of unmarked) expect(tc.map((x) => x.slug)).not.toContain(p.slug);
  });
});

describe('rewriteHtmlForSite', () => {
  const html =
    '<img src="/images/blog/a.jpg"><a href="/blog/here">x</a><a href="/blog/elsewhere#top">y</a>' +
    '<a href="/about">z</a><a href="#section">w</a><a href="https://other.example/p">v</a>';

  it('makes images and root links absolute to ciprianrarau.com', () => {
    const out = rewriteHtmlForSite(html, new Set());
    expect(out).toContain('src="https://ciprianrarau.com/images/blog/a.jpg"');
    expect(out).toContain('href="https://ciprianrarau.com/about"');
    expect(out).toContain('href="https://ciprianrarau.com/blog/here"');
  });

  it('keeps a link to a post that is on the same site local', () => {
    const out = rewriteHtmlForSite(html, new Set(['here']));
    expect(out).toContain('href="/blog/here"');
    expect(out).toContain('href="https://ciprianrarau.com/blog/elsewhere#top"');
  });

  it('leaves hash links, absolute and protocol-relative URLs alone', () => {
    const out = rewriteHtmlForSite(html + '<img src="//cdn.example/x.png">', new Set());
    expect(out).toContain('href="#section"');
    expect(out).toContain('href="https://other.example/p"');
    expect(out).toContain('src="//cdn.example/x.png"');
  });

  it('rewrites every root path in a srcset', () => {
    const out = rewriteHtmlForSite('<img srcset="/a.png 1x, /b.png 2x, https://c.example/c.png 3x">', new Set());
    expect(out).toContain('srcset="https://ciprianrarau.com/a.png 1x, https://ciprianrarau.com/b.png 2x, https://c.example/c.png 3x"');
  });
});

describe('GET /api/sites/[site]/posts', () => {
  it('lists only the posts on that site, with their sites and canonical url', async () => {
    const res = await listPosts(req, params({ site: 'tourcockpit' }));
    expect(res.status).toBe(200);
    const items = (await res.json()) as { slug: string; sites: string[]; url: string }[];
    expect(items.length).toBe(postsForSite('tourcockpit').length);
    for (const i of items) {
      expect(i.sites).toContain('tourcockpit');
      expect(i.url).toBe(`https://ciprianrarau.com/blog/${i.slug}`);
    }
  });

  it('answers 404 for a site that does not exist', async () => {
    const res = await listPosts(req, params({ site: 'medium' }));
    expect(res.status).toBe(404);
  });

  it('carries the image as an absolute URL, so the other site can show it', async () => {
    const res = await listPosts(req, params({ site: 'ideaplaces' }));
    const items = (await res.json()) as { image: string | null }[];
    const withImage = items.filter((i) => i.image);
    expect(withImage.length).toBeGreaterThan(0);
    for (const i of withImage) expect(i.image).toMatch(/^https:\/\/ciprianrarau\.com\//);
  });
});

describe('GET /api/posts', () => {
  it('names each post\'s sites, so a consumer can tell what is on where', async () => {
    const items = (await allPosts().json()) as { slug: string; sites: string[] }[];
    const tc = items.filter((i) => i.sites.includes('tourcockpit'));
    expect(tc.map((i) => i.slug)).toEqual(postsForSite('tourcockpit').map((p) => p.slug));
  });
});

describe('the post page', () => {
  it('declares its canonical on ciprianrarau.com, whatever site shows the post', async () => {
    const slug = postsForSite('tourcockpit')[0].slug;
    const meta = await postMetadata({ params: Promise.resolve({ slug }) });
    expect(meta.alternates?.canonical).toBe(`https://ciprianrarau.com/blog/${slug}`);
  });
});

describe('GET /api/sites/[site]/posts/[slug]', () => {
  it('returns the post with rendered html and the canonical url', async () => {
    const slug = postsForSite('tourcockpit')[0].slug;
    const res = await onePost(req, params({ site: 'tourcockpit', slug }));
    expect(res.status).toBe(200);
    const post = (await res.json()) as { html: string; canonicalUrl: string; slug: string };
    expect(post.slug).toBe(slug);
    expect(post.canonicalUrl).toBe(`https://ciprianrarau.com/blog/${slug}`);
    expect(post.html).toContain('<p>');
    expect(post.html).not.toMatch(/src="\//);
  });

  it('answers 404 for a post that is not on that site, and for an unknown slug', async () => {
    const off = getAllPosts().find((p) => !p.frontmatter.sites?.includes('tourcockpit'));
    expect(off).toBeDefined();
    const res = await onePost(req, params({ site: 'tourcockpit', slug: off!.slug }));
    expect(res.status).toBe(404);
    const none = await onePost(req, params({ site: 'tourcockpit', slug: 'no-such-post' }));
    expect(none.status).toBe(404);
  });
});
