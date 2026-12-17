/**
 * The blog's published posts, newest first: a draft or a post dated in the
 * future is not published. Read by the post sender and the issue drafter.
 *
 * Spec: docs.ideaplaces.com/active-projects/website/shared-blog
 */

import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

export function readPublishedPosts(dir) {
  const now = Date.now();
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md') || f.endsWith('.mdx'))
    .map((f) => {
      const slug = f.replace(/\.mdx?$/, '');
      const { data, content } = matter(fs.readFileSync(path.join(dir, f), 'utf8'));
      return { slug, frontmatter: data, content };
    })
    .filter((p) => !p.frontmatter.draft)
    .filter((p) => new Date(p.frontmatter.publishDate).getTime() <= now)
    .sort(
      (a, b) =>
        new Date(b.frontmatter.publishDate).getTime() -
        new Date(a.frontmatter.publishDate).getTime(),
    );
}
