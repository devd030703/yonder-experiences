import { describe, expect, it, vi } from 'vitest';
import {
  createExperiencesLoader,
  INVALID_DATA_ERROR,
  LOAD_ERROR,
} from '@/lib/experiences-loader';
import { controlledFetch, offer } from './helpers';

function setup() {
  const { fetch, requests } = controlledFetch();
  let clock = 1000;
  const loader = createExperiencesLoader({ fetch, now: () => clock });
  const statuses: string[] = [];
  loader.subscribe(() => statuses.push(loader.getState().status));
  return {
    loader,
    requests,
    statuses,
    tick: () => {
      clock += 1000;
    },
  };
}

const first = offer({ id: 'first', name: 'First' });
const second = offer({ id: 'second', name: 'Second' });

describe('createExperiencesLoader', () => {
  it('starts pending and loads validated offers', async () => {
    const { loader, requests } = setup();
    expect(loader.getState()).toMatchObject({
      status: 'loading',
      hasLoaded: false,
      experiences: [],
    });

    loader.load();
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe('/api/experiences');
    await requests[0].respond({ experiences: [first] });

    expect(loader.getState()).toEqual({
      status: 'ready',
      experiences: [first],
      hasLoaded: true,
      stale: false,
      error: '',
      updatedAt: 1000,
    });
  });

  it('reports an initial failure and recovers on retry', async () => {
    const { loader, requests, statuses } = setup();
    loader.load();
    await requests[0].respond({ error: 'unavailable' }, { ok: false });
    expect(loader.getState()).toMatchObject({
      status: 'error',
      error: LOAD_ERROR,
      hasLoaded: false,
      stale: false,
      experiences: [],
    });

    loader.load();
    // A retry is pending again and clears the previous message.
    expect(loader.getState()).toMatchObject({ status: 'loading', error: '' });
    await requests[1].respond({ experiences: [first] });
    expect(loader.getState()).toMatchObject({
      status: 'ready',
      error: '',
      experiences: [first],
    });
    expect(statuses).toEqual(['loading', 'error', 'loading', 'ready']);
  });

  it('treats a network rejection as a load failure', async () => {
    const { loader, requests } = setup();
    loader.load();
    await requests[0].fail();
    expect(loader.getState()).toMatchObject({
      status: 'error',
      error: LOAD_ERROR,
    });
  });

  it('keeps previous offers when a background refresh fails', async () => {
    const { loader, requests, tick } = setup();
    loader.load();
    await requests[0].respond({ experiences: [first] });

    tick();
    loader.load();
    expect(loader.getState()).toMatchObject({
      status: 'refreshing',
      experiences: [first],
      hasLoaded: true,
    });
    await requests[1].fail();
    expect(loader.getState()).toEqual({
      status: 'stale',
      experiences: [first],
      hasLoaded: true,
      stale: true,
      error: LOAD_ERROR,
      updatedAt: 1000,
    });

    // Retrying keeps showing the stale offers until the retry succeeds.
    loader.load();
    expect(loader.getState()).toMatchObject({
      status: 'refreshing',
      stale: true,
      error: '',
      experiences: [first],
    });
    await requests[2].respond({ experiences: [second] });
    expect(loader.getState()).toEqual({
      status: 'ready',
      experiences: [second],
      hasLoaded: true,
      stale: false,
      error: '',
      updatedAt: 2000,
    });
  });

  it('rejects a malformed payload explicitly and keeps previous offers', async () => {
    const { loader, requests } = setup();
    loader.load();
    await requests[0].respond({
      experiences: [offer({ redeemValues: [] })],
    });
    expect(loader.getState()).toMatchObject({
      status: 'error',
      error: INVALID_DATA_ERROR,
      experiences: [],
    });

    loader.load();
    await requests[1].respond({ experiences: [first] });
    loader.load();
    await requests[2].respond({
      experiences: [first, { ...second, expiresAt: 'soon' }],
    });
    expect(loader.getState()).toMatchObject({
      status: 'stale',
      stale: true,
      error: INVALID_DATA_ERROR,
      experiences: [first],
    });

    loader.load();
    await requests[3].respondWithInvalidJson();
    expect(loader.getState()).toMatchObject({
      status: 'stale',
      error: INVALID_DATA_ERROR,
      experiences: [first],
    });
  });

  it('aborts a superseded request and ignores its late response', async () => {
    const { loader, requests } = setup();
    loader.load();
    loader.load();
    expect(requests[0].signal.aborted).toBe(true);
    expect(requests[1].signal.aborted).toBe(false);

    // The fetch ignored the abort and still delivered data.
    await requests[0].respond({ experiences: [first] });
    expect(loader.getState().status).toBe('loading');

    await requests[1].respond({ experiences: [second] });
    expect(loader.getState()).toMatchObject({
      status: 'ready',
      experiences: [second],
    });
  });

  it('ignores an older response that arrives after a newer one', async () => {
    const { loader, requests } = setup();
    loader.load();
    loader.load();
    await requests[1].respond({ experiences: [second] });
    await requests[0].respond({ experiences: [first] });
    expect(loader.getState()).toMatchObject({
      status: 'ready',
      experiences: [second],
    });

    // An older failure arriving late must not mark fresh data stale either.
    loader.load();
    loader.load();
    await requests[3].respond({ experiences: [first] });
    await requests[2].fail();
    expect(loader.getState()).toMatchObject({
      status: 'ready',
      stale: false,
      experiences: [first],
    });
  });

  it('cancel aborts in-flight work and nothing is published afterwards', async () => {
    const { loader, requests } = setup();
    const listener = vi.fn();
    loader.load();
    loader.subscribe(listener);
    loader.cancel();
    expect(requests[0].signal.aborted).toBe(true);

    await requests[0].respond({ experiences: [first] });
    expect(listener).not.toHaveBeenCalled();
    expect(loader.getState().experiences).toEqual([]);

    // A later load (e.g. a remount) starts cleanly.
    loader.load();
    await requests[1].respond({ experiences: [second] });
    expect(loader.getState()).toMatchObject({
      status: 'ready',
      experiences: [second],
    });
  });

  it('stops notifying unsubscribed listeners', async () => {
    const { loader, requests } = setup();
    const listener = vi.fn();
    const unsubscribe = loader.subscribe(listener);
    loader.load();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    await requests[0].respond({ experiences: [first] });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
