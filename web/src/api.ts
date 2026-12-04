import type { Outlook } from './types';

const POLL_MS = 2000;
const GIVE_UP_MS = 4 * 60 * 1000;

type Status =
  | { status: 'pending' }
  | { status: 'done'; result: Outlook }
  | { status: 'error'; error: string }
  | { status: 'input_required'; question: unknown };

export async function fetchOutlook(query: string, signal: AbortSignal): Promise<Outlook> {
  const started = await fetch('/canyon/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
    signal,
  });
  if (!started.ok) {
    throw new Error(`The workflow refused the request (HTTP ${started.status}). Is it deployed?`);
  }
  const { request_id: requestId } = (await started.json()) as { request_id: string };

  const deadline = Date.now() + GIVE_UP_MS;
  while (Date.now() < deadline) {
    await wait(POLL_MS, signal);
    const response = await fetch(`/canyon/status/${requestId}`, { signal });
    const status = (await response.json()) as Status;
    if (status.status === 'done') return status.result;
    if (status.status === 'error') throw new Error(readableError(status.error));
  }
  throw new Error('The workflow took more than 4 minutes. Check it with canyonos logs.');
}

function readableError(error: string): string {
  const valueError = error.match(/ValueError: (.*)$/s);
  return valueError ? valueError[1].trim() : error;
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });
}
