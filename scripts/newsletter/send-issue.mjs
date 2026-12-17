/**
 * The TourCockpit news sender. Sends each issue in content/newsletter/ that
 * Chip approved (its pull request merged by him, issue.mjs `approvedBy`) and
 * that the `sends` ledger has not closed, to the active `tourcockpit` list.
 *
 * Every recipient's mail is registered before the first one goes, so a
 * tracking refusal stops the run red without spending anyone's tries.
 * Per recipient: the issue rendered with their unsubscribe link, registered
 * with TourCockpit's email ledger for the open pixel and the wrapped links
 * (tracking.mjs; no tracked HTML, no mail), sent through ACS as
 * chip@ciprianrarau.com with an operation id made from the issue and the
 * address, then the outcome recorded there. The per-recipient rows under
 * `issue-<id>` and the closing `issue` row follow announce.mjs, the same as a
 * post. An issue on main that Chip did not merge is refused and turns the
 * run red.
 *
 * Usage:
 *   npx tsx scripts/newsletter/send-issue.mjs --auto                      # every approved, unsent issue (hourly)
 *   npx tsx scripts/newsletter/send-issue.mjs --id <id> --to a@b.com      # test send, tracked, no approval, no ledger
 *   npx tsx scripts/newsletter/send-issue.mjs --auto --dry-run            # who would get what, preview HTML
 *
 * Env: ACS_CONNECTION_STRING, NEWSLETTER_STORAGE_CONNECTION_STRING,
 *      NEWSLETTER_UNSUBSCRIBE_SECRET, TOURCOCKPIT_OUTREACH_SECRET,
 *      GH_TOKEN and GITHUB_REPOSITORY (the approval check)
 *
 * Spec: docs.ideaplaces.com/active-projects/website/shared-blog#tourcockpit-news
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import matter from 'gray-matter';
import { TableClient } from '@azure/data-tables';
import { EmailClient } from '@azure/communication-email';
import { unsubscribeToken } from './token.mjs';
import { renderIssueEmail } from './render-issue.tsx';
import { approvedBy, TOURCOCKPIT } from './issue.mjs';
import { lastChange } from './git.mjs';
import { pending, subscribedOnLine } from './recipients.mjs';
import { activeRecipients, ledgerRows, masked, recordRow, sentKeys } from './ledger.mjs';
import { announceTo, frozen, stuckEmails, toSend } from './announce.mjs';
import { checkTracking, recordOutcome, registerTracked } from './tracking.mjs';

const SITE = 'https://ciprianrarau.com';
const FROM = 'chip@ciprianrarau.com';
const ISSUE_DIR = path.join(process.cwd(), 'content', 'newsletter');

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null;
};
const mode = { auto: flag('auto'), id: opt('id'), to: opt('to'), dryRun: flag('dry-run') };


function requireEnv(name) {
  const v = process.env[name];
  if (!v) {
    console.error(`Missing env var ${name}`);
    process.exit(1);
  }
  return v;
}

const storageConn = requireEnv('NEWSLETTER_STORAGE_CONNECTION_STRING');
const subscribers = TableClient.fromConnectionString(storageConn, 'subscribers');
const sends = TableClient.fromConnectionString(storageConn, 'sends');

function readIssues() {
  if (!fs.existsSync(ISSUE_DIR)) return [];
  return fs
    .readdirSync(ISSUE_DIR)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => {
      const { data, content } = matter(fs.readFileSync(path.join(ISSUE_DIR, f), 'utf8'));
      return { id: f.replace(/\.md$/, ''), file: path.join('content', 'newsletter', f), list: data.list, subject: data.subject, markdown: content.trim() };
    });
}

const gh = (route) => JSON.parse(execFileSync('gh', ['api', route], { encoding: 'utf8' }));

function approved(issue) {
  const sha = lastChange(issue.file);
  if (!sha) return false;
  const repo = requireEnv('GITHUB_REPOSITORY');
  const pulls = gh(`repos/${repo}/commits/${sha}/pulls`).map((p) => gh(`repos/${repo}/pulls/${p.number}`));
  return approvedBy(pulls, sha);
}

const log = (line) => console.log(masked(line));

function operationIdFor(id, email) {
  const hex = crypto.createHash('sha256').update(`issue\n${id}\n${email}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

const trackingDeps = () => ({ base: TOURCOCKPIT, secret: requireEnv('TOURCOCKPIT_OUTREACH_SECRET') });

/** Renders and registers one recipient's mail: the tracked HTML to send, or null when the ledger already has it as sent. */
async function prepare(issue, recipient, key) {
  const lists = recipient.allLists ?? recipient.lists;
  const token = unsubscribeToken(lists.join(','), recipient.email, requireEnv('NEWSLETTER_UNSUBSCRIBE_SECRET'));
  const { html, text } = await renderIssueEmail(issue, `${SITE}/unsubscribe?token=${token}`, subscribedOnLine(lists));
  const registered = await registerTracked({ key, from: FROM, to: recipient.email, subject: issue.subject, plainText: text, html }, trackingDeps());
  return registered.send ? { key, token, text, html: registered.html } : null;
}

