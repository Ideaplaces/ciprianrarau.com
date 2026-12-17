export function masked(line: string): string;
export function activeRecipients(subscribers: unknown, lists: string[]): Promise<{ email: string; lists: string[]; allLists: string[] }[]>;
export function ledgerRows(sends: unknown, partition: string): Promise<{ email: string; status: string; attempts: number }[]>;
export function recordRow(sends: unknown, partition: string, recipient: { email: string; lists: string[] }, status: string, attempts: number): Promise<void>;
export function sentKeys(sends: unknown, partition: string): Promise<Set<string>>;
