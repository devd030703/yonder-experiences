import { act, createElement, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { useExperiences } from '@/hooks/use-experiences';
import { LOAD_ERROR } from '@/lib/experiences-loader';
import { controlledFetch, offer } from './helpers';

// No jsdom is installed. The probe renders nothing, so React only needs a
// container it can identify and attach (and detach) root listeners to.
function fakeContainer() {
  const noop = () => {
    // Listeners are never dispatched without a real DOM.
  };
  // Commits look up the focused element through the container's window.
  const defaultView = {
    document: { activeElement: null },
    HTMLIFrameElement: class {},
  };
  const ownerDocument = {
    defaultView,
    addEventListener: noop,
    removeEventListener: noop,
  };
  return {
    nodeType: 1,
    nodeName: 'DIV',
    tagName: 'DIV',
    ownerDocument,
    addEventListener: noop,
    removeEventListener: noop,
  } as unknown as HTMLElement;
}

type Result = ReturnType<typeof useExperiences>;

function mount(category: string | null, { strict = false } = {}) {
  const { fetch, requests } = controlledFetch();
  const renders: Result[] = [];
  function Probe({ category: selected }: { category: string | null }) {
    renders.push(useExperiences(selected, { fetch }));
    return null;
  }
  const root: Root = createRoot(fakeContainer());
  const render = (next: string | null) =>
    act(() => {
      const probe = createElement(Probe, { category: next });
      root.render(strict ? createElement(StrictMode, null, probe) : probe);
    });
  return {
    requests,
    render,
    latest: () => renders.at(-1) as Result,
    renderCount: () => renders.length,
    settle: (step: () => Promise<void>) => act(step),
    unmount: () => act(() => root.unmount()),
    ready: render(category),
  };
}

const dining = offer({
  id: 'dining',
  category: 'Dining',
  redeemValues: [{ points: 1000, value: 4 }],
});
const shopping = offer({
  id: 'shopping',
  category: 'Shopping',
  redeemValues: [{ points: 1000, value: 8 }],
});

beforeAll(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // React reads window.event to prioritise updates outside event handlers.
  vi.stubGlobal('window', {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe('useExperiences', () => {
  it('loads on mount, filters and sorts, and refreshes in the background', async () => {
    const view = mount(null);
    await view.ready;
    expect(view.requests).toHaveLength(1);
    expect(view.latest()).toMatchObject({
      status: 'loading',
      loading: true,
      refreshing: false,
      hasLoaded: false,
      experiences: [],
    });

    await view.settle(() =>
      view.requests[0].respond({ experiences: [dining, shopping] })
    );
    expect(view.latest()).toMatchObject({
      status: 'ready',
      loading: false,
      hasLoaded: true,
      error: '',
    });
    expect(view.latest().experiences.map((o) => o.id)).toEqual([
      'shopping',
      'dining',
    ]);

    // Changing category re-filters without fetching again.
    await view.render('dining');
    expect(view.requests).toHaveLength(1);
    expect(view.latest().experiences.map((o) => o.id)).toEqual(['dining']);

    await act(() => view.latest().refresh());
    expect(view.latest()).toMatchObject({
      status: 'refreshing',
      loading: false,
      refreshing: true,
    });
    expect(view.latest().experiences.map((o) => o.id)).toEqual(['dining']);

    await view.settle(() => view.requests[1].fail());
    expect(view.latest()).toMatchObject({
      status: 'stale',
      stale: true,
      error: LOAD_ERROR,
    });
    expect(view.latest().experiences.map((o) => o.id)).toEqual(['dining']);

    await act(() => view.latest().refresh());
    await view.settle(() =>
      view.requests[2].respond({ experiences: [shopping] })
    );
    expect(view.latest()).toMatchObject({ status: 'ready', stale: false });
    expect(view.latest().experiences).toEqual([]);

    await view.unmount();
  });

  it('keeps refresh stable across renders', async () => {
    const view = mount(null);
    await view.ready;
    const { refresh } = view.latest();
    await view.settle(() => view.requests[0].respond({ experiences: [] }));
    expect(view.latest().refresh).toBe(refresh);
    await view.unmount();
  });

  it('aborts on unmount and ignores the late response', async () => {
    const error = vi.spyOn(console, 'error');
    const view = mount(null);
    await view.ready;
    await view.unmount();
    expect(view.requests[0].signal.aborted).toBe(true);

    const renders = view.renderCount();
    await view.settle(() =>
      view.requests[0].respond({ experiences: [dining] })
    );
    expect(view.renderCount()).toBe(renders);
    expect(error).not.toHaveBeenCalled();
  });

  it('survives the StrictMode effect replay with a single live request', async () => {
    const view = mount(null, { strict: true });
    await view.ready;
    expect(view.requests).toHaveLength(2);
    expect(view.requests[0].signal.aborted).toBe(true);

    await view.settle(() =>
      view.requests[1].respond({ experiences: [dining] })
    );
    await view.settle(() =>
      view.requests[0].respond({ experiences: [shopping] })
    );
    expect(view.latest().experiences.map((o) => o.id)).toEqual(['dining']);
    await view.unmount();
  });
});
