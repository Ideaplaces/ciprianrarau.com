/**
 * One post for one site, rendered: the metadata of the feed plus the HTML
 * the site shows in its own chrome, images absolute, links local where the
 * linked post is also on that site. A post not marked for the site is a
 * 404, the same as a slug that does not exist, so a site can never show a
 * post it was not given.
 * Spec: docs.ideaplaces.com/active-projects/website/shared-blog
 */

import { NextResponse } from 'next/server';
import { SITES, isSite } from '@/lib/blog-sites';
import { feedItem, getPost, isOnSite, postsForSite, renderPostHtmlForSite } from '@/lib/blog';

export const dynamic = 'force-static';
export const revalidate = 300;

export function generateStaticParams(): { site: string; slug: string }[] {
  return SITES.flatMap((site) => postsForSite(site).map((p) => ({ site, slug: p.slug })));
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ site: string; slug: string }> },
): Promise<NextResponse> {
  const { site, slug } = await params;
  if (!isSite(site)) return NextResponse.json({ error: 'Unknown site' }, { status: 404, headers: CORS });
  const post = getPost(slug);
  if (!post || post.frontmatter.draft || !isOnSite(post.frontmatter, site)) {
    return NextResponse.json({ error: 'No such post on this site' }, { status: 404, headers: CORS });
  }
  const { content: _content, ...meta } = post;
  const html = await renderPostHtmlForSite(post, site);
  return NextResponse.json(
    { ...feedItem(meta), canonicalUrl: feedItem(meta).url, html },
    { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300', ...CORS } },
  );
}

export function OPTIONS(): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: { ...CORS, 'Access-Control-Max-Age': '86400' },
  });
}
