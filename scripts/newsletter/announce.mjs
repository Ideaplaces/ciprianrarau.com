/**
 * The send loop, with its storage and its mailer injected, so the rules of
 * the per-recipient ledger are tested without a table or a mailbox.
 *
 * The ledger under `post-<slug>` holds one row per address:
 *
 * - `queued` when the announcement starts: the recipient set is frozen then,
 *   so someone who subscribes while a post is being retried does not get it;
 * - `sending` right before the mail, `sent` right after it. A delivered mail
 *   is `sent` even when the write after it throws (one retry), so a storage
 *   hiccup never mails anyone twice; a run that dies between `sending` and
 *   the mail leaves the row `sending`, which is never retried (at most once)
 *   and is reported;
 * - `failed`, with the attempt count, when the mail did not go. A failed
 *   address is retried on the next runs, MAX_ATTEMPTS times in all, then
 *   given up so one bad address cannot keep a post open for ever;
 * - the post is closed (the `post` row) once nothing is left to retry.
 *
 * Spec: docs.ideaplaces.com/active-projects/website/shared-blog
 */

export const MAX_ATTEMPTS = 3;

/** Whether this post's send already started: then the recipient set is frozen. */
export function frozen(rows) {
  return rows.some((row) => row.status !== 'queued');
}

/** The addresses to mail in this run: queued, or failed with attempts left. */
export function toSend(rows, maxAttempts = MAX_ATTEMPTS) {
  const out = new Map();
  for (const row of rows) {
    if (row.status === 'queued') out.set(row.email, 0);
    else if (row.status === 'failed' && (row.attempts ?? 1) < maxAttempts) out.set(row.email, row.attempts ?? 1);
  }
  return out;
}

/** The addresses a dead run left `sending`: may or may not have been mailed, never retried. Reported, not resent. */
export function stuckEmails(rows) {
  return rows.filter((row) => row.status === 'sending').map((row) => row.email);
}

/**
 * Mail every recipient, recording each in the ledger. `deps.send(recipient)`
 * delivers; `deps.record(recipient, status, attempts)` writes the ledger row.
 * A recipient carries `attempts`, the failed tries before this run.
 */
export async function announceTo(recipients, deps, maxAttempts = MAX_ATTEMPTS) {
  let sent = 0;
  let failed = 0;
  let givenUp = 0;
  let firstTryFailed = 0;
  for (const recipient of recipients) {
    const attempts = recipient.attempts ?? 0;
    let delivered = false;
    try {
      await deps.record(recipient, 'sending', attempts);
      await deps.send(recipient);
      delivered = true;
      sent++;
      deps.log?.(`  sent to ${recipient.email} (${recipient.lists.join(', ')})`);
      await deps.record(recipient, 'sent', attempts);
    } catch (err) {
      if (delivered) {
        deps.log?.(`  ledger write failed after delivery to ${recipient.email}: ${err.message}`);
        await deps.record(recipient, 'sent', attempts).catch((e) => deps.log?.(`  ledger retry failed for ${recipient.email}: ${e.message}`));
        continue;
      }
      failed++;
      if (attempts === 0) firstTryFailed++;
      if (attempts + 1 >= maxAttempts) givenUp++;
      deps.log?.(`  FAILED for ${recipient.email} (try ${attempts + 1} of ${maxAttempts}): ${err.message}`);
      await deps.record(recipient, 'failed', attempts + 1).catch((e) => deps.log?.(`  ledger write failed for ${recipient.email}: ${e.message}`));
    }
  }
  return {
    sent,
    failed,
    givenUp,
    /** Nothing left to retry: every failure was its last try. */
    complete: failed === givenUp,
    /** Nothing went out and at least one address was on its first try: the run, not an address, failed. */
    broken: sent === 0 && firstTryFailed > 0,
  };
}
