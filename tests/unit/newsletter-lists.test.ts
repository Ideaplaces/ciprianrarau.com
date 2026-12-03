import { describe, expect, it } from 'vitest';
import { SITES } from '@/lib/blog-sites';
import { LISTS } from '@/lib/newsletter/store';

// The sites a post can be on and the lists a reader can be on are the same
// three names, in two files. A fourth site added to one and forgotten in
// the other would be a site with no list, or a list no post goes to.
// Spec: docs.ideaplaces.com/active-projects/website/shared-blog
describe('the sites and the lists', () => {
  it('agree: ciprianrarau plus every site is a list', () => {
    expect([...LISTS]).toEqual(['ciprianrarau', ...SITES]);
  });
});
