import { describe, expect, it } from 'vitest';
import { approvedBy, coveredIds, issueCandidates, issueDue, issueMarkdown, tracked } from '../../scripts/newsletter/issue.mjs';

// The TourCockpit news issue: what goes in, when a draft is due, what the
// draft says, and who may approve it.
// Spec: docs.ideaplaces.com/active-projects/website/shared-blog#tourcockpit-news

const NOW = new Date('2026-12-20T15:00:00Z');
const FLOOR = '2026-12-01';

const entry = (slug: string, over: Record<string, unknown> = {}) => ({
  slug,
  category: 'improvement',
  title: `Entry ${slug}`,
  summary: `What ${slug} does.`,
  image: { src: `https://tourcockpit.com/changelog/images/${slug}.png`, alt: `${slug} screen` },
  url: `https://tourcockpit.com/whats-new/${slug}`,
  publishedAt: '2026-12-10',
  announcedAt: '2026-12-10',
  ...over,
});

const post = (slug: string, over: Record<string, unknown> = {}) => ({
  slug,
  frontmatter: { title: `Post ${slug}`, excerpt: `About ${slug}.`, publishDate: '2026-12-18', sites: ['tourcockpit'], ...over },
});

describe('issueCandidates', () => {
  it('takes public entries and TourCockpit posts since the floor, and drops what an earlier issue covered', () => {
    const got = issueCandidates({
      feed: [entry('a'), entry('old', { announcedAt: '2026-11-20' }), entry('done')],
      posts: [post('p'), post('other-site', { sites: ['ideaplaces'] })],
      covered: new Set(['whats-new:done']),
      floor: FLOOR,
      now: NOW,
    });
    expect(got.map((c) => c.id)).toEqual(['post:p', 'whats-new:a']);
  });

  it('counts a late-written entry by the day it was announced', () => {
    const got = issueCandidates({ feed: [entry('late', { publishedAt: '2026-11-02', announcedAt: '2026-12-12' })], posts: [], covered: new Set(), floor: FLOOR, now: NOW });
    expect(got.map((c) => c.id)).toEqual(['whats-new:late']);
  });

  it('never repeats a post from before 2026-12-17, which already reached the list as a post email', () => {
    const got = issueCandidates({ feed: [], posts: [post('mailed', { publishDate: '2026-12-02' })], covered: new Set(), floor: FLOOR, now: NOW });
    expect(got).toEqual([]);
  });

  it('leaves a post out while it is still in its 24 hour hold, and a draft post always', () => {
    const got = issueCandidates({
      feed: [],
      posts: [post('fresh', { publishDate: '2026-12-20T08:00:00Z' }), post('draft', { draft: true })],
      covered: new Set(),
      floor: FLOOR,
      now: NOW,
    });
    expect(got).toEqual([]);
  });

  it('puts posts first, then features, then improvements, newest first within each', () => {
    const got = issueCandidates({
      feed: [entry('i-old', { announcedAt: '2026-12-02' }), entry('f', { category: 'feature' }), entry('i-new', { announcedAt: '2026-12-15' })],
      posts: [post('p')],
      covered: new Set(),
      floor: FLOOR,
      now: NOW,
    });
    expect(got.map((c) => c.id)).toEqual(['post:p', 'whats-new:f', 'whats-new:i-new', 'whats-new:i-old']);
  });
});

describe('issueDue', () => {
  const day = 24 * 60 * 60 * 1000;
  it('is due at three items or more', () => {
    expect(issueDue({ count: 3, lastIssueAt: new Date(NOW.getTime() - 2 * day), now: NOW })).toBe(true);
    expect(issueDue({ count: 4, lastIssueAt: new Date(NOW.getTime() - 2 * day), now: NOW })).toBe(true);
  });
  it('is due with one item once a month has passed', () => {
    expect(issueDue({ count: 1, lastIssueAt: new Date(NOW.getTime() - 30 * day), now: NOW })).toBe(true);
    expect(issueDue({ count: 2, lastIssueAt: new Date(NOW.getTime() - 29 * day), now: NOW })).toBe(false);
  });
  it('is never due with nothing to say', () => {
    expect(issueDue({ count: 0, lastIssueAt: new Date(NOW.getTime() - 90 * day), now: NOW })).toBe(false);
  });
});

