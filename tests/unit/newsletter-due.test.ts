import { describe, it, expect } from 'vitest';
// @ts-expect-error plain ESM script, no types
import { dueForAnnouncement } from '../../scripts/newsletter/due.mjs';

const HOUR = 60 * 60 * 1000;
const now = Date.parse('2026-12-01T12:00:00Z');
const post = (slug: string, hoursAgo: number) => ({
  slug,
  frontmatter: { publishDate: new Date(now - hoursAgo * HOUR) },
});

describe('dueForAnnouncement', () => {
  it('holds a post for the first 24 hours after it is published', () => {
    expect(dueForAnnouncement([post('fresh', 23)], new Set(), now)).toEqual([]);
  });

  it('announces a post once it is 24 hours old', () => {
    const due = dueForAnnouncement([post('ready', 25)], new Set(), now);
    expect(due.map((p: { slug: string }) => p.slug)).toEqual(['ready']);
  });

  it('never announces a post that is already in the ledger', () => {
    expect(dueForAnnouncement([post('ready', 25)], new Set(['ready']), now)).toEqual([]);
  });

  it('announces at exactly 24 hours, not a millisecond before', () => {
    const at = (ms: number) => [{ slug: 'p', frontmatter: { publishDate: new Date(now - ms) } }];
    expect(dueForAnnouncement(at(24 * HOUR), new Set(), now)).toHaveLength(1);
    expect(dueForAnnouncement(at(24 * HOUR - 1), new Set(), now)).toHaveLength(0);
  });

  it('keeps a post in the window up to exactly 14 days', () => {
    const at = (ms: number) => [{ slug: 'p', frontmatter: { publishDate: new Date(now - ms) } }];
    expect(dueForAnnouncement(at(14 * 24 * HOUR), new Set(), now)).toHaveLength(1);
    expect(dueForAnnouncement(at(14 * 24 * HOUR + 1), new Set(), now)).toHaveLength(0);
  });

  it('uses the real clock when no time is given', () => {
    const real = [{ slug: 'p', frontmatter: { publishDate: new Date(Date.now() - 25 * HOUR) } }];
    expect(dueForAnnouncement(real, new Set())).toHaveLength(1);
  });

  it('leaves posts older than the 14 day window alone', () => {
    expect(dueForAnnouncement([post('old', 15 * 24)], new Set(), now)).toEqual([]);
  });
});
