import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { OffersBrowser } from '@/components/offers-browser';
import { DEFAULT_FILTERS, type FilterAction } from '@/lib/browse-offers';
import { offer } from './helpers';

// No DOM library is installed, so these tests call the component function with
// a stand-in for the two hooks it uses and walk the returned element tree. The
// real onChange/onClick props are invoked, so the handlers wired to the inputs
// are exercised; browser event dispatch itself is not.
const hooks = vi.hoisted(() => ({
  state: {} as Record<string, string>,
  dispatch: ((_action: unknown) => 0) as (action: unknown) => void,
}));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useMemo: (compute: () => unknown) => compute(),
    useReducer: (_reducer: unknown, initial: Record<string, string>) => {
      hooks.state = initial;
      return [initial, hooks.dispatch];
    },
  };
});

type Props = Record<string, unknown> & { children?: ReactNode };
type Handler = (arg?: unknown) => void;

function find(
  node: ReactNode,
  match: (element: ReactElement<Props>) => boolean,
  found: ReactElement<Props>[] = []
) {
  if (Array.isArray(node)) {
    for (const child of node) {
      find(child, match, found);
    }
  } else if (node && typeof node === 'object' && 'props' in node) {
    const element = node as ReactElement<Props>;
    if (match(element)) {
      found.push(element);
    }
    find(element.props.children, match, found);
  }
  return found;
}

function renderTree(initial = {}) {
  const dispatched: FilterAction[] = [];
  hooks.dispatch = (action) => {
    dispatched.push(action as FilterAction);
  };
  const tree = OffersBrowser({
    experiences: [offer()],
    status: 'ready',
    stale: false,
    error: '',
    refresh: vi.fn(),
    initial,
  });
  return { tree, dispatched };
}

describe('OffersBrowser handlers', () => {
  it('starts from the defaults merged with the initial values', () => {
    renderTree({ query: 'tea' });
    expect(hooks.state).toEqual({ ...DEFAULT_FILTERS, query: 'tea' });
  });

  it('dispatches a search action from the search input', () => {
    const { tree, dispatched } = renderTree();
    const [input] = find(tree, (el) => el.props.id === 'offer-search');
    (input.props.onChange as Handler)({ target: { value: 'bao' } });
    expect(dispatched).toEqual([{ type: 'search', query: 'bao' }]);
  });

  it('dispatches a sort action from the select', () => {
    const { tree, dispatched } = renderTree();
    const [select] = find(tree, (el) => el.type === 'select');
    (select.props.onChange as Handler)({ target: { value: 'name' } });
    expect(dispatched).toEqual([{ type: 'sort', sort: 'name' }]);
  });

  it('dispatches each category from its button with the pressed state', () => {
    const { tree, dispatched } = renderTree({ category: 'Shopping' });
    const buttons = find(tree, (el) => 'aria-pressed' in el.props);
    expect(buttons.map((b) => b.props['aria-pressed'])).toEqual([
      false,
      false,
      true,
      false,
    ]);
    for (const button of buttons) {
      (button.props.onClick as Handler)();
    }
    expect(dispatched).toEqual([
      { type: 'category', category: 'All' },
      { type: 'category', category: 'Dining' },
      { type: 'category', category: 'Shopping' },
      { type: 'category', category: 'Other' },
    ]);
  });

  it('dispatches the raw balance text from the balance field', () => {
    const { tree, dispatched } = renderTree();
    const [field] = find(
      tree,
      (el) => 'onChange' in el.props && 'balance' in el.props
    );
    (field.props.onChange as Handler)('5000');
    (field.props.onChange as Handler)('-3');
    expect(dispatched).toEqual([
      { type: 'balance', balanceInput: '5000' },
      { type: 'balance', balanceInput: '-3' },
    ]);
  });

  it('shows Reset only when a filter differs and dispatches reset', () => {
    const isReset = (el: ReactElement<Props>) =>
      el.type === 'button' && el.props.children === 'Reset filters';
    expect(find(renderTree().tree, isReset)).toHaveLength(0);
    for (const initial of [
      { query: 'x' },
      { category: 'Other' },
      { balanceInput: '0' },
      { sort: 'name' },
    ]) {
      const { tree, dispatched } = renderTree(initial);
      const [reset] = find(tree, isReset);
      (reset.props.onClick as Handler)();
      expect(dispatched).toEqual([{ type: 'reset' }]);
    }
  });
});
