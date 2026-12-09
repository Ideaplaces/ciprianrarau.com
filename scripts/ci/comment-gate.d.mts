export type Finding = { file: string; line: number; kind: 'comment' | 'disable' | 'tsDirective' | 'inlineConfig' };
export const MESSAGES: Record<Finding['kind'], string>;
export function findings(diff: string): Finding[];
