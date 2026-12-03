export const MAX_ATTEMPTS: number;

export interface LedgerRow {
  email: string;
  status: string;
  attempts?: number;
}

export interface AnnounceRecipient {
  email: string;
  lists: string[];
  allLists?: string[];
  attempts?: number;
}

export interface AnnounceDeps<R extends AnnounceRecipient = AnnounceRecipient> {
  send: (recipient: R) => Promise<unknown>;
  record: (recipient: R, status: 'queued' | 'sending' | 'sent' | 'failed', attempts: number) => Promise<unknown>;
  log?: (line: string) => void;
}

export interface AnnounceOutcome {
  sent: number;
  failed: number;
  givenUp: number;
  complete: boolean;
  broken: boolean;
}

export function frozen(rows: readonly LedgerRow[]): boolean;
export function toSend(rows: readonly LedgerRow[], maxAttempts?: number): Map<string, number>;
export function stuckEmails(rows: readonly LedgerRow[]): string[];
export function announceTo<R extends AnnounceRecipient>(recipients: readonly R[], deps: AnnounceDeps<R>, maxAttempts?: number): Promise<AnnounceOutcome>;
