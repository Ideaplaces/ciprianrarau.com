import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const FROZEN_TREE = '2ee3ffc188d897c26ed78c43fb0e89616f61666e';

describe('_legacy-astro is frozen', () => {
  it('holds exactly the tree it was frozen with', () => {
    const tree = execFileSync('git', ['rev-parse', 'HEAD:_legacy-astro'], { encoding: 'utf8' }).trim();
    expect(
      tree,
      '_legacy-astro/ is the frozen Astro site, kept only as a reference for the migration (CLAUDE.md). Do not edit it: build the page in app/ instead. When the folder is finally deleted, delete this test with it.',
    ).toBe(FROZEN_TREE);
  });
});
