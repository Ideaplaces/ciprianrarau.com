/**
 * The storage half of a send, shared by the post sender and the issue
 * sender: the active subscribers of the given lists, and a send's
 * per-recipient ledger rows under its partition (`post-<slug>`,
 * `issue-<id>`). The rules for those rows are in announce.mjs.
 *
 * Spec: docs.ideaplaces.com/active-projects/website/shared-blog
 */

import crypto from 'node:crypto';
import { ALL_LISTS, recipientsFrom } from './recipients.mjs';

/** A log line with each address replaced by a stable tag: the send runs on a public repository. */
export function masked(line) {
  return String(line).replace(/[^\s@(),:]+@[^\s@(),:]+\.[a-z]{2,}/gi, (email) => `subscriber-${crypto.createHash('sha256').update(email.toLowerCase()).digest('hex').slice(0, 8)}`);
}

/**
 * One recipient per address across `lists`. Every list is read, not only
 * the send's: a recipient's unsubscribe link has to cover the lists this
 * send did not go to.
 */
export async function activeRecipients(subscribers, lists) {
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

/** A send's per-recipient ledger rows. */
export async function ledgerRows(sends, partition) {
  const rows = [];
  for await (const row of sends.listEntities({ queryOptions: { filter: `PartitionKey eq '${partition}'` } })) {
    rows.push({ email: row.rowKey, status: row.status, attempts: Number(row.attempts ?? 0) });
  }
  return rows;
}

export async function recordRow(sends, partition, recipient, status, attempts) {
  await sends.upsertEntity(
    {
      partitionKey: partition,
      rowKey: recipient.email,
      lists: recipient.lists.join(','),
      status,
      attempts,
      at: new Date().toISOString(),
    },
    'Merge',
  );
}

/** The row keys under a partition: the posts (`post`) or issues (`issue`) already sent. */
export async function sentKeys(sends, partition) {
  const done = new Set();
  for await (const row of sends.listEntities({ queryOptions: { filter: `PartitionKey eq '${partition}'` } })) done.add(row.rowKey);
  return done;
}
