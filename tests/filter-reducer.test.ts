import { describe, expect, it } from 'vitest';
import {
  browseOffers,
  DEFAULT_FILTERS,
  type FilterAction,
  type FilterState,
  filterReducer,
  hasActiveFilters,
  parseBalance,
} from '@/lib/browse-offers';
import { offer } from './helpers';

const offers = [
  offer({
    id: 'a',
    name: 'Top Tea',
    redeemValues: [{ points: 1000, value: 8 }],
  }),
  offer({
    id: 'b',
    name: 'Gig Night',
    category: 'events',
    redeemValues: [{ points: 6000, value: 12 }],
  }),
];

function run(
  actions: FilterAction[],
  from: FilterState = { ...DEFAULT_FILTERS }
) {
  return actions.reduce(filterReducer, from);
}

function view(state: FilterState) {
  return browseOffers(offers, {
    ...state,
    balance: parseBalance(state.balanceInput),
  }).map((o) => o.id);
}

describe('filterReducer', () => {
  it('applies search, category, balance and sort independently', () => {
    const state = run([
      { type: 'search', query: 'gig' },
      { type: 'category', category: 'Other' },
      { type: 'balance', balanceInput: '6000' },
      { type: 'sort', sort: 'name' },
    ]);
    expect(state).toEqual({
      query: 'gig',
      category: 'Other',
      balanceInput: '6000',
      sort: 'name',
    });
    expect(view(state)).toEqual(['b']);
  });

  it('reset restores every default and the unfiltered view', () => {
    const dirty = run([
      { type: 'search', query: 'zzz' },
      { type: 'category', category: 'Shopping' },
      { type: 'balance', balanceInput: 'abc' },
      { type: 'sort', sort: 'expiry' },
    ]);
    expect(hasActiveFilters(dirty)).toBe(true);
    expect(view(dirty)).toEqual([]);
    const reset = filterReducer(dirty, { type: 'reset' });
    expect(reset).toEqual(DEFAULT_FILTERS);
    expect(hasActiveFilters(reset)).toBe(false);
    expect(view(reset)).toEqual(['a', 'b']);
  });

  it('keeps an invalid balance as typed so the field can explain it', () => {
    const state = run([{ type: 'balance', balanceInput: '-3' }]);
    expect(state.balanceInput).toBe('-3');
    expect(view(state)).toEqual(['a', 'b']);
  });

  it('does not mutate the previous state or the defaults', () => {
    const before = { ...DEFAULT_FILTERS };
    filterReducer(before, { type: 'search', query: 'x' });
    filterReducer(before, { type: 'reset' }).query = 'changed';
    expect(before).toEqual(DEFAULT_FILTERS);
    expect(DEFAULT_FILTERS.query).toBe('');
  });
});
