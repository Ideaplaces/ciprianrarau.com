import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, it, expect } from 'vitest';
// @ts-expect-error plain ESM script, no types
import { diagramProblems } from '../../scripts/check-diagrams.mjs';

const require = createRequire(import.meta.url);
const { generateContentHash } = require('../../scripts/process-mermaid-diagrams.cjs');

const BLOG_DIR = path.join(process.cwd(), 'content', 'blog');
const exists = (p: string) => fs.existsSync(path.join(process.cwd(), p));

describe('every published post', () => {
  const posts = fs.readdirSync(BLOG_DIR).filter((f) => /\.mdx?$/.test(f));

  it('has every diagram rendered from its current source, and every image on disk', () => {
    const problems = posts.flatMap((f) =>
      diagramProblems(f.replace(/\.mdx?$/, ''), fs.readFileSync(path.join(BLOG_DIR, f), 'utf8'), exists),
    );
    expect(problems).toEqual([]);
  });

  it('only points at diagram files that are real PNGs', () => {
    for (const f of posts) {
      const md = fs.readFileSync(path.join(BLOG_DIR, f), 'utf8');
      for (const m of md.matchAll(/\((\/images\/diagrams\/[^)?\s]+\.png)/g)) {
        const bytes = fs.readFileSync(path.join(process.cwd(), 'public', m[1]));
        expect(bytes.subarray(1, 4).toString(), m[1]).toBe('PNG');
        expect(bytes.subarray(12, 16).toString(), m[1]).toBe('IHDR');
        expect(bytes.readUInt32BE(16), `${m[1]} width`).toBeGreaterThan(0);
        expect(bytes.readUInt32BE(20), `${m[1]} height`).toBeGreaterThan(0);
        expect(bytes.length, m[1]).toBeGreaterThan(1000);
      }
    }
  });
});

describe('diagramProblems', () => {
  const code = 'flowchart TB\n    A --> B';
  const png = `/images/diagrams/p-diagram-${generateContentHash(code)}.png`;
  const good = '```mermaid\n' + code + '\n```\n\n![Diagram 1](' + png + '?v=abc)\n';
  const all = () => true;

  it('accepts a diagram followed by its rendered image', () => {
    expect(diagramProblems('p', good, all)).toEqual([]);
  });

  it('flags a diagram with no image after it', () => {
    expect(diagramProblems('p', '```mermaid\n' + code + '\n```\n\nText.\n', all)[0]).toMatch(/no rendered image/);
  });

  it('flags a diagram edited after it was rendered', () => {
    const edited = good.replace('A --> B', 'A --> C');
    expect(diagramProblems('p', edited, all)[0]).toMatch(/renders to/);
  });

  it('flags a rendered image whose file is missing, as after a failed render', () => {
    expect(diagramProblems('p', good, () => false)[0]).toMatch(/does not exist/);
  });

  it('flags a mermaid fence that is never closed', () => {
    expect(diagramProblems('p', 'Intro\n\n```mermaid\n' + code + '\n', all)[0]).toMatch(/not written the way it can be drawn/);
  });

  const code2 = 'flowchart TB\n    C --> D';
  const png2 = `/images/diagrams/p-diagram-${generateContentHash(code2)}.png`;
  const second = (label: number, img: string, gap = '\n\n') =>
    good + '\nMore text.\n\n```mermaid\n' + code2 + '\n```' + gap + '![Diagram ' + label + '](' + img + '?v=abc)\n';

  it('accepts two diagrams, each followed by its own image, with or without a cache-buster', () => {
    expect(diagramProblems('p', second(2, png2), all)).toEqual([]);
    expect(diagramProblems('p', good.replace('?v=abc', ''), all)).toEqual([]);
  });

  it('flags a second diagram labelled with the wrong number', () => {
    expect(diagramProblems('p', second(1, png2), all)[0]).toMatch(/diagram 2 is followed by !\[Diagram 1\]/);
  });

  it('flags a second diagram that was edited after it was rendered', () => {
    expect(diagramProblems('p', second(2, png), all)[0]).toMatch(/diagram 2 shows/);
  });

  it('flags an image that is not separated from its diagram by a blank line', () => {
    expect(diagramProblems('p', second(2, png2, '\n'), all)[0]).toMatch(/diagram 2 has no rendered image/);
  });

  it('flags an image that comes after other text instead of right after the diagram', () => {
    expect(diagramProblems('p', second(2, png2, '\n\nA sentence.\n\n'), all)[0]).toMatch(/diagram 2 has no rendered image/);
  });

  it('flags a second mermaid fence left open after a closed one', () => {
    expect(diagramProblems('p', good + '\n```mermaid\n' + code2 + '\n', all)).toContainEqual(expect.stringMatching(/diagram 2 is not written the way it can be drawn/));
  });

  it('flags every mermaid form the site drops but the renderer never draws', () => {
    for (const md of [
      '~~~mermaid\n' + code + '\n~~~\n',
      '  ```mermaid\n' + code + '\n  ```\n',
      '```mermaid title="x"\n' + code + '\n```\n',
      '````mermaid\n' + code + '\n```\n\n![Diagram 1](' + png + ')\n\n## Rest of the post\n',
    ]) {
      expect(diagramProblems('p', md, all)[0], md).toMatch(/not written the way it can be drawn/);
    }
  });

  it('ignores image paths shown inside an ordinary code example', () => {
    expect(diagramProblems('p', '```md\n![x](/images/blog/p/example.jpg)\n```\n', () => false)).toEqual([]);
  });

  it('flags missing images in every form the page can use them', () => {
    const none = () => false;
    expect(diagramProblems('p', '<img src="/images/blog/p/a.jpg" />\n', none)[0]).toMatch(/a\.jpg does not exist/);
    expect(diagramProblems('p', '<IMG SRC = "/images/blog/p/e.jpg">\n', none)[0]).toMatch(/e\.jpg does not exist/);
    expect(diagramProblems('p', '![a][r]\n\n[r]: /images/blog/p/b.jpg\n', none)[0]).toMatch(/b\.jpg does not exist/);
    expect(diagramProblems('p', '![a](</images/blog/p/c d.jpg>)\n', none)[0]).toMatch(/c d\.jpg does not exist/);
  });

  it('flags a missing frontmatter image, quoted or not', () => {
    const gone = (p: string) => !p.includes('cover.png');
    expect(diagramProblems('p', '---\nimage: /images/x/cover.png\n---\n', gone)[0]).toMatch(/cover\.png does not exist/);
    expect(diagramProblems('p', '---\nimage: "/images/x/cover.png"\n---\n', gone)[0]).toMatch(/cover\.png does not exist/);
  });

  it('flags every missing image in a post, not only the first', () => {
    const md = '![a](/images/blog/p/a.jpg)\n\n![b](/images/blog/p/b.jpg)\n';
    expect(diagramProblems('p', md, (p: string) => !p.endsWith('b.jpg'))).toEqual([expect.stringMatching(/b\.jpg does not exist/)]);
  });

  it('flags a post image that is not on disk', () => {
    expect(diagramProblems('p', '![x](/images/blog/p/gone.jpg)\n', () => false)[0]).toMatch(/gone\.jpg does not exist/);
  });
});
