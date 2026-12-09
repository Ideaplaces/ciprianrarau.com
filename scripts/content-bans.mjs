// Spec: https://docs.ideaplaces.com/way-of-working/checks-over-prose (the content/blog bans, counted into lint/baseline.json)
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import matter from 'gray-matter';

const DASH = /[\w,.)!?*_] ?[\u2013\u2014] ?[\w(*_]/;
const TABLE_RULE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
const HAS_PIPE = /\|/;
const FENCE = /^\s*(```|~~~)/;

function proseLines(body) {
  const lines = [];
  let inFence = false;
  body.split('\n').forEach((text, i) => {
    if (FENCE.test(text)) {
      inFence = !inFence;
      return;
    }
    if (!inFence) lines.push({ text, line: i + 1 });
  });
  return lines;
}

export function postFindings(source) {
  const { data, content } = matter(source);
  const found = [];
  const lines = proseLines(content);
  for (const { text, line } of lines) {
    if (DASH.test(text)) found.push({ ban: 'no-dash-in-post', line });
  }
  for (const field of ['title', 'excerpt']) {
    if (typeof data[field] === 'string' && DASH.test(data[field])) found.push({ ban: 'no-dash-in-post', line: 0 });
  }
  if (typeof data.excerpt === 'string' && data.excerpt.length > 255) found.push({ ban: 'no-long-excerpt', line: 0 });
  if (data.substack === true) {
    for (const { text, line } of lines) if (TABLE_RULE.test(text) && HAS_PIPE.test(text)) found.push({ ban: 'no-table-in-substack-post', line });
  }
  return found;
}

export function contentCounts(root) {
  const dir = join(root, 'content/blog');
  const counts = {};
  for (const name of readdirSync(dir).filter((f) => /\.mdx?$/.test(f)).sort()) {
    const file = `content/blog/${name}`;
    for (const { ban } of postFindings(readFileSync(join(dir, name), 'utf8'))) {
      counts[file] ??= {};
      counts[file][ban] = (counts[file][ban] ?? 0) + 1;
    }
  }
  return counts;
}
