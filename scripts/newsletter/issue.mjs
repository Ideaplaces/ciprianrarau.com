/**
 * The TourCockpit news issue: what goes in, when a draft is due, the draft
 * itself, and who may approve it. Pure functions, so the rules are tested
 * without GitHub, a table or a mailbox.
 *
 * An issue gathers the public What's new entries (tourcockpit.com's
 * /api/whats-new/feed) and the posts marked for TourCockpit since the last
 * issue, and is sent only once Chip merges its pull request. Every item an
 * issue covers, the ones folded into its last line included, is listed in its
 * frontmatter, so the next issue starts after them.
 *
 * Spec: docs.ideaplaces.com/active-projects/website/shared-blog#tourcockpit-news
 */

import matter from 'gray-matter';

export const TOURCOCKPIT = 'https://tourcockpit.com';
export const BLOG_SITE = 'https://ciprianrarau.com';
export const MAX_ITEMS = 8;
export const APPROVER = 'crarau';
export const DRAFT_BRANCH = 'newsletter/tourcockpit-next';
export const DRAFTER = 'ideaplaces-clips[bot]';
/** Posts before this went to the tourcockpit list as post emails, so an issue never repeats them. */
export const POSTS_FROM = '2026-12-17';
const DAY = 24 * 60 * 60 * 1000;
const HOLD = DAY;
const MONTH = 30 * DAY;

const RANK = { post: 0, feature: 1, improvement: 2 };

const isoDay = (value) => new Date(value).toISOString().slice(0, 10);

const absolute = (src) => (src && src.startsWith('/') ? `${BLOG_SITE}${src}` : src);

/** Everything new since the floor that no earlier issue covered, in the order the issue lists it. */
export function issueCandidates({ feed, posts, covered, floor, now }) {
  const fromPosts = posts
    .filter((p) => !p.frontmatter.draft && (p.frontmatter.sites ?? []).includes('tourcockpit'))
    .filter((p) => new Date(p.frontmatter.publishDate).getTime() + HOLD <= now.getTime())
    .filter((p) => isoDay(p.frontmatter.publishDate) >= (floor > POSTS_FROM ? floor : POSTS_FROM))
    .map((p) => ({
      id: `post:${p.slug}`,
      rank: RANK.post,
      date: isoDay(p.frontmatter.publishDate),
      title: p.frontmatter.title,
      summary: p.frontmatter.excerpt ?? '',
      image: p.frontmatter.image ? { src: absolute(p.frontmatter.image), alt: p.frontmatter.title } : null,
      url: `${TOURCOCKPIT}/blog/${p.slug}`,
    }));
  const fromFeed = feed
    .filter((e) => e.announcedAt >= floor)
    .map((e) => ({
      id: `whats-new:${e.slug}`,
      rank: RANK[e.category] ?? RANK.improvement,
      date: e.announcedAt,
      title: e.title,
      summary: e.summary,
      image: e.image,
      url: e.url,
    }));
  const seen = new Set();
  return [...fromPosts, ...fromFeed]
    .filter((c) => !covered.has(c.id) && !seen.has(c.id) && seen.add(c.id))
    .sort((a, b) => a.rank - b.rank || (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id.localeCompare(b.id)));
}

/** Due at three items, or at one once a month has passed since the last issue. */
export function issueDue({ count, lastIssueAt, now }) {
  if (count === 0) return false;
  return count >= 3 || now.getTime() - lastIssueAt.getTime() >= MONTH;
}

/** The draft: frontmatter Chip may edit (subject), the items as markdown, the rest folded into one line. */
export function issueMarkdown(candidates, max = MAX_ITEMS) {
  const shown = candidates.slice(0, max);
  const more = candidates.length - shown.length;
  const head = [
    '---',
    'list: tourcockpit',
    `subject: ${JSON.stringify(`TourCockpit news: ${shown[0]?.title ?? ''}`)}`,
    'covered:',
    ...candidates.map((c) => `  - ${JSON.stringify(c.id)}`),
    '---',
  ];
  const items = shown.flatMap((c) => [
    `## [${linkText(c.title)}](${c.url})`,
    ...(c.image ? [`![${c.image.alt}](${c.image.src})`] : []),
    ...(c.summary ? [c.summary] : []),
  ]);
  const tail = more > 0 ? [`And ${more} more change${more === 1 ? '' : 's'} on [What's new](${TOURCOCKPIT}/whats-new).`] : [];
  return [head.join('\n'), 'What changed in TourCockpit since the last email.', ...items, ...tail].join('\n\n') + '\n';
}

const linkText = (text) => text.replace(/([[\]])/g, '\\$1');

/** Every item the given issues covered. */
export function coveredIds(markdowns) {
  const out = new Set();
  for (const md of markdowns) for (const id of matter(md).data.covered ?? []) out.add(String(id));
  return out;
}

/**
 * An issue is approved when the commit that last touched it on main is the
 * merge of the drafter's own pull request (opened by the workflow from
 * DRAFT_BRANCH in this repository), merged by Chip. `pulls` are full pull
 * requests (GET /pulls/<n>: the list under /commits/<sha>/pulls has no
 * `merged_by`). An issue edited on main after its merge, or brought in by any
 * other pull request, is not approved.
 */
export function approvedBy(pulls, sha) {
  return pulls.some(
    (p) =>
      Boolean(p.merged_at) &&
      p.merged_by?.login === APPROVER &&
      p.merge_commit_sha === sha &&
      p.user?.login === DRAFTER &&
      p.head?.ref === DRAFT_BRANCH &&
      p.head?.repo?.full_name === p.base?.repo?.full_name,
  );
}

/** TourCockpit links tagged with the issue, so a read shows up in TourCockpit's analytics. */
export function tracked(html, campaign) {
  const utm = `utm_source=newsletter&amp;utm_medium=email&amp;utm_campaign=${campaign}`;
  return html.replace(/href="(https:\/\/tourcockpit\.com[^"#]*)(#[^"]*)?"/g, (_, url, hash = '') => `href="${url}${url.includes('?') ? '&amp;' : '?'}${utm}${hash}"`);
}