describe('issueMarkdown', () => {
  const candidates = issueCandidates({
    feed: Array.from({ length: 10 }, (_, i) => entry(`e${i}`, { announcedAt: `2026-12-${String(10 + i).padStart(2, '0')}` })),
    posts: [post('p')],
    covered: new Set(),
    floor: FLOOR,
    now: NOW,
  });
  const md = issueMarkdown(candidates);

  it('lists the first eight with their picture and link, and folds the rest into one line', () => {
    expect(md.match(/^## /gm)).toHaveLength(8);
    expect(md).toContain('## [Post p](https://tourcockpit.com/blog/p)');
    expect(md).toContain('![e9 screen](https://tourcockpit.com/changelog/images/e9.png)');
    expect(md).toContain("And 3 more changes on [What's new](https://tourcockpit.com/whats-new).");
  });

  it('records every item it covers, folded ones included, so the next issue starts after them', () => {
    expect(coveredIds([md]).size).toBe(11);
  });

  it('is a tourcockpit issue with a subject named after its first item', () => {
    expect(md).toMatch(/^---\nlist: tourcockpit\nsubject: "TourCockpit news: Post p"\n/);
  });
});

describe('approvedBy', () => {
  const REPO = { full_name: 'Ideaplaces/ciprianrarau.com' };
  const SHA = 'abc123';
  const draft = (over: Record<string, unknown> = {}) => ({
    merged_at: '2026-12-17T10:00:00Z',
    merged_by: { login: 'crarau' },
    merge_commit_sha: SHA,
    user: { login: 'ideaplaces-clips[bot]' },
    head: { ref: 'newsletter/tourcockpit-next', repo: REPO },
    base: { repo: REPO },
    ...over,
  });

  it("approves the drafter's own pull request, merged by Chip, when its merge is the file's last change", () => {
    expect(approvedBy([draft()], SHA)).toBe(true);
  });

  it('refuses a merge by anyone else, or no merge', () => {
    expect(approvedBy([draft({ merged_by: { login: 'github-actions[bot]' } })], SHA)).toBe(false);
    expect(approvedBy([draft({ merged_at: null, merged_by: null })], SHA)).toBe(false);
    expect(approvedBy([draft({ merged_at: null })], SHA)).toBe(false);
    expect(approvedBy([], SHA)).toBe(false);
  });

  it('refuses an issue a session brought in through its own pull request', () => {
    expect(approvedBy([draft({ user: { login: 'crarau' }, head: { ref: 'feature/x', repo: REPO } })], SHA)).toBe(false);
    expect(approvedBy([draft({ head: { ref: 'feature/x', repo: REPO } })], SHA)).toBe(false);
  });

  it('refuses a fork that named its branch like the drafter', () => {
    expect(approvedBy([draft({ head: { ref: 'newsletter/tourcockpit-next', repo: { full_name: 'someone/ciprianrarau.com' } } })], SHA)).toBe(false);
  });

  it('refuses an issue changed on main after the approving merge', () => {
    expect(approvedBy([draft()], 'a-later-commit')).toBe(false);
  });
});

describe('the same entry twice in the feed', () => {
  it('is one item, so it cannot make an issue due on its own', () => {
    const got = issueCandidates({ feed: [entry('a'), entry('a')], posts: [], covered: new Set(), floor: FLOOR, now: NOW });
    expect(got.map((c) => c.id)).toEqual(['whats-new:a']);
  });
});

describe('a title with brackets', () => {
  it('stays one link in the draft', () => {
    const md = issueMarkdown(issueCandidates({ feed: [entry('b', { title: 'Pickups [beta] on the board' })], posts: [], covered: new Set(), floor: FLOOR, now: NOW }));
    expect(md).toContain('## [Pickups \\[beta\\] on the board](https://tourcockpit.com/whats-new/b)');
  });
});

describe('tracked', () => {
  it('puts the tags before a fragment, so the page still scrolls to it', () => {
    expect(tracked('<a href="https://tourcockpit.com/help/board#cash">x</a>', 'i')).toBe(
      '<a href="https://tourcockpit.com/help/board?utm_source=newsletter&amp;utm_medium=email&amp;utm_campaign=i#cash">x</a>',
    );
  });


  it('tags TourCockpit links with the issue, and leaves the unsubscribe alone', () => {
    expect(tracked('<a href="https://tourcockpit.com/whats-new/a">x</a><a href="https://ciprianrarau.com/unsubscribe?token=t">u</a>', 'tourcockpit-2026-12-17')).toBe(
      '<a href="https://tourcockpit.com/whats-new/a?utm_source=newsletter&amp;utm_medium=email&amp;utm_campaign=tourcockpit-2026-12-17">x</a><a href="https://ciprianrarau.com/unsubscribe?token=t">u</a>',
    );
  });
});
