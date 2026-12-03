/**
 * Newsletter sender. Announces a blog post to the subscriber list: the
 * post's intro in a branded email, then a "Read the full post" button back
 * to the site (UTM-tagged so reads show up in analytics), a per-recipient
 * unsubscribe link, and RFC 8058 one-click unsubscribe headers.
 *
 * Sends through Azure Communication Services as chip@ciprianrarau.com.
 * Recipients come from the `subscribers` table: the lists of the sites the
 * post is on (frontmatter `sites`, ciprianrarau always), one recipient per
 * address however many of those lists it is on (recipients.mjs). The
 * `sends` table is the ledger twice over: a row per recipient under
 * `post-<slug>` (queued when the announcement starts, so the set is frozen;
 * sending before the mail, sent after it, failed with its attempt count),
 * so a run that dies halfway never mails anyone twice and a bad address is
 * retried a bounded number of times (announce.mjs); and the `post` row once
 * nothing is left to retry, which is what makes running `--auto` every hour
 * safe. Every mail carries an operation id made from the post and the
 * address, so a send whose answer was lost is not a second send.
 * Spec: docs.ideaplaces.com/active-projects/website/shared-blog
 * `--auto` holds a post for 24 hours after its publishDate (due.mjs), so it
 * can still be edited; the hourly newsletter workflow sends it after that.
 *
 * Usage:
 *   npx tsx scripts/newsletter/send-post.mjs --auto            # announce posts 24h old (deploy + hourly)
 *   npx tsx scripts/newsletter/send-post.mjs --slug my-post    # announce one post now
 *   npx tsx scripts/newsletter/send-post.mjs --slug my-post --to a@b.com   # test send, no ledger
 *   npx tsx scripts/newsletter/send-post.mjs --seed            # mark all published posts as sent
 *   npx tsx scripts/newsletter/send-post.mjs --auto --dry-run  # print what would happen
 *
 * Env: ACS_CONNECTION_STRING, NEWSLETTER_STORAGE_CONNECTION_STRING,
 *      NEWSLETTER_UNSUBSCRIBE_SECRET
 */

import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { TableClient } from '@azure/data-tables';
import { EmailClient } from '@azure/communication-email';
import { unsubscribeToken } from './token.mjs';
import { renderNewPostEmail } from './render-email.tsx';
import { dueForAnnouncement } from './due.mjs';
import { ALL_LISTS, listsForPost, pending, postUrlFor, recipientsFrom, subscribedOnLine } from './recipients.mjs';
import { announceTo, frozen, stuckEmails, toSend } from './announce.mjs';
import crypto from 'node:crypto';

const SITE = 'https://ciprianrarau.com';
const FROM = 'chip@ciprianrarau.com';
const BLOG_DIR = path.join(process.cwd(), 'content', 'blog');

// ---------- args ----------

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null;
};

const mode = {
  auto: flag('auto'),
  seed: flag('seed'),
  slug: opt('slug'),
  to: opt('to'),
  dryRun: flag('dry-run'),
  force: flag('force'),
};

// ---------- env ----------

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

// ---------- posts ----------

function publishedPosts() {
  const now = Date.now();
  return fs
    .readdirSync(BLOG_DIR)
    .filter((f) => f.endsWith('.md') || f.endsWith('.mdx'))
    .map((f) => {
      const slug = f.replace(/\.mdx?$/, '');
      const { data, content } = matter(fs.readFileSync(path.join(BLOG_DIR, f), 'utf8'));
      return { slug, frontmatter: data, content };
    })
    .filter((p) => !p.frontmatter.draft)
    .filter((p) => new Date(p.frontmatter.publishDate).getTime() <= now)
    .sort(
      (a, b) =>
        new Date(b.frontmatter.publishDate).getTime() -
        new Date(a.frontmatter.publishDate).getTime(),
    );
}

async function sentSlugs() {
  const done = new Set();
  for await (const row of sends.listEntities({
    queryOptions: { filter: `PartitionKey eq 'post'` },
  })) {
    done.add(row.rowKey);
  }
  return done;
}

// ---------- recipients ----------

