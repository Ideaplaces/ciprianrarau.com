/**
 * The commit that last changed a file on the current branch, following first
 * parents only: for a merge commit that is the merge itself, never the commit
 * it brought in, so it matches the pull request's `merge_commit_sha` whatever
 * merge button was used.
 *
 * Spec: docs.ideaplaces.com/active-projects/website/shared-blog#tourcockpit-news
 */

import { execFileSync } from 'node:child_process';

export function lastChange(file, cwd = process.cwd()) {
  return execFileSync('git', ['log', '--first-parent', '--format=%H', '-1', '--', file], { cwd, encoding: 'utf8' }).trim();
}
