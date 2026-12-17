/**
 * Drafts the next TourCockpit news issue, daily. Nothing here sends: the
 * draft is a pull request, and Chip merging it is the approval send-issue.mjs
 * checks for.
 *
 * Gathers what no earlier issue covered (tourcockpit.com's public What's new
 * feed and the posts marked for TourCockpit, issue.mjs), and when an issue is
 * due writes it to content/newsletter/<id>.md on the branch
 * newsletter/tourcockpit-next:
 *
 * - no open draft: opens the pull request and posts the ask to the private
 *   #subscribers channel, with the subscriber counts (kept off GitHub, the
 *   repository is public);
 * - an open draft whose last commit is the drafter's: rewrites it with the
 *   new items folded in, quietly;
 * - an open draft without the `asked-on-discord` label (the post failed
 *   last time): asks again, then labels it;
 * - an open draft Chip edited: left alone.
 *
 * Usage: npx tsx scripts/newsletter/draft-issue.mjs [--dry-run]
 * Env: GH_TOKEN, GITHUB_REPOSITORY, NEWSLETTER_STORAGE_CONNECTION_STRING,
 *      DISCORD_WEBHOOK_SUBSCRIBERS
 *
 * Spec: docs.ideaplaces.com/active-projects/website/shared-blog#tourcockpit-news
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { TableClient } from '@azure/data-tables';
import { coveredIds, DRAFT_BRANCH, issueCandidates, issueDue, issueMarkdown, TOURCOCKPIT } from './issue.mjs';
import { readPublishedPosts } from './posts.mjs';

export const FLOOR = '2026-12-01';
const BRANCH = DRAFT_BRANCH;
const ASKED = 'asked-on-discord';
const BOT = { name: 'ideaplaces-clips[bot]', email: '338195297+ideaplaces-clips[bot]@users.noreply.github.com' };
const CHIP_DISCORD = '908834861526175844';
const ISSUE_DIR = path.join('content', 'newsletter');
const dryRun = process.argv.includes('--dry-run');

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim();
const git = (...args) => run('git', args);

function requireEnv(name) {
  const v = process.env[name];
  if (!v) {
    console.error(`Missing env var ${name}`);
    process.exit(1);
  }
  return v;
}

async function lastIssueAt(sends) {
  let last = new Date(`${FLOOR}T00:00:00Z`);
  for await (const row of sends.listEntities({ queryOptions: { filter: `PartitionKey eq 'issue'` } })) {
    const at = new Date(row.sentAt);
    if (at > last) last = at;
  }
  return last;
}

async function postAsk({ pr, file, count, since, subscribers }) {
  const all = [];
  for await (const row of subscribers.listEntities({ queryOptions: { filter: `PartitionKey eq 'tourcockpit' and status eq 'active'` } })) all.push(row);
  const fresh = all.filter((row) => row.subscribedAt && new Date(row.subscribedAt) > since).length;
  const content = [
    `<@${CHIP_DISCORD}> Needs from you: approve TourCockpit news (${count} item${count === 1 ? '' : 's'}). Read it, edit it if you like, and merge to send: ${pr}`,
    `Read it as a page: https://github.com/${requireEnv('GITHUB_REPOSITORY')}/blob/${BRANCH}/${file}`,
    `Goes to ${all.length} active subscriber${all.length === 1 ? '' : 's'} on the tourcockpit list, ${fresh} new since the last issue.`,
  ].join('\n');
  if (dryRun) return console.log(`Would post to Discord:\n${content}`);
  const res = await fetch(requireEnv('DISCORD_WEBHOOK_SUBSCRIBERS'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content, allowed_mentions: { users: [CHIP_DISCORD] } }),
  });
  if (!res.ok) throw new Error(`Discord answered ${res.status}`);
}

function commitDraft(file, markdown, message) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, markdown);
  git('add', file);
  git('-c', `user.name=${BOT.name}`, '-c', `user.email=${BOT.email}`, 'commit', '-q', '-m', message);
  git('push', '-q', '--force', 'origin', `HEAD:refs/heads/${BRANCH}`);
}

async function ask(pr, file, count, since, subscribers) {
  await postAsk({ pr: pr.url, file, count, since, subscribers });
  if (dryRun) return;
  run('gh', ['label', 'create', ASKED, '--force', '--color', 'ededed', '--description', 'The approval ask was posted to #subscribers']);
  run('gh', ['pr', 'edit', String(pr.number), '--add-label', ASKED]);
}

function freshId(now) {
  const day = `tourcockpit-${now.toISOString().slice(0, 10)}`;
  let id = day;
  for (let n = 2; fs.existsSync(path.join(ISSUE_DIR, `${id}.md`)); n++) id = `${day}-${n}`;
  return id;
}

async function main() {
  for (const name of ['GH_TOKEN', 'GITHUB_REPOSITORY', ...(dryRun ? [] : ['DISCORD_WEBHOOK_SUBSCRIBERS'])]) requireEnv(name);
  const storage = requireEnv('NEWSLETTER_STORAGE_CONNECTION_STRING');
  const subscribers = TableClient.fromConnectionString(storage, 'subscribers');
  const sends = TableClient.fromConnectionString(storage, 'sends');

  const res = await fetch(`${TOURCOCKPIT}/api/whats-new/feed`);
  if (!res.ok) throw new Error(`the What's new feed answered ${res.status}`);
  const { entries: feed } = await res.json();

  const onMain = fs.existsSync(ISSUE_DIR) ? fs.readdirSync(ISSUE_DIR).filter((f) => f.endsWith('.md')).map((f) => fs.readFileSync(path.join(ISSUE_DIR, f), 'utf8')) : [];
  const now = new Date();
  const since = await lastIssueAt(sends);
  const candidates = issueCandidates({ feed, posts: readPublishedPosts(path.join('content', 'blog')), covered: coveredIds(onMain), floor: FLOOR, now });
  const owner = requireEnv('GITHUB_REPOSITORY').split('/')[0];
  const ours = (prs) => prs.filter((p) => p.headRepositoryOwner?.login === owner);
  const [open] = ours(JSON.parse(run('gh', ['pr', 'list', '--head', BRANCH, '--state', 'open', '--json', 'number,url,commits,files,labels,headRepositoryOwner'])));
  const draftFile = open?.files.map((f) => f.path).find((p) => p.startsWith(`${ISSUE_DIR}/`));
  if (open && !open.labels.some((l) => l.name === ASKED)) {
    git('fetch', '-q', 'origin', BRANCH);
    const items = coveredIds([git('show', `origin/${BRANCH}:${draftFile}`)]).size;
    await ask(open, draftFile, items, since, subscribers);
  }
  if (!issueDue({ count: candidates.length, lastIssueAt: since, now })) {
    console.log(`No issue due: ${candidates.length} new item(s) since ${since.toISOString().slice(0, 10)}.`);
    return;
  }
  const markdown = issueMarkdown(candidates);

  if (open) {
    const file = draftFile;
    const authors = open.commits.at(-1)?.authors?.map((a) => a.login) ?? [];
    if (!authors.some((login) => login.startsWith('ideaplaces-clips'))) {
      console.log(`Draft ${open.url} was edited by ${authors.join(', ') || 'someone'}; left alone.`);
      return;
    }
    git('fetch', '-q', 'origin', BRANCH);
    git('checkout', '-q', '-B', BRANCH, `origin/${BRANCH}`);
    if (fs.readFileSync(file, 'utf8') === markdown) {
      console.log(`Draft ${open.url} is up to date.`);
      return;
    }
    if (dryRun) return console.log(`Would refresh ${open.url} with ${candidates.length} item(s).`);
    commitDraft(file, markdown, `TourCockpit news: ${candidates.length} items`);
    console.log(`Refreshed ${open.url}: ${candidates.length} item(s).`);
    return;
  }

  const id = freshId(now);
  const file = path.join(ISSUE_DIR, `${id}.md`);
  if (dryRun) {
    console.log(`Would open a draft ${file} with ${candidates.length} item(s):\n\n${markdown}`);
    return postAsk({ pr: '(new pull request)', file, count: candidates.length, since, subscribers });
  }
  git('checkout', '-q', '-B', BRANCH);
  commitDraft(file, markdown, `TourCockpit news: ${candidates.length} items`);
  const url = run('gh', [
    'pr', 'create', '--base', 'main', '--head', BRANCH,
    '--title', `TourCockpit news: ${candidates.length} items`,
    '--body', [
      'The next TourCockpit news issue, drafted from the public What\'s new entries and the TourCockpit posts since the last issue.',
      '',
      'Merging this pull request is the approval: the hourly newsletter run then sends it to the tourcockpit list. Only a merge by Chip counts. Edit the file here first if you want; once you edit it, the daily drafter leaves it alone. Close it to skip; the next draft folds these items in.',
      '',
      'Never armed with auto-merge.',
      '',
      'Spec: https://docs.ideaplaces.com/active-projects/website/shared-blog#tourcockpit-news',
    ].join('\n'),
  ]);
  console.log(`Opened ${url}`);
  const [created] = ours(JSON.parse(run('gh', ['pr', 'list', '--head', BRANCH, '--state', 'open', '--json', 'number,url,headRepositoryOwner'])));
  await ask(created, file, candidates.length, since, subscribers);
}

await main();
