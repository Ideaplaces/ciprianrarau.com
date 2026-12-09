import { beforeAll, describe, expect, it, vi } from 'vitest';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { banIds, compareToBaseline, raises } from '../../scripts/lint-baseline.mjs';
import { postFindings } from '../../scripts/content-bans.mjs';
import { findings } from '../../scripts/ci/comment-gate.mjs';

const eslint = new ESLint();

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
beforeAll(async () => {
  await eslint.lintText('export {};\n', { filePath: join(process.cwd(), 'lib/probe.ts') });
});

async function bans(code: string, file: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: join(process.cwd(), file) });
  return result.messages.map((m) => /^([a-z][a-z-]*[a-z]): /.exec(m.message)?.[1]).filter((b): b is string => Boolean(b));
}

const post = (frontmatter: string, body: string) => `---\ntitle: "T"\n${frontmatter}\n---\n\n${body}\n`;

describe('the code bans fire where they apply, each message led by its id', () => {
  it('a .then or .finally chain', async () => {
    expect(await bans('export const f = (p: Promise<number>) => p.then((n) => n + 1);\n', 'lib/probe.ts')).toEqual(['no-then']);
    expect(await bans('export const f = (p: Promise<void>) => p.finally(() => undefined);\n', 'scripts/probe.mjs')).toEqual(['no-then']);
  });

  it('a dash between words in the site copy, but not a lone dash', async () => {
    expect(await bans('export const P = () => <p>I build \u2014 we ship</p>;\n', 'components/Probe.tsx')).toEqual(['no-dash']);
    expect(await bans('export const s = "\u2014";\n', 'lib/probe.ts')).toEqual([]);
  });

  it('a hex colour in markup, but not in a generated image', async () => {
    expect(await bans('export const P = () => <div className="bg-[#F5F4F1]" />;\n', 'components/Probe.tsx')).toEqual(['no-raw-color']);
    expect(await bans('export const P = () => <div style={{ background: "#21517C" }} />;\n', 'app/opengraph-image.tsx')).toEqual([]);
  });

  it('a common port', async () => {
    expect(await bans('export const port = Number(process.env.PORT) || 3000;\n', 'lib/probe.ts')).toEqual(['no-common-port']);
    expect(await bans('export const port = 5310;\n', 'lib/probe.ts')).toEqual([]);
    expect(await bans('export const cfg = { "port": 8080 };\n', 'lib/probe.ts')).toEqual(['no-common-port']);
    expect(await bans('export const SERVER_PORT = 8080;\nexport const o = { API_PORT: 8000 };\nexport const devPort = parseInt(process.env.X ?? "3000") || 3000;\n', 'lib/probe.ts')).toEqual(['no-common-port', 'no-common-port', 'no-common-port', 'no-common-port']);
    expect(await bans('export const reportDelayMs = 3000;\nexport const importTimeout = 8000;\nexport const o = { transportTimeoutMs: 8000 };\nexport const supportPoll = async () => { await new Promise((r) => setTimeout(r, 3000)) };\n', 'lib/probe.ts')).toEqual([]);
  });
});

describe('the post bans', () => {
  it('a dash in the body or the excerpt, but not inside a code block', () => {
    expect(postFindings(post('excerpt: "Short"', 'I ship \u2014 then I measure.')).map((f) => f.ban)).toEqual(['no-dash-in-post']);
    expect(postFindings(post('excerpt: "One \u2014 two"', 'Clean.')).map((f) => f.ban)).toEqual(['no-dash-in-post']);
    expect(postFindings(post('excerpt: "Short"', '```\na \u2014 b\n```'))).toEqual([]);
  });

  it('an excerpt over 255 characters', () => {
    expect(postFindings(post(`excerpt: "${'a'.repeat(256)}"`, 'Body.')).map((f) => f.ban)).toEqual(['no-long-excerpt']);
    expect(postFindings(post(`excerpt: "${'a'.repeat(255)}"`, 'Body.'))).toEqual([]);
  });

  it('a table in a post that syncs to Substack, and only there', () => {
    const table = '| a | b |\n|---|---|\n| 1 | 2 |';
    expect(postFindings(post('substack: true', table)).map((f) => f.ban)).toEqual(['no-table-in-substack-post']);
    expect(postFindings(post('substack: false', table))).toEqual([]);
    expect(postFindings(post('substack: true', 'One part.\n\n---\n\nAnother part.'))).toEqual([]);
  });
});

describe('the baseline only shrinks', () => {
  it('one more than the baseline fails, and a new file is held to zero', () => {
    expect(compareToBaseline({ 'a.ts': { 'no-then': 3 } }, { 'a.ts': { 'no-then': 2 } }).over).toHaveLength(1);
    expect(compareToBaseline({ 'content/blog/new.md': { 'no-dash-in-post': 1 } }, {}).over).toHaveLength(1);
  });

  it('one fewer asks for the baseline to be recorded', () => {
    expect(compareToBaseline({ 'a.ts': { 'no-then': 1 } }, { 'a.ts': { 'no-then': 2 } }).under).toHaveLength(1);
  });

  it('recording a raise is refused for a ban that existed before', () => {
    expect(raises({ 'a.ts': { 'no-then': 3 } }, { 'a.ts': { 'no-then': 2 } })).toHaveLength(1);
  });

  it('reads every ban id, code and content, out of lint/bans.mjs', () => {
    expect(banIds("{ id: 'no-then' }, { id: 'no-long-excerpt' }")).toEqual(['no-then', 'no-long-excerpt']);
  });
});

describe('the comment gate', () => {
  const diffOf = (file: string, lines: string[]) => `--- a/${file}\n+++ b/${file}\n@@ -0,0 +1,${lines.length} @@\n${lines.map((l) => `+${l}`).join('\n')}\n`;

  it('fails a new comment without a link in site code, and keeps one with a link', () => {
    expect(findings(diffOf('components/Probe.tsx', ['// a delay so the popup feels calm', 'const a = 1;']))).toEqual([{ file: 'components/Probe.tsx', line: 1, kind: 'comment' }]);
    expect(findings(diffOf('components/Probe.tsx', ['// https://github.com/vercel/next.js/issues/1', 'const a = 1;']))).toEqual([]);
  });

  it('fails a lint disable without a reason in a script', () => {
    expect(findings(diffOf('scripts/probe.mjs', ['/* eslint-disable */', 'x();']))).toEqual([{ file: 'scripts/probe.mjs', line: 1, kind: 'disable' }]);
  });
});
