/**
 * The posts one site shows, as JSON: the shared blog's feed for
 * https://ideaplaces.com and https://faronord.com, each reading only the posts marked for
 * it in frontmatter `sites`. Static, rebuilt with the site; the same CORS
 * posture as /api/posts. A site that does not exist is a 404.
 * Spec: docs.ideaplaces.com/active-projects/website/shared-blog
 */

import { NextResponse } from 'next/server';
import { SITES, isSite } from '@/lib/blog-sites';
import { feedItem, postsForSite } from '@/lib/blog';

export const dynamic = 'force-static';
export const revalidate = 300;

export function generateStaticParams(): { site: string }[] {
  return SITES.map((site) => ({ site }));
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ site: string }> },
): Promise<NextResponse> {
  const { site } = await params;
  if (!isSite(site)) return NextResponse.json({ error: 'Unknown site' }, { status: 404, headers: CORS });
  const posts = postsForSite(site).map(feedItem);
  return NextResponse.json(posts, {
    headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300', ...CORS },
  });
}

export function OPTIONS(): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: { ...CORS, 'Access-Control-Max-Age': '86400' },
  });
}
