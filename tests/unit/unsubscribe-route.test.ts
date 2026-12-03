import { afterEach, describe, expect, it, vi } from 'vitest';
import { signUnsubscribeToken, verifyUnsubscribeToken, listsOf } from '@/lib/newsletter/token';

const markUnsubscribed = vi.fn();
vi.mock('@/lib/newsletter/store', () => ({
  markUnsubscribed: (...args: unknown[]) => markUnsubscribed(...args),
}));

import { POST } from '../../app/api/unsubscribe/route';
import UnsubscribePage from '../../app/unsubscribe/page';

// One unsubscribe removes every list the address is on: the token carries
// them all, so someone on two lists is not kept on the second.
// Spec: docs.ideaplaces.com/active-projects/website/shared-blog

const SECRET = 'test-secret';

afterEach(() => {
  markUnsubscribed.mockReset();
  delete process.env.NEWSLETTER_UNSUBSCRIBE_SECRET;
});

describe('listsOf', () => {
  it('reads one list or several from the token payload', () => {
    expect(listsOf({ list: 'ciprianrarau', email: 'a@b.c' })).toEqual(['ciprianrarau']);
    expect(listsOf({ list: 'ciprianrarau,tourcockpit', email: 'a@b.c' })).toEqual(['ciprianrarau', 'tourcockpit']);
    expect(listsOf({ list: ' ideaplaces , ,tourcockpit', email: 'a@b.c' })).toEqual(['ideaplaces', 'tourcockpit']);
  });
});

describe('POST /api/unsubscribe', () => {
  it('marks every list in the token unsubscribed', async () => {
    process.env.NEWSLETTER_UNSUBSCRIBE_SECRET = SECRET;
    const token = signUnsubscribeToken('ciprianrarau,tourcockpit', 'Ana@Example.com', SECRET);
    expect(verifyUnsubscribeToken(token, SECRET)).toEqual({ list: 'ciprianrarau,tourcockpit', email: 'ana@example.com' });
    const res = await POST(new Request(`http://localhost/api/unsubscribe?token=${token}`, { method: 'POST' }));
    expect(res.status).toBe(200);
    expect(markUnsubscribed.mock.calls).toEqual([
      ['ciprianrarau', 'ana@example.com'],
      ['tourcockpit', 'ana@example.com'],
    ]);
  });

  it('removes every list from the human-visible page too', async () => {
    process.env.NEWSLETTER_UNSUBSCRIBE_SECRET = SECRET;
    const token = signUnsubscribeToken('ideaplaces,tourcockpit', 'ben@example.com', SECRET);
    await UnsubscribePage({ searchParams: Promise.resolve({ token }) });
    expect(markUnsubscribed.mock.calls).toEqual([
      ['ideaplaces', 'ben@example.com'],
      ['tourcockpit', 'ben@example.com'],
    ]);
  });

  it('refuses a bad token without touching storage', async () => {
    process.env.NEWSLETTER_UNSUBSCRIBE_SECRET = SECRET;
    const res = await POST(new Request('http://localhost/api/unsubscribe?token=nope', { method: 'POST' }));
    expect(res.status).toBe(400);
    expect(markUnsubscribed).not.toHaveBeenCalled();
  });
});
