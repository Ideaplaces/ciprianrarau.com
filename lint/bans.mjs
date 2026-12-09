// Spec: https://docs.ideaplaces.com/way-of-working/checks-over-prose (each message starts with its ban id)
const CODE = ['**/*.ts', '**/*.tsx', '**/*.mjs', '**/*.cjs'];
const TESTS = ['tests/**', '**/*.test.ts', '**/*.test.tsx'];
const BETWEEN_WORDS = '[\\w,.)!?] ?[\u2013\u2014] ?[\\w(]';
const COMMON_PORT = 'Literal:matches([value=3000], [value=8000], [value=8080])';

export const BANS = [
  {
    id: 'no-then',
    files: CODE,
    ignores: [],
    selectors: ['CallExpression[callee.property.name=/^(then|finally)$/]'],
    message:
      'a .then or .finally chain hides the order things fail in, and the next agent copies it. Write async/await with try/catch/finally around the awaits (engineering standard, async-conventions.md). A deliberate fire and forget may keep one .catch that logs.',
  },
  {
    id: 'no-dash',
    files: ['app/**', 'components/**', 'lib/**'],
    ignores: TESTS,
    selectors: [`Literal[value=/${BETWEEN_WORDS}/]`, `TemplateElement[value.raw=/${BETWEEN_WORDS}/]`, `JSXText[value=/${BETWEEN_WORDS}/]`],
    message:
      'an em or en dash between words is the most recognisable tell of machine-written text, and this site speaks as Chip. Rewrite with a comma, a colon or a period, or split the sentence (engineering standard, Writing style). A lone dash shown as an empty value is fine.',
  },
  {
    id: 'no-raw-color',
    files: ['app/**/*.tsx', 'components/**/*.tsx'],
    ignores: [...TESTS, 'app/icon.svg', 'app/apple-icon.tsx', 'app/opengraph-image.tsx', 'app/**/opengraph-image.tsx'],
    selectors: [
      'JSXAttribute[name.name=/^(className|style)$/] Literal[value=/#[0-9a-fA-F]{3}/]',
      'JSXAttribute[name.name=/^(className|style)$/] TemplateElement[value.raw=/#[0-9a-fA-F]{3}/]',
    ],
    message:
      'a hand-picked hex in markup skips the Clay & Code palette, so a palette change misses it and the next component copies it. Use the Tailwind tokens from tailwind.config.ts (add one there if none fits). Generated images (icons, Open Graph) are exempt because they render outside the CSS.',
  },
  {
    id: 'no-common-port',
    files: CODE,
    ignores: TESTS,
    selectors: [
      `Property[key.name=/^port$|Port$|(^|_)PORT$/] > ${COMMON_PORT}`,
      `Property[key.value=/^port$|Port$|(^|_)PORT$/] > ${COMMON_PORT}`,
      `VariableDeclarator[id.name=/^port$|Port$|(^|_)PORT$/] ${COMMON_PORT}`,
      `LogicalExpression[left.property.name='PORT'] > ${COMMON_PORT}`,
    ],
    message:
      'ports 3000, 8000 and 8080 are what every other dev server on the machine picks first, so two services fight over them and one dies at boot. The site runs on 5310 locally and 4321 in the container (CLAUDE.md); a new service takes a free port in 5000 to 9999.',
  },
];

export const CONTENT_BANS = [
  {
    id: 'no-dash-in-post',
    message:
      'an em or en dash in a post is the most recognisable tell of machine-written text, and the post goes out under Chip\'s name to the site, Substack and the newsletter. Rewrite the sentence with a comma, a colon or a period, or split it.',
  },
  {
    id: 'no-long-excerpt',
    message:
      'an excerpt over 255 characters becomes a Substack subtitle Substack rejects, so the whole post cannot sync (two posts sat unsynced for weeks). Shorten the excerpt to 255 characters or fewer.',
  },
  {
    id: 'no-table-in-substack-post',
    message:
      'Substack\'s API does not take Markdown tables, so a table in a post with substack: true arrives broken. Write the rows as a list, or use an image of the table.',
  },
];

function banRule({ id, selectors, message }) {
  return {
    meta: { type: 'problem', schema: [] },
    create(context) {
      const reported = new WeakSet();
      const report = (node) => {
        if (reported.has(node)) return;
        reported.add(node);
        context.report({ node, message: `${id}: ${message}` });
      };
      return Object.fromEntries(selectors.map((selector) => [selector, report]));
    },
  };
}

const plugin = { rules: Object.fromEntries(BANS.map((ban) => [ban.id, banRule(ban)])) };

export const banConfigs = BANS.map((ban) => ({
  files: ban.files,
  ignores: ban.ignores,
  plugins: { ban: plugin },
  rules: { [`ban/${ban.id}`]: 'error' },
}));
