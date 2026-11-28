// What makes a post's diagrams and images safe to publish. The post is read
// with the same Markdown parser the site uses (lib/blog.ts), so it sees every
// diagram and image the site sees.
//
// - The site drops every ```mermaid code block and shows the PNG that follows
//   it; process-mermaid only renders blocks written exactly as ```mermaid at
//   the start of a line. A mermaid block written any other way (~~~, indented,
//   a title after the language, never closed) would vanish from the page.
// - Every rendered block must be followed, after a blank line, by its own
//   `![Diagram N](/images/diagrams/<slug>-diagram-<hash>.png?v=...)`, whose hash
//   is the hash of the block's current source. A failed render leaves no file.
// - Every /images/... path the post uses (Markdown images, reference
//   definitions, <img src>, the frontmatter image) must exist under public/.
// Run by tests/unit/blog-diagrams.test.ts on every deploy.

import path from 'node:path'
import { createRequire } from 'node:module'
import matter from 'gray-matter'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'

const require = createRequire(import.meta.url)
const { generateContentHash } = require('./process-mermaid-diagrams.cjs')

const EXACT_FENCE = /^```mermaid\n[\s\S]*\n```$/
const IMAGE_AFTER = /^\n\n!\[Diagram (\d+)\]\((\/images\/diagrams\/[^)?\s]+)(\?v=[a-f0-9]+)?\)/
const HTML_SRC = /src\s*=\s*["'](\/images\/[^"'?\s]+)/gi

function walk(node, visit) {
  visit(node)
  for (const child of node.children || []) walk(child, visit)
}

export function diagramProblems(slug, markdown, fileExists) {
  const problems = []
  const { data, content } = matter(markdown)
  const tree = unified().use(remarkParse).use(remarkGfm).parse(content)

  const mermaid = []
  const imagePaths = []
  walk(tree, (node) => {
    if (node.type === 'code' && node.lang === 'mermaid') mermaid.push(node)
    if ((node.type === 'image' || node.type === 'definition') && node.url) imagePaths.push(node.url)
    if (node.type === 'html') for (const m of node.value.matchAll(HTML_SRC)) imagePaths.push(m[1])
  })
  if (typeof data.image === 'string') imagePaths.push(data.image)

  // Each block exactly as the site parses it: process-mermaid only draws a
  // block whose raw text is ```mermaid, a newline, the source, a newline, ```.
  // Anything else (~~~, four backticks, indented, a title, never closed) the
  // site would drop without a picture.
  mermaid.forEach((node, i) => {
    const n = i + 1
    const raw = content.slice(node.position.start.offset, node.position.end.offset)
    if (!EXACT_FENCE.test(raw)) {
      problems.push(
        `${slug}: diagram ${n} is not written the way it can be drawn. ` +
          'Write it as ```mermaid at the start of a line, nothing after it, closed with ``` on its own line',
      )
      return
    }
    const after = content.slice(node.position.end.offset)
    const image = after.match(IMAGE_AFTER)
    if (!image) {
      problems.push(`${slug}: diagram ${n} has no rendered image right after it (blank line, then ![Diagram ${n}](...)). Run npm run process-mermaid`)
      return
    }
    if (Number(image[1]) !== n) {
      problems.push(`${slug}: diagram ${n} is followed by ![Diagram ${image[1]}]`)
    }
    const expected = `/images/diagrams/${slug}-diagram-${generateContentHash(node.value.trim())}.png`
    if (image[2] !== expected) {
      problems.push(`${slug}: diagram ${n} shows ${image[2]}, but its source renders to ${expected}. Run npm run process-mermaid`)
    }
  })

  for (const url of imagePaths) {
    const local = url.split('?')[0]
    if (local.startsWith('/images/') && !fileExists(path.join('public', local))) {
      problems.push(`${slug}: ${local} does not exist in public/`)
    }
  }
  return problems
}