async function deliver(emailClient, issue, recipient, prepared) {
  if (!prepared) return;
  const { key, token, text } = prepared;
  const deps = trackingDeps();
  const message = {
    senderAddress: FROM,
    replyTo: [{ address: FROM }],
    content: { subject: issue.subject, html: prepared.html, plainText: text },
    recipients: { to: [{ address: recipient.email }] },
    headers: { 'List-Unsubscribe': `<${SITE}/api/unsubscribe?token=${token}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  };
  let result;
  try {
    const poller = await emailClient.beginSend(message, { operationId: operationIdFor(issue.id, recipient.email) });
    result = await poller.pollUntilDone();
    if (result.status !== 'Succeeded') throw new Error(`ACS status ${result.status}: ${result.error?.message ?? ''}`);
  } catch (err) {
    await recordOutcome({ key, outcome: 'failed', error: String(err.message) }, deps).catch((e) => console.warn(masked(`  outcome not recorded for ${recipient.email}: ${e.message}`)));
    throw err;
  }
  await recordOutcome({ key, outcome: 'sent', providerMessageId: result.id }, deps).catch((e) => console.warn(masked(`  delivered to ${recipient.email}, outcome not recorded: ${e.message}`)));
}

async function send(issue) {
  const partition = `issue-${issue.id}`;
  let recipients;
  if (mode.to) {
    recipients = [{ email: mode.to.trim().toLowerCase(), lists: ['tourcockpit'], allLists: ['tourcockpit'] }];
  } else {
    const all = await activeRecipients(subscribers, ['tourcockpit']);
    let ledger = await ledgerRows(sends, partition);
    const stuck = stuckEmails(ledger);
    if (stuck.length > 0) console.warn(masked(`  ${stuck.length} left "sending" by a run that died, not retried: ${stuck.join(', ')}`));
    if (!frozen(ledger)) {
      const queued = pending(all, new Set(ledger.map((row) => row.email)));
      if (!mode.dryRun) for (const r of queued) await recordRow(sends, partition, r, 'queued', 0);
      ledger = [...ledger, ...queued.map((r) => ({ email: r.email, status: 'queued', attempts: 0 }))];
    }
    const due = toSend(ledger);
    recipients = all.filter((r) => due.has(r.email)).map((r) => ({ ...r, attempts: due.get(r.email) }));
  }

  console.log(`Issue: ${issue.id} ("${issue.subject}"), ${recipients.length} recipient(s)${mode.to ? ' (test send)' : ''}`);
  if (mode.dryRun) {
    for (const r of recipients) log(`  would send to ${r.email}`);
    const { html } = await renderIssueEmail(issue, `${SITE}/unsubscribe?token=preview`, 'tourcockpit.com');
    const previewPath = path.join(process.cwd(), `newsletter-preview-${issue.id}.html`);
    fs.writeFileSync(previewPath, html);
    console.log(`Dry run: nothing sent. Preview written to ${previewPath}`);
    return { broken: false };
  }

  const stamp = mode.to ? `:${Date.now()}` : '';
  const prepared = new Map();
  try {
    for (const r of recipients) prepared.set(r.email, await prepare(issue, r, `newsletter${mode.to ? '-test' : ''}:${issue.id}:${r.email}${stamp}`));
  } catch (err) {
    console.error(masked(`  tracking refused a registration, nothing sent and no try spent: ${err.message}`));
    return { broken: true, failed: recipients.length };
  }

  const emailClient = new EmailClient(requireEnv('ACS_CONNECTION_STRING'));
  const out = await announceTo(recipients, {
    send: (r) => deliver(emailClient, issue, r, prepared.get(r.email)),
    record: (r, status, attempts) => (mode.to ? Promise.resolve() : recordRow(sends, partition, r, status, attempts)),
    log,
  });
  console.log(`Done: ${out.sent} sent, ${out.failed} failed${out.givenUp > 0 ? `, ${out.givenUp} given up` : ''}.`);
  if (!mode.to && out.complete) {
    await sends.upsertEntity({ partitionKey: 'issue', rowKey: issue.id, sentAt: new Date().toISOString(), recipients: out.sent, failed: out.failed }, 'Replace');
    console.log(`Ledger updated: ${issue.id} marked as sent.`);
  }
  return out;
}

async function main() {
  if (!mode.dryRun) {
    for (const name of ['ACS_CONNECTION_STRING', 'NEWSLETTER_UNSUBSCRIBE_SECRET', 'TOURCOCKPIT_OUTREACH_SECRET']) requireEnv(name);
    if (mode.auto) for (const name of ['GH_TOKEN', 'GITHUB_REPOSITORY']) requireEnv(name);
  }
  const issues = readIssues().filter((i) => i.list === 'tourcockpit');
  if (mode.id) {
    const issue = issues.find((i) => i.id === mode.id);
    if (!issue) {
      console.error(`No issue "${mode.id}" in content/newsletter/`);
      process.exit(1);
    }
    if (!mode.to && !mode.dryRun) {
      console.error('--id sends only a test (--to) or a --dry-run; a real send goes through --auto after approval.');
      process.exit(1);
    }
    const out = await send(issue);
    if (out.failed > 0) process.exit(1);
    return;
  }
  if (!mode.auto) {
    console.error('Pick a mode: --auto, or --id <id> with --to or --dry-run.');
    process.exit(1);
  }
  const done = await sentKeys(sends, 'issue');
  const open = issues.filter((i) => !done.has(i.id));
  if (open.length === 0) return;
  if (!mode.dryRun) await checkTracking({ base: TOURCOCKPIT, secret: requireEnv('TOURCOCKPIT_OUTREACH_SECRET') });
  let red = false;
  for (const issue of open) {
    if (!approved(issue)) {
      console.error(`REFUSED ${issue.id}: it reached main without a pull request merged by Chip, so it is not approved.`);
      red = true;
      continue;
    }
    const out = await send(issue);
    if (out.broken) red = true;
  }
  if (red) process.exit(1);
}

await main();
