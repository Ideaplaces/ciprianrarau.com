import { describe, expect, it } from 'vitest';
import { masked } from '../../scripts/newsletter/ledger.mjs';

// The send runs on a public repository, so its log never carries a subscriber's address.
// Spec: docs.ideaplaces.com/active-projects/website/shared-blog
describe('masked', () => {
  it('replaces every address with a stable tag', () => {
    const line = masked('  sent to Ana@Example.com (tourcockpit), stuck: ben@example.com');
    expect(line).not.toMatch(/@/);
    expect(line).toMatch(/^  sent to subscriber-[0-9a-f]{8} \(tourcockpit\), stuck: subscriber-[0-9a-f]{8}$/);
    expect(masked('a@example.com')).toBe(masked('A@example.com'));
    expect(masked('sent to a@例子.公司')).toMatch(/^sent to subscriber-[0-9a-f]{8}$/);
  });
});
