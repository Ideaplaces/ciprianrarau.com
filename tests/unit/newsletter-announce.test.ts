import { describe, expect, it } from 'vitest';
import { MAX_ATTEMPTS, announceTo, frozen, stuckEmails, toSend } from '../../scripts/newsletter/announce.mjs';

// The per-recipient ledger: a run that dies, a mailer that fails, a table
// that fails after the mail went, one bad address. Nobody is mailed twice,
// a failed address is retried a bounded number of times, a stuck one is
// reported, and a late subscriber does not join a post already under way.
// Spec: docs.ideaplaces.com/active-projects/website/shared-blog

const r = (email: string, attempts = 0) => ({ email, lists: ['ciprianrarau'], allLists: ['ciprianrarau'], attempts });

function harness(opts: { failSend?: string[]; failRecord?: (recipient: { email: string }, status: string) => boolean } = {}) {
  const calls: string[] = [];
  const deps = {
    send: async (recipient: { email: string }) => {
      calls.push(`send ${recipient.email}`);
      if (opts.failSend?.includes(recipient.email)) throw new Error('ACS status Failed');
    },
    record: async (recipient: { email: string }, status: string, attempts: number) => {
      if (opts.failRecord?.(recipient, status)) throw new Error('table down');
      calls.push(`record ${recipient.email} ${status} ${attempts}`);
    },
    log: () => {},
  };
  return { calls, deps };
}

describe('announceTo', () => {
  it('writes sending before the mail and sent after it, and closes the post when nothing failed', async () => {
    const { calls, deps } = harness();
    const out = await announceTo([r('a@x'), r('b@x')], deps);
    expect(calls).toEqual([
      'record a@x sending 0',
      'send a@x',
      'record a@x sent 0',
      'record b@x sending 0',
      'send b@x',
      'record b@x sent 0',
    ]);
    expect(out).toEqual({ sent: 2, failed: 0, givenUp: 0, complete: true, broken: false });
  });

  it('marks a mail that did not go as failed with its attempt count and leaves the post open', async () => {
    const { calls, deps } = harness({ failSend: ['b@x'] });
    const out = await announceTo([r('a@x'), r('b@x'), r('c@x')], deps);
    expect(calls).toContain('record b@x failed 1');
    expect(calls).not.toContain('record b@x sent 0');
    expect(out).toEqual({ sent: 2, failed: 1, givenUp: 0, complete: false, broken: false });
  });

  it('gives up on an address at its last try and closes the post, without calling the run broken', async () => {
    const { calls, deps } = harness({ failSend: ['b@x'] });
    const out = await announceTo([r('b@x', 2)], deps, 3);
    expect(calls).toContain('record b@x failed 3');
    expect(out).toEqual({ sent: 0, failed: 1, givenUp: 1, complete: true, broken: false });
  });

  it('gives up after three tries by default', async () => {
    expect(MAX_ATTEMPTS).toBe(3);
    const { deps } = harness({ failSend: ['b@x'] });
    expect((await announceTo([r('b@x', 2)], deps)).givenUp).toBe(1);
    expect((await announceTo([r('b@x', 1)], deps)).givenUp).toBe(0);
  });

  it('goes on to the next recipient when the failed write itself throws', async () => {
    const { calls, deps } = harness({ failSend: ['a@x'], failRecord: (recipient, status) => recipient.email === 'a@x' && status === 'failed' });
    const out = await announceTo([r('a@x'), r('b@x')], deps);
    expect(calls).toContain('record b@x sent 0');
    expect(out).toMatchObject({ sent: 1, failed: 1 });
  });

  it('calls the run broken when nothing went out on a first try', async () => {
    const { deps } = harness({ failSend: ['a@x', 'b@x'] });
    const out = await announceTo([r('a@x'), r('b@x')], deps);
    expect(out.broken).toBe(true);
    expect(out.complete).toBe(false);
  });

  it('keeps a delivered mail as sent when the ledger write after it throws, so it is never resent', async () => {
    let first = true;
    const { calls, deps } = harness({
      failRecord: (recipient, status) => {
        if (recipient.email === 'a@x' && status === 'sent' && first) {
          first = false;
          return true;
        }
        return false;
      },
    });
    const out = await announceTo([r('a@x')], deps);
    expect(calls).toEqual(['record a@x sending 0', 'send a@x', 'record a@x sent 0']);
    expect(out.sent).toBe(1);
    expect(out.complete).toBe(true);
  });
});

describe('the ledger rows', () => {
  const rows = [
    { email: 'a@x', status: 'sent' },
    { email: 'b@x', status: 'failed', attempts: 1 },
    { email: 'c@x', status: 'sending' },
    { email: 'd@x', status: 'queued' },
    { email: 'e@x', status: 'failed', attempts: 3 },
  ];

  it('sends to the queued and the failed with attempts left; sent, sending and given up are done', () => {
    expect([...toSend(rows, 3).entries()]).toEqual([
      ['b@x', 1],
      ['d@x', 0],
    ]);
  });

  it('is frozen once a send started, even one that failed everyone, so a late subscriber does not join', () => {
    expect(frozen(rows)).toBe(true);
    expect(frozen([{ email: 'b@x', status: 'failed', attempts: 1 }])).toBe(true);
    expect(frozen([{ email: 'c@x', status: 'sending' }])).toBe(true);
    expect(frozen([{ email: 'd@x', status: 'queued' }])).toBe(false);
    expect(frozen([])).toBe(false);
  });

  it('reports the rows a dead run left sending', () => {
    expect(stuckEmails(rows)).toEqual(['c@x']);
  });
});
