import { describe, it, expect } from 'vitest';
import { getPost, normalizeFrontmatter } from '@/lib/blog';

describe('getPost', () => {
  it('reads a real post with its date as an ISO string and every other field kept', () => {
    const post = getPost('security-at-the-database-level');
    expect(post?.frontmatter.publishDate).toBe('2026-11-28T20:15:00.000Z');
    expect(post?.frontmatter.title).toBe('In TourCockpit, the Database Decides Who Sees What');
    expect(post?.frontmatter.draft).toBe(false);
  });
});

describe('normalizeFrontmatter', () => {
  it('turns a YAML date into an ISO string, so server and client render the same dateTime', () => {
    const fm = normalizeFrontmatter({ title: 't', publishDate: new Date('2026-11-28T20:15:00Z') });
    expect(fm.publishDate).toBe('2026-11-28T20:15:00.000Z');
  });

  it('turns a YAML updateDate into an ISO string too', () => {
    const fm = normalizeFrontmatter({ title: 't', publishDate: '2026-04-25', updateDate: new Date('2026-05-01T00:00:00Z') });
    expect(fm.updateDate).toBe('2026-05-01T00:00:00.000Z');
  });

  it('keeps a quoted date string as it is', () => {
    const fm = normalizeFrontmatter({ title: 't', publishDate: '2026-04-25' });
    expect(fm.publishDate).toBe('2026-04-25');
  });
});
