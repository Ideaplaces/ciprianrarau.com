export const SITE_URLS: Record<'ciprianrarau' | 'ideaplaces' | 'tourcockpit', string>;
export const ALL_LISTS: string[];

export interface SubscriberRow {
  list: string;
  email: string;
  status: string;
}

export interface Recipient {
  email: string;
  /** The post's lists this address is on. */
  lists: string[];
  /** Every list this address is active on (set by recipientsFrom). */
  allLists?: string[];
}

export const ISSUE_LISTS: string[];
export function listsForPost(sites: readonly string[] | undefined): string[];
export function recipientsFrom(rows: readonly SubscriberRow[], lists: readonly string[]): Recipient[];
export function postUrlFor(recipient: Recipient, slug: string): string;
export function subscribedOnLine(lists: readonly string[]): string;
export function pending(recipients: readonly Recipient[], sentEmails: ReadonlySet<string>): Recipient[];
