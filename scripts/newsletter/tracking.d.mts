type Deps = { base: string; secret: string; fetchImpl?: typeof fetch };
export function registerTracked(
  payload: { key: string; from: string; to: string; subject: string; plainText: string; html: string },
  deps: Deps,
): Promise<{ send: true; html: string } | { send: false }>;
export function recordOutcome(
  outcome: { key: string; outcome: 'sent'; providerMessageId: string } | { key: string; outcome: 'failed'; error: string },
  deps: Deps,
): Promise<void>;
export function checkTracking(deps: Deps): Promise<void>;
