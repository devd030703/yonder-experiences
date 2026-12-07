import { parseExperiencesPayload } from './experiences-payload';
import type { CommunityExperience } from './parse-screenshot';

export type FetchLike = (
  input: string,
  init: { cache: RequestCache; signal: AbortSignal }
) => Promise<Pick<Response, 'ok' | 'json'>>;

/**
 * - `loading`: first request in flight, nothing loaded yet.
 * - `refreshing`: a request is in flight while earlier offers are shown.
 * - `ready`: the latest settled request succeeded.
 * - `stale`: the latest request failed; `experiences` holds the last good set.
 * - `error`: no request has ever succeeded and the latest one failed.
 */
export type ExperiencesStatus =
  | 'loading'
  | 'refreshing'
  | 'ready'
  | 'stale'
  | 'error';

export type ExperiencesState = {
  status: ExperiencesStatus;
  /** Last successfully validated offers; kept when later requests fail. */
  experiences: CommunityExperience[];
  /** True once any request has succeeded. */
  hasLoaded: boolean;
  /** True while showing offers from before a failed refresh, until a success. */
  stale: boolean;
  /** Message from the latest failed request; cleared when a new one starts. */
  error: string;
  /** `Date.now()` of the last success, or null. */
  updatedAt: number | null;
};

export const LOAD_ERROR = 'Could not load community experiences.';
export const INVALID_DATA_ERROR =
  'Community experiences came back in an unexpected format.';

// Unparseable JSON is reported as invalid data rather than a network failure.
const INVALID_BODY = Symbol('invalid body');

export const initialExperiencesState: ExperiencesState = {
  status: 'loading',
  experiences: [],
  hasLoaded: false,
  stale: false,
  error: '',
  updatedAt: null,
};

export function createExperiencesLoader({
  fetch,
  url = '/api/experiences',
  now = Date.now,
}: {
  fetch: FetchLike;
  url?: string;
  now?: () => number;
}) {
  let state = initialExperiencesState;
  let generation = 0;
  let controller: AbortController | null = null;
  const listeners = new Set<() => void>();

  function set(next: Partial<ExperiencesState>) {
    state = { ...state, ...next };
    for (const listener of listeners) {
      listener();
    }
  }

  /** Aborts the in-flight request and ignores anything it still delivers. */
  function cancel() {
    generation += 1;
    controller?.abort();
    controller = null;
  }

  /** Starts a request, superseding any request already in flight. */
  async function load() {
    cancel();
    const request = generation;
    const current = new AbortController();
    controller = current;
    set({ status: state.hasLoaded ? 'refreshing' : 'loading', error: '' });

    const result = await fetchExperiences(current.signal);

    // Superseded, cancelled or unmounted: a newer request owns the state.
    if (request !== generation) {
      return;
    }
    controller = null;
    if (result.ok) {
      set({
        status: 'ready',
        experiences: result.experiences,
        hasLoaded: true,
        stale: false,
        error: '',
        updatedAt: now(),
      });
    } else {
      set({
        status: state.hasLoaded ? 'stale' : 'error',
        stale: state.hasLoaded,
        error: result.error,
      });
    }
  }

  async function fetchExperiences(
    signal: AbortSignal
  ): Promise<
    | { ok: true; experiences: CommunityExperience[] }
    | { ok: false; error: string }
  > {
    let body: unknown;
    try {
      const response = await fetch(url, { cache: 'no-store', signal });
      if (!response.ok) {
        return { ok: false, error: LOAD_ERROR };
      }
      body = await response.json().catch(() => INVALID_BODY);
    } catch {
      return { ok: false, error: LOAD_ERROR };
    }
    try {
      return { ok: true, experiences: parseExperiencesPayload(body) };
    } catch {
      return { ok: false, error: INVALID_DATA_ERROR };
    }
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    load,
    cancel,
  };
}

export type ExperiencesLoader = ReturnType<typeof createExperiencesLoader>;
