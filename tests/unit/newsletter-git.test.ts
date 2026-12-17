import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { lastChange } from '../../scripts/newsletter/git.mjs';

// Approval matches the file's last change against the pull request's merge commit.
// Spec: docs.ideaplaces.com/active-projects/website/shared-blog#tourcockpit-news
describe('lastChange', () => {
  it('is the merge commit when the issue came in through a merge commit', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'issue-git-'));
    const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: dir, encoding: 'utf8' }).trim();
    git('init', '-q', '-b', 'main');
    fs.writeFileSync(path.join(dir, 'readme.md'), 'x');
    git('add', '.');
    git('commit', '-q', '-m', 'base');
    git('checkout', '-q', '-b', 'newsletter/tourcockpit-next');
    fs.mkdirSync(path.join(dir, 'content/newsletter'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'content/newsletter/tourcockpit-2026-12-20.md'), 'issue');
    git('add', '.');
    git('commit', '-q', '-m', 'draft');
    git('checkout', '-q', 'main');
    git('merge', '-q', '--no-ff', '-m', 'merge', 'newsletter/tourcockpit-next');
    expect(lastChange('content/newsletter/tourcockpit-2026-12-20.md', dir)).toBe(git('rev-parse', 'HEAD'));
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
