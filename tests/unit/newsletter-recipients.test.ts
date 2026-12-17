import { describe, expect, it } from 'vitest';
import {
  listsForPost,
  pending,
  postUrlFor,
  recipientsFrom,
  subscribedOnLine,
} from '../../scripts/newsletter/recipients.mjs';

// One blog, three lists, one send: an address on every list gets a post
// once, with one link and one unsubscribe that covers all its lists.
// Spec: docs.ideaplaces.com/active-projects/website/shared-blog

const rows = [
  { list: 'ciprianrarau', email: 'Ana@Example.com', status: 'active' },
  { list: 'ideaplaces', email: 'ana@example.com', status: 'active' },
  { list: 'tourcockpit', email: 'ana@example.com', status: 'active' },
  { list: 'tourcockpit', email: 'ben@example.com', status: 'active' },
  { list: 'ideaplaces', email: 'cat@example.com', status: 'active' },
  { list: 'ciprianrarau', email: 'dan@example.com', status: 'unsubscribed' },
];

describe('listsForPost', () => {
  it('is ciprianrarau plus the post sites, once each, unknown names dropped', () => {
    expect(listsForPost(['ideaplaces', 'ideaplaces', 'medium'])).toEqual(['ciprianrarau', 'ideaplaces']);
    expect(listsForPost(undefined)).toEqual(['ciprianrarau']);
  });

  it('never mails the tourcockpit list a post: its readers get the post in the TourCockpit news issue', () => {
    expect(listsForPost(['tourcockpit', 'ideaplaces'])).toEqual(['ciprianrarau', 'ideaplaces']);
  });
});

describe('recipientsFrom', () => {
  it('sends a post on all three sites once to an address on all three lists', () => {
    const r = recipientsFrom(rows, ['ciprianrarau', 'ideaplaces', 'tourcockpit']);
    expect(r.map((x) => x.email)).toEqual(['ana@example.com', 'cat@example.com', 'ben@example.com']);
    expect(r[0].lists).toEqual(['ciprianrarau', 'ideaplaces', 'tourcockpit']);
  });

  it('leaves out the lists of sites the post is not on, but the unsubscribe still covers them', () => {
    const r = recipientsFrom(rows, listsForPost(['ideaplaces']));
    expect(r.map((x) => x.email)).toEqual(['ana@example.com', 'cat@example.com']);
    expect(r[0].lists).toEqual(['ciprianrarau', 'ideaplaces']);
    expect(r[0].allLists).toEqual(['ciprianrarau', 'ideaplaces', 'tourcockpit']);
    expect(r[1].allLists).toEqual(['ideaplaces']);
  });

  it('orders recipients by the first list they are on, whatever order the rows came in', () => {
    const r = recipientsFrom([...rows].reverse(), ['ciprianrarau', 'ideaplaces', 'tourcockpit']);
    expect(r.map((x) => x.email)).toEqual(['ana@example.com', 'cat@example.com', 'ben@example.com']);
  });

  it('skips unsubscribed rows', () => {
    const r = recipientsFrom(rows, listsForPost([]));
    expect(r.map((x) => x.email)).toEqual(['ana@example.com']);
  });
});

describe('postUrlFor', () => {
  it('links the post on ciprianrarau.com for someone on that list', () => {
    expect(postUrlFor({ email: 'a', lists: ['ciprianrarau', 'tourcockpit'] }, 'p')).toBe(
      'https://ciprianrarau.com/blog/p',
    );
  });

  it('links the post on the site they subscribed on otherwise', () => {
    expect(postUrlFor({ email: 'b', lists: ['tourcockpit'] }, 'p')).toBe('https://tourcockpit.com/blog/p');
    expect(postUrlFor({ email: 'c', lists: ['ideaplaces'] }, 'p')).toBe('https://ideaplaces.com/blog/p');
  });
});

describe('subscribedOnLine', () => {
  it('names where they signed up, in words', () => {
    expect(subscribedOnLine(['ciprianrarau'])).toBe('ciprianrarau.com');
    expect(subscribedOnLine(['ciprianrarau', 'tourcockpit'])).toBe('ciprianrarau.com and tourcockpit.com');
    expect(subscribedOnLine(['ciprianrarau', 'ideaplaces', 'tourcockpit'])).toBe(
      'ciprianrarau.com, ideaplaces.com and tourcockpit.com',
    );
  });
});

describe('the sender names the same lists as the site', () => {
  it('agrees with the store, so a fourth list cannot be added to one and forgotten in the other', async () => {
    const { LISTS } = await import('@/lib/newsletter/store');
    const { ALL_LISTS } = await import('../../scripts/newsletter/recipients.mjs');
    expect([...LISTS]).toEqual(ALL_LISTS);
  });
});

describe('pending', () => {
  it('skips the addresses already in the ledger, so a rerun after a crash never sends twice', () => {
    const r = recipientsFrom(rows, ['ciprianrarau', 'ideaplaces', 'tourcockpit']);
    const left = pending(r, new Set(['ana@example.com', 'ben@example.com']));
    expect(left.map((x) => x.email)).toEqual(['cat@example.com']);
  });
});
