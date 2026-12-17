/**
 * Who gets a post, and where their email sends them. Pure functions, no
 * storage, so the send rules are tested on their own.
 *
 * Three lists (ciprianrarau, ideaplaces, tourcockpit), one blog, one sender.
 * A post goes to the lists of the sites it is on, ciprianrarau always. One
 * address on several of those lists is one recipient, carrying every list it
 * is on, so the unsubscribe link removes all of them and the footer says
 * where they signed up. The link in the email points at the post on
 * ciprianrarau.com when they are on that list, otherwise at the post on the
 * first site whose list they are on.
 *
 * Spec: docs.ideaplaces.com/active-projects/website/shared-blog
 */

export const SITE_URLS = {
  ciprianrarau: 'https://ciprianrarau.com',
  ideaplaces: 'https://ideaplaces.com',
  tourcockpit: 'https://tourcockpit.com',
};

export const ALL_LISTS = Object.keys(SITE_URLS);

/** Lists a post never mails: the tourcockpit list hears about posts in the TourCockpit news issue (issue.mjs). */
export const ISSUE_LISTS = ['tourcockpit'];

/** The lists a post is announced to: ciprianrarau first, then its sites, known ones only, once each. */
export function listsForPost(sites) {
  const out = ['ciprianrarau'];
  for (const s of sites ?? []) {
    if (s in SITE_URLS && !ISSUE_LISTS.includes(s) && !out.includes(s)) out.push(s);
  }
  return out;
}

/**
 * One recipient per address across `lists`, from the active subscriber rows
 * of every list ({ list, email, status }). A recipient's `lists` are the
 * post's lists it is on, in the order of `lists`; its `allLists` are every
 * list it is active on, so the unsubscribe link and the footer cover lists
 * this post was not sent to. Only active rows count.
 */
export function recipientsFrom(rows, lists) {
  const active = new Map();
  for (const list of ALL_LISTS) {
    for (const row of rows) {
      if (row.list !== list || row.status !== 'active') continue;
      const email = String(row.email).trim().toLowerCase();
      if (!email) continue;
      const on = active.get(email) ?? [];
      if (!on.includes(list)) on.push(list);
      active.set(email, on);
    }
  }
  const out = [];
  for (const [email, allLists] of active) {
    const on = lists.filter((l) => allLists.includes(l));
    if (on.length > 0) out.push({ email, lists: on, allLists });
  }
  return out.sort((a, b) => lists.indexOf(a.lists[0]) - lists.indexOf(b.lists[0]));
}

/** The post's URL for this recipient: on the first site whose list they are on. */
export function postUrlFor(recipient, slug) {
  const list = recipient.lists.find((l) => l in SITE_URLS) ?? 'ciprianrarau';
  return `${SITE_URLS[list]}/blog/${slug}`;
}

/** "ciprianrarau.com", "ciprianrarau.com and tourcockpit.com", "a, b and c". */
export function subscribedOnLine(lists) {
  const hosts = lists.filter((l) => l in SITE_URLS).map((l) => SITE_URLS[l].replace('https://', ''));
  if (hosts.length === 0) return 'ciprianrarau.com';
  if (hosts.length === 1) return hosts[0];
  return `${hosts.slice(0, -1).join(', ')} and ${hosts[hosts.length - 1]}`;
}

/** The recipients not yet in this post's per-recipient ledger, so a rerun after a crash sends to nobody twice. */
export function pending(recipients, sentEmails) {
  return recipients.filter((r) => !sentEmails.has(r.email));
}
