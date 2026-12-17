/**
 * Open and click tracking for the issue, through TourCockpit's email ledger
 * (`/api/jobs/outreach-email`): register each mail first and send the HTML
 * that comes back, with its pixel and wrapped links; record the outcome after.
 * A registration that does not hand back tracked HTML is an error, so the
 * sender never mails an untracked copy.
 *
 * Spec: docs.ideaplaces.com/active-projects/website/shared-blog#tourcockpit-news
 */

const path = '/api/jobs/outreach-email';

async function call(method, body, { base, secret, fetchImpl = fetch }, query = '') {
  const res = await fetchImpl(`${base}${path}${query}`, {
    method,
    headers: { 'content-type': 'application/json', 'x-jobs-secret': secret },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const fields = (json.fields ?? []).map((f) => `${f.field}: ${f.message}`).join('; ');
    throw new Error(`tracking ${method} answered ${res.status}: ${json.error ?? ''}${fields ? ` (${fields})` : ''}`);
  }
  return json;
}

/** `{ send: true, html }` for a mail to send now; `{ send: false }` when the ledger already has it as sent. */
export async function registerTracked(payload, deps) {
  const json = await call('POST', payload, deps);
  if (json.status === 'sent') return { send: false };
  if (json.status !== 'queued' || typeof json.html !== 'string') throw new Error(`tracking gave no tracked HTML (status ${json.status})`);
  return { send: true, html: json.html };
}

export async function recordOutcome(outcome, deps) {
  await call('PATCH', outcome, deps);
}

/** Before an issue's first send: the route takes this secret and this sender, and tracking is on. */
export async function checkTracking(deps) {
  const probe = { key: 'newsletter-check', from: 'chip@ciprianrarau.com', to: 'check@example.com', subject: 'check', plainText: 'check', html: '<html><body><a href="https://tourcockpit.com/">check</a></body></html>' };
  const json = await call('POST', probe, deps, '?dryRun=1');
  if (typeof json.html !== 'string') throw new Error('tracking check gave no tracked HTML');
}
