import * as React from 'react';
import { render } from '@react-email/render';
import { IssueEmail } from './IssueEmail';
import { tracked } from './issue.mjs';

// Spec: docs.ideaplaces.com/active-projects/website/shared-blog#tourcockpit-news

export type Issue = { id: string; subject: string; markdown: string };

/** The markdown as plain text: images dropped, each link written out after its words. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/^!\[[^\]]*\]\([^)]+\)\s*$/gm, '')
    .replace(/^## \[((?:\\.|[^\]\\])+)\]\(([^)]+)\)$/gm, '$1\n$2')
    .replace(/\[((?:\\.|[^\]\\])+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/\\([[\]])/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function renderIssueEmail(
  issue: Issue,
  unsubscribeUrl: string,
  subscribedOn: string,
): Promise<{ html: string; text: string }> {
  const preview = issue.markdown.split('\n').find((line) => line.trim() && !line.startsWith('#') && !line.startsWith('!')) ?? issue.subject;
  const html = await render(
    <IssueEmail subject={issue.subject} preview={preview} markdown={issue.markdown} unsubscribeUrl={unsubscribeUrl} subscribedOn={subscribedOn} />,
  );
  const text = [
    plainText(issue.markdown),
    '',
    `You're getting this because you subscribed on ${subscribedOn}.`,
    `Unsubscribe: ${unsubscribeUrl}`,
  ].join('\n');
  return { html: tracked(html, issue.id), text };
}
