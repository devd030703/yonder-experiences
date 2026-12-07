import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import {
  createExperiencesLoader,
  type FetchLike,
} from '@/lib/experiences-loader';
import { selectVisibleExperiences } from '@/lib/experiences-payload';

const browserFetch: FetchLike = (input, init) => fetch(input, init);

export function useExperiences(
  category: string | null,
  { fetch: fetchImpl = browserFetch }: { fetch?: FetchLike } = {}
) {
  const [loader] = useState(() =>
    createExperiencesLoader({ fetch: fetchImpl })
  );
  const state = useSyncExternalStore(
    loader.subscribe,
    loader.getState,
    loader.getState
  );

  useEffect(() => {
    loader.load();
    return loader.cancel;
  }, [loader]);

  const refresh = useCallback(() => {
    loader.load();
  }, [loader]);

  return {
    ...state,
    experiences: selectVisibleExperiences(state.experiences, category),
    loading: state.status === 'loading',
    refreshing: state.status === 'refreshing',
    refresh,
  };
}
