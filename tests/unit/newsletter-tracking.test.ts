import { describe, expect, it, vi } from 'vitest';
import { checkTracking, recordOutcome, registerTracked } from '../../scripts/newsletter/tracking.mjs';

// The issue sender registers each mail with TourCockpit's email ledger and
// sends the tracked HTML it gets back, or sends nothing.
// Spec: docs.ideaplaces.com/active-projects/website/shared-blog#tourcockpit-news

const payload = { key: 'newsletter:i:a@example.com', from: 'chip@ciprianrarau.com', to: 'a@example.com', subject: 's', plainText: 't', html: '<p>x</p>' };
const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe('registerTracked', () => {
  it('posts to the jobs route with the secret and hands back the tracked HTML', async () => {
    const fetchImpl = reply(200, { emailSendId: 'e1', status: 'queued', html: '<p>tracked</p>' });
    expect(await registerTracked(payload, { base: 'https://tourcockpit.com', secret: 'k', fetchImpl })).toEqual({ send: true, html: '<p>tracked</p>' });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://tourcockpit.com/api/jobs/outreach-email');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['x-jobs-secret']).toBe('k');
    expect(JSON.parse(init.body as string)).toEqual(payload);
  });

  it('says not to send when the ledger already has this mail as sent', async () => {
    expect(await registerTracked(payload, { base: 'b', secret: 'k', fetchImpl: reply(200, { emailSendId: 'e1', status: 'sent' }) })).toEqual({ send: false });
  });

  it('throws rather than send untracked when tracking answers anything else', async () => {
    await expect(registerTracked(payload, { base: 'b', secret: 'k', fetchImpl: reply(503, { error: 'Outreach email tracking is unavailable' }) })).rejects.toThrow(/503/);
    await expect(registerTracked(payload, { base: 'b', secret: 'k', fetchImpl: reply(409, { error: 'different envelope' }) })).rejects.toThrow(/409/);
    await expect(registerTracked(payload, { base: 'b', secret: 'k', fetchImpl: reply(200, { status: 'queued' }) })).rejects.toThrow(/no tracked HTML/);
  });

  it('names the refused field, so whoever reads the run log knows what to fix', async () => {
    const refused = reply(400, { error: 'Invalid outreach email request', fields: [{ field: 'from', message: 'Sender must use tourcockpit.com, ideaplaces.com or ciprianrarau.com' }] });
    await expect(registerTracked(payload, { base: 'b', secret: 'k', fetchImpl: refused })).rejects.toThrow('from: Sender must use tourcockpit.com, ideaplaces.com or ciprianrarau.com');
  });
});

describe('recordOutcome', () => {
  it('patches the outcome with the provider id', async () => {
    const fetchImpl = reply(200, { status: 'sent' });
    await recordOutcome({ key: payload.key, outcome: 'sent', providerMessageId: 'm1' }, { base: 'https://tourcockpit.com', secret: 'k', fetchImpl });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body as string)).toEqual({ key: payload.key, outcome: 'sent', providerMessageId: 'm1' });
  });
});

describe('checkTracking', () => {
  it('asks the route for a dry run with a newsletter-shaped request, and throws on any refusal', async () => {
    const ok = reply(200, { emailSendId: 'outreach-dry-run', status: 'queued', html: '<p>t</p>' });
    await checkTracking({ base: 'https://tourcockpit.com', secret: 'k', fetchImpl: ok });
    const [url, init] = ok.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://tourcockpit.com/api/jobs/outreach-email?dryRun=1');
    expect(JSON.parse(init.body as string)).toMatchObject({ from: 'chip@ciprianrarau.com', html: expect.any(String) });
    await expect(checkTracking({ base: 'b', secret: 'wrong', fetchImpl: reply(401, { error: 'Unauthorized' }) })).rejects.toThrow(/401/);
  });
});
