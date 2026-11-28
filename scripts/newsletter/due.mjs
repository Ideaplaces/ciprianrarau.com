/**
 * Which posts the newsletter announces now. A post is held for HOLD_HOURS
 * after its publishDate, so it can still be edited on the site before
 * subscribers get it, and then goes out once, in its latest version.
 */

export const HOLD_HOURS = 24;
export const AUTO_WINDOW_DAYS = 14;

const HOUR = 60 * 60 * 1000;

export function dueForAnnouncement(posts, sentSlugs, now = Date.now()) {
  const releasedBefore = now - HOLD_HOURS * HOUR;
  const windowStart = now - AUTO_WINDOW_DAYS * 24 * HOUR;
  return posts.filter((p) => {
    const published = new Date(p.frontmatter.publishDate).getTime();
    return !sentSlugs.has(p.slug) && published <= releasedBefore && published >= windowStart;
  });
}
