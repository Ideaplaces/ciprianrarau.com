import { describe, expect, it } from 'vitest';
import matter from 'gray-matter';
import { issueCandidates, issueMarkdown } from '../../scripts/newsletter/issue.mjs';
import { plainText, renderIssueEmail } from '../../scripts/newsletter/render-issue';

// The issue as the reader gets it: every item linked and tagged, the
// screenshots held to the column, the unsubscribe untouched.
// Spec: docs.ideaplaces.com/active-projects/website/shared-blog#tourcockpit-news

const NOW = new Date('2026-12-17T15:00:00Z');
const feed = [
  {
    slug: 'cash-box',
    category: 'feature',
    title: 'The cash box says what is left',
    summary: 'The board counts the cash still to collect.',
    image: { src: 'https://tourcockpit.com/changelog/images/cash.png', alt: 'The cash box' },
    url: 'https://tourcockpit.com/whats-new/cash-box',
    publishedAt: '2026-12-10',
    announcedAt: '2026-12-10',
  },
];
const md = issueMarkdown(issueCandidates({ feed, posts: [], covered: new Set(), floor: '2026-12-01', now: NOW }));
const { data, content } = matter(md);
const issue = { id: 'tourcockpit-2026-12-17', subject: data.subject as string, markdown: content };
const UNSUBSCRIBE = 'https://ciprianrarau.com/unsubscribe?token=reader.sig';

describe('the issue email', () => {
  it('links each item with the issue tagged, holds its screenshot to the column, and keeps the unsubscribe as it is', async () => {
    const { html } = await renderIssueEmail(issue, UNSUBSCRIBE, 'tourcockpit.com');
    expect(html).toContain('href="https://tourcockpit.com/whats-new/cash-box?utm_source=newsletter&amp;utm_medium=email&amp;utm_campaign=tourcockpit-2026-12-17"');
    expect(html).toMatch(/<img[^>]*src="https:\/\/tourcockpit\.com\/changelog\/images\/cash\.png"[^>]*max-width:100%/);
    expect(html).toContain('href="https://ciprianrarau.com/unsubscribe?token=reader.sig"');
    expect(html).toContain('subscribed on <!-- -->tourcockpit.com');
  });

  it('has a plain text part with every link written out and no image lines', async () => {
    const { text } = await renderIssueEmail(issue, UNSUBSCRIBE, 'tourcockpit.com');
    expect(text).toContain('The cash box says what is left\nhttps://tourcockpit.com/whats-new/cash-box');
    expect(text).not.toContain('![');
    expect(text).not.toContain('changelog/images/cash.png');
    expect(text).toContain(`Unsubscribe: ${UNSUBSCRIBE}`);
  });

  it('writes a bracketed title out plainly', () => {
    expect(plainText('## [Pickups \\[beta\\]](https://tourcockpit.com/whats-new/b)')).toBe('Pickups [beta]\nhttps://tourcockpit.com/whats-new/b');
  });

  it('turns an inline link into its words and its address', () => {
    expect(plainText("And 3 more changes on [What's new](https://tourcockpit.com/whats-new).")).toBe(
      "And 3 more changes on What's new (https://tourcockpit.com/whats-new).",
    );
  });
});
