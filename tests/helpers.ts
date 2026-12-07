import type { FetchLike } from '@/lib/experiences-loader';
import type { CommunityExperience } from '@/lib/parse-screenshot';

export function offer(
  overrides: Partial<CommunityExperience> = {}
): CommunityExperience {
  return {
    id: 'offers/2099/a.json',
    name: 'BAO',
    description: 'Pillowy bao buns',
    category: 'Dining',
    earnMultiplier: '5x',
    earnPointsPerPound: 25,
    redeemValues: [{ points: 5000, value: 20 }],
    link: '',
    expiresAt: '2099-12-31',
    submittedAt: '2026-10-01T09:30:00.000Z',
    source: 'community',
    ...overrides,
  };
}

type Pending = {
  url: string;
  signal: AbortSignal;
  /** Responds with `ok` and a JSON body, even if the request was aborted. */
  respond(body: unknown, init?: { ok?: boolean }): Promise<void>;
  /** Responds with a body whose `json()` rejects. */
  respondWithInvalidJson(): Promise<void>;
  /** Rejects like a network failure. */
  fail(): Promise<void>;
};

/**
 * A fetch whose requests stay pending until the test settles them, in any
 * order. Like some real fetch implementations it ignores abort signals, so
 * tests prove that the loader's own guards discard superseded responses.
 */
export function controlledFetch() {
  const requests: Pending[] = [];
  const fetch: FetchLike = (url, { signal }) =>
    new Promise((resolve, reject) => {
      // Let the loader's continuation run before the test continues.
      const flush = () => new Promise<void>((done) => setTimeout(done, 0));
      requests.push({
        url,
        signal,
        respond(body, { ok = true } = {}) {
          resolve({ ok, json: () => Promise.resolve(body) });
          return flush();
        },
        respondWithInvalidJson() {
          resolve({
            ok: true,
            json: () => Promise.reject(new SyntaxError('Unexpected token')),
          });
          return flush();
        },
        fail() {
          reject(new TypeError('Failed to fetch'));
          return flush();
        },
      });
    });
  return { fetch, requests };
}
