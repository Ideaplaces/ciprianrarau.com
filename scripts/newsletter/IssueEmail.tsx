import * as React from 'react';
import { Body, Container, Head, Html, Link, Markdown, Preview, Section, Text } from '@react-email/components';
import { markdownStyles, palette } from './NewPostEmail';

// The TourCockpit news issue: the approved markdown, in the same card and
// footer as a post email.
// Spec: docs.ideaplaces.com/active-projects/website/shared-blog#tourcockpit-news

export type IssueEmailProps = {
  subject: string;
  preview: string;
  markdown: string;
  unsubscribeUrl: string;
  subscribedOn: string;
};

export function IssueEmail(props: IssueEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>{props.preview}</Preview>
      <Body style={{ margin: 0, padding: '24px 0', background: palette.background, fontFamily: 'Helvetica,Arial,sans-serif' }}>
        <Container style={{ maxWidth: '600px', width: '100%' }}>
          <Text style={{ padding: '0 20px', margin: '0 0 16px', fontSize: '12px', letterSpacing: '2px', textTransform: 'uppercase', color: palette.muted }}>
            TourCockpit news
          </Text>
          <Section style={{ background: palette.card, border: `1px solid ${palette.border}`, borderRadius: '12px', padding: '36px 32px' }}>
            <Markdown markdownCustomStyles={markdownStyles} markdownContainerStyles={{ maxWidth: '100%', overflow: 'hidden' }}>
              {props.markdown}
            </Markdown>
          </Section>
          <Text style={{ padding: '20px 24px', margin: 0, fontSize: '12px', lineHeight: '1.6', color: palette.muted }}>
            You&apos;re getting this because you subscribed on {props.subscribedOn}.
            <br />
            Ciprian Rarau &middot; Montreal, Canada &middot;{' '}
            <Link href={props.unsubscribeUrl} style={{ color: palette.secondary }}>Unsubscribe</Link>
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
