export type PostFinding = { ban: string; line: number };
export function postFindings(source: string): PostFinding[];
export function contentCounts(root: string): Record<string, Record<string, number>>;