async function activeRecipients(lists) {
  // Every list, not only the post's: a recipient's unsubscribe link has to
  // cover the lists this post did not go to.
  const rows = [];
  for (const list of ALL_LISTS) {
    for await (const row of subscribers.listEntities({
      queryOptions: { filter: `PartitionKey eq '${list}' and status eq 'active'` },
    })) {
      rows.push({ list, email: row.rowKey, status: 'active' });
    }
  }
  return recipientsFrom(rows, lists);
}

/** This post's per-recipient ledger rows. */
async function ledgerRowsFor(slug) {
  const rows = [];
  for await (const row of sends.listEntities({
    queryOptions: { filter: `PartitionKey eq 'post-${slug}'` },
  })) {
    rows.push({ email: row.rowKey, status: row.status, attempts: Number(row.attempts ?? 0) });
  }
  return rows;
}

async function recordRecipient(slug, recipient, status, attempts) {
  await sends.upsertEntity(
    {
      partitionKey: `post-${slug}`,
      rowKey: recipient.email,
      lists: recipient.lists.join(','),
      status,
      attempts,
      at: new Date().toISOString(),
    },
    'Merge',
  );
}

/** A stable id per post and address: ACS treats a repeat with the same id as the same send. */
function operationIdFor(slug, email) {
  const hex = crypto.createHash('sha256').update(`${slug}\n${email}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

// ---------- send ----------

async function sendToRecipient(emailClient, secret, post, recipient) {
  const postUrl = `${postUrlFor(recipient, post.slug)}?utm_source=newsletter&utm_medium=email&utm_campaign=${post.slug}`;
  const token = unsubscribeToken((recipient.allLists ?? recipient.lists).join(','), recipient.email, secret);
  const unsubscribeUrl = `${SITE}/unsubscribe?token=${token}`;
  const oneClickUrl = `${SITE}/api/unsubscribe?token=${token}`;
  const { html, text } = await renderNewPostEmail(post, postUrl, unsubscribeUrl, subscribedOnLine(recipient.allLists ?? recipient.lists));

  const message = {
    senderAddress: FROM,
    replyTo: [{ address: FROM }],
    content: {
      subject: post.frontmatter.title,
      html,
      plainText: text,
    },
    recipients: { to: [{ address: recipient.email }] },
    headers: {
      'List-Unsubscribe': `<${oneClickUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };

  const options = { operationId: operationIdFor(post.slug, recipient.email) };
  try {
    const poller = await emailClient.beginSend(message, options);
    const result = await poller.pollUntilDone();
    if (result.status !== 'Succeeded') {
      throw new Error(`ACS status ${result.status}: ${result.error?.message ?? ''}`);
    }
    return true;
  } catch (err) {
    // Some header names can be rejected by the provider; the mail matters
    // more than the header, so retry once without custom headers.
    if (String(err.message).toLowerCase().includes('header')) {
      delete message.headers;
      const poller = await emailClient.beginSend(message, options);
      const result = await poller.pollUntilDone();
      if (result.status !== 'Succeeded') {
        throw new Error(`ACS status ${result.status}: ${result.error?.message ?? ''}`);
      }
      return true;
    }
    throw err;
  }
}

async function announce(post) {
  const secret = requireEnv('NEWSLETTER_UNSUBSCRIBE_SECRET');

  const lists = listsForPost(post.frontmatter.sites);
  let recipients;
  if (mode.to) {
    recipients = [{ email: mode.to.trim().toLowerCase(), lists: ['ciprianrarau'], allLists: ['ciprianrarau'] }];
  } else {
    const all = await activeRecipients(lists);
    let ledger = mode.force ? [] : await ledgerRowsFor(post.slug);
    const stuck = stuckEmails(ledger);
    if (stuck.length > 0) console.warn(`  ${stuck.length} left "sending" by a run that died (may or may not have been mailed), not retried: ${stuck.join(', ')}`);
    if (!frozen(ledger)) {
      // The announcement starts (or never got past queueing): fix the set now.
      const queued = pending(all, new Set(ledger.map((row) => row.email)));
      if (!mode.dryRun) for (const recipient of queued) await recordRecipient(post.slug, recipient, 'queued', 0);
      ledger = [...ledger, ...queued.map((recipient) => ({ email: recipient.email, status: 'queued', attempts: 0 }))];
    }
    const due = toSend(ledger);
    recipients = all.filter((recipient) => due.has(recipient.email)).map((recipient) => ({ ...recipient, attempts: due.get(recipient.email) }));
  }

  console.log(`Post: ${post.slug} ("${post.frontmatter.title}") on ${lists.join(', ')}`);
  console.log(`Recipients: ${recipients.length}${mode.to ? ' (test send)' : mode.force ? ' (forced, ledger ignored)' : ' not yet sent'}`);

  if (mode.dryRun) {
    for (const r of recipients) console.log(`  would send to ${r.email} (${r.lists.join(', ')}) -> ${postUrlFor(r, post.slug)}`);
    const previewPath = path.join(process.cwd(), `newsletter-preview-${post.slug}.html`);
    const token = unsubscribeToken('ciprianrarau', 'preview@example.com', secret);
    const { html } = await renderNewPostEmail(
      post,
      `${SITE}/blog/${post.slug}?utm_source=newsletter&utm_medium=email&utm_campaign=${post.slug}`,
      `${SITE}/unsubscribe?token=${token}`,
    );
    fs.writeFileSync(previewPath, html);
    console.log(`Dry run: no emails sent. Preview written to ${previewPath}`);
    return;
  }

  const emailClient = new EmailClient(requireEnv('ACS_CONNECTION_STRING'));
  const { sent, failed, givenUp, complete, broken } = await announceTo(recipients, {
    send: (recipient) => sendToRecipient(emailClient, secret, post, recipient),
    record: (recipient, status, attempts) => (mode.to ? Promise.resolve() : recordRecipient(post.slug, recipient, status, attempts)),
    log: (line) => console.log(line),
  });
  console.log(`Done: ${sent} sent, ${failed} failed${givenUp > 0 ? `, ${givenUp} given up` : ''}.`);

  // The post row closes the announcement once nothing is left to retry; with a
  // failure that still has tries, it stays open and the next hourly run retries
  // those addresses alone.
  if (!mode.to && complete) {
    await sends.upsertEntity(
      {
        partitionKey: 'post',
        rowKey: post.slug,
        sentAt: new Date().toISOString(),
        recipients: sent,
        failed,
        mode: 'sent',
      },
      'Replace',
    );
    console.log(`Ledger updated: ${post.slug} marked as sent.`);
  }

  return { sent, failed, broken };
}

// ---------- modes ----------

async function main() {
  const posts = publishedPosts();

  if (mode.seed) {
    const done = await sentSlugs();
    let added = 0;
    for (const post of posts) {
      if (done.has(post.slug)) continue;
      if (mode.dryRun) {
        console.log(`would seed ${post.slug}`);
        continue;
      }
      await sends.upsertEntity(
        {
          partitionKey: 'post',
          rowKey: post.slug,
          sentAt: new Date().toISOString(),
          recipients: 0,
          mode: 'seeded',
        },
        'Replace',
      );
      added++;
    }
    console.log(`Seeded ${added} posts into the ledger (${done.size} were already there).`);
    return;
  }

  if (mode.slug) {
    const post = posts.find((p) => p.slug === mode.slug);
    if (!post) {
      console.error(`No published post with slug "${mode.slug}"`);
      process.exit(1);
    }
    if (!mode.to && !mode.force) {
      const done = await sentSlugs();
      if (done.has(post.slug)) {
        console.error(`"${post.slug}" is already in the sends ledger. Use --force to resend.`);
        process.exit(1);
      }
    }
    const out = await announce(post);
    if (out && out.broken) process.exit(1);
    return;
  }

  if (mode.auto) {
    const candidates = dueForAnnouncement(posts, await sentSlugs());
    if (candidates.length === 0) {
      console.log('No new posts to announce.');
      return;
    }
    // Every due post gets its turn. The run is red only when a post went out
    // to nobody on a first try (the mailer, not an address); a retry run of
    // failed addresses alone stays green, and gives up after MAX_ATTEMPTS.
    let broken = false;
    for (const post of candidates) {
      const out = await announce(post);
      if (out && out.broken) broken = true;
    }
    if (broken) process.exit(1);
    return;
  }

  console.error('Pick a mode: --auto, --slug <slug>, or --seed. Add --dry-run to preview.');
  process.exit(1);
}

await main();
