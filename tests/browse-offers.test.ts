import { describe, expect, it } from 'vitest';
import {
  type BrowseCategory,
  type BrowseFilters,
  browseOffers,
  hasActiveFilters,
  INVALID_BALANCE_MESSAGE,
  matchesCategory,
  parseBalance,
  TOO_LARGE_BALANCE_MESSAGE,
} from '@/lib/browse-offers';
import { selectVisibleExperiences } from '@/lib/experiences-payload';
import { offer } from './helpers';

const NOT_APPLIED = /not applied/;
const none = { kind: 'none' } as const;

function filters(overrides: Partial<BrowseFilters> = {}): BrowseFilters {
  return {
    query: '',
    category: 'All',
    balance: none,
    sort: 'value',
    ...overrides,
  };
}

function names(list: ReturnType<typeof browseOffers>) {
  return list.map((item) => item.name);
}

const bao = offer({
  id: 'bao',
  name: 'BAO',
  description: 'Bao buns',
  category: 'Dining',
  redeemValues: [{ points: 5000, value: 20 }], // 4 per 1,000
  expiresAt: '2099-03-01',
});
const soil = offer({
  id: 'soil',
  name: 'Citizens of Soil',
  description: 'Olive oil',
  category: 'shopping',
  redeemValues: [{ points: 4000, value: 24 }], // 6 per 1,000
  expiresAt: '2099-01-01',
});
const gig = offer({
  id: 'gig',
  name: 'Gig night',
  description: 'Live music',
  category: 'Events',
  redeemValues: [{ points: 10_000, value: 30 }], // 3 per 1,000
  expiresAt: '2099-02-01',
});
const sauna = offer({
  id: 'sauna',
  name: 'sauna club',
  description: 'Cold plunge',
  category: 'FIT & WELL',
  redeemValues: [{ points: 0 + 1000, value: 2 }], // 2 per 1,000
  expiresAt: '2099-02-01',
});
const all = [bao, soil, gig, sauna];

describe('parseBalance', () => {
  it.each(['', '   ', '\t'])('treats blank %j as no balance', (raw) => {
    expect(parseBalance(raw)).toEqual({ kind: 'none' });
  });

  it.each([
    ['0', 0],
    ['000', 0],
    [' 5000 ', 5000],
    ['9007199254740991', Number.MAX_SAFE_INTEGER],
  ])('accepts %j as %d', (raw, points) => {
    expect(parseBalance(raw)).toEqual({ kind: 'valid', points });
  });

  it.each([
    '-1',
    '-0',
    '1.5',
    '1.0',
    '1e3',
    'abc',
    '5 000',
    '1,000',
    '+5',
    'NaN',
  ])('rejects %j with an explanation', (raw) => {
    expect(parseBalance(raw)).toEqual({
      kind: 'invalid',
      message: INVALID_BALANCE_MESSAGE,
    });
  });

  it('rejects numbers beyond the safe integer range', () => {
    expect(parseBalance('9007199254740992')).toEqual({
      kind: 'invalid',
      message: TOO_LARGE_BALANCE_MESSAGE,
    });
    expect(parseBalance('9'.repeat(400)).kind).toBe('invalid');
  });

  it('says the filter is not applied', () => {
    expect(INVALID_BALANCE_MESSAGE).toMatch(NOT_APPLIED);
    expect(TOO_LARGE_BALANCE_MESSAGE).toMatch(NOT_APPLIED);
  });
});

describe('matchesCategory', () => {
  it('matches Dining and Shopping case-insensitively', () => {
    expect(matchesCategory('DINING', 'Dining')).toBe(true);
    expect(matchesCategory('shopping', 'Shopping')).toBe(true);
    expect(matchesCategory('Shopping', 'Dining')).toBe(false);
  });

  it('treats Other as everything except Dining and Shopping', () => {
    for (const category of ['Events', 'Fit & Well', 'fit & well', 'Travel']) {
      expect(matchesCategory(category, 'Other')).toBe(true);
    }
    for (const category of ['Dining', 'SHOPPING', 'shopping']) {
      expect(matchesCategory(category, 'Other')).toBe(false);
    }
  });

  it('All matches everything', () => {
    expect(matchesCategory('Anything', 'All')).toBe(true);
  });
});

describe('browseOffers balance', () => {
  const balance = (points: number) => ({ kind: 'valid', points }) as const;

  it('keeps everything with a blank balance', () => {
    expect(browseOffers(all, filters())).toHaveLength(4);
  });

  it('zero is a real balance that hides offers costing points', () => {
    expect(browseOffers(all, filters({ balance: balance(0) }))).toEqual([]);
  });

  it('includes an offer costing exactly the balance', () => {
    expect(
      names(browseOffers(all, filters({ balance: balance(4000) })))
    ).toEqual(['Citizens of Soil', 'sauna club']);
  });

  it('excludes offers costing one point more than the balance', () => {
    expect(
      names(browseOffers(all, filters({ balance: balance(3999) })))
    ).toEqual(['sauna club']);
  });

  it('only compares the first (selected) redemption tier', () => {
    const tiers = offer({
      id: 'tiers',
      redeemValues: [
        { points: 5000, value: 20 },
        { points: 100, value: 0.4 },
      ],
    });
    expect(browseOffers([tiers], filters({ balance: balance(1000) }))).toEqual(
      []
    );
  });

  it('ignores an invalid balance instead of hiding everything', () => {
    const invalid = parseBalance('-5');
    expect(browseOffers(all, filters({ balance: invalid }))).toHaveLength(4);
    expect(
      names(browseOffers(all, filters({ balance: invalid, query: 'bao' })))
    ).toEqual(['BAO']);
    expect(
      names(
        browseOffers(all, filters({ balance: invalid, category: 'Dining' }))
      )
    ).toEqual(['BAO']);
  });
});

describe('browseOffers combined filters', () => {
  it('searches names and descriptions case-insensitively', () => {
    expect(names(browseOffers(all, filters({ query: '  OLIVE ' })))).toEqual([
      'Citizens of Soil',
    ]);
    expect(names(browseOffers(all, filters({ query: 'SAUNA' })))).toEqual([
      'sauna club',
    ]);
  });

  it('filters Other to Events and Fit & Well', () => {
    expect(
      names(browseOffers(all, filters({ category: 'Other', sort: 'name' })))
    ).toEqual(['Gig night', 'sauna club']);
  });

  it('combines search, category and balance', () => {
    const state = filters({
      query: 'o',
      category: 'Other' as BrowseCategory,
      balance: { kind: 'valid', points: 1000 },
    });
    expect(names(browseOffers(all, state))).toEqual(['sauna club']);
    expect(
      browseOffers(all, { ...state, balance: { kind: 'valid', points: 999 } })
    ).toEqual([]);
  });

  it('does not mutate the input', () => {
    const input = [...all];
    browseOffers(input, filters({ sort: 'name' }));
    expect(input).toEqual(all);
  });
});

describe('browseOffers sorting', () => {
  it('sorts by value per 1,000 points, best first', () => {
    expect(names(browseOffers(all, filters({ sort: 'value' })))).toEqual([
      'Citizens of Soil',
      'BAO',
      'Gig night',
      'sauna club',
    ]);
  });

  it('sorts by soonest expiry, breaking ties by value', () => {
    expect(names(browseOffers(all, filters({ sort: 'expiry' })))).toEqual([
      'Citizens of Soil',
      'Gig night',
      'sauna club',
      'BAO',
    ]);
  });

  it('sorts by name regardless of case', () => {
    expect(names(browseOffers(all, filters({ sort: 'name' })))).toEqual([
      'BAO',
      'Citizens of Soil',
      'Gig night',
      'sauna club',
    ]);
  });

  it('leaves the global best (first of the unfiltered list) unaffected', () => {
    const best = selectVisibleExperiences(all, null, new Date('2026-10-01'))[0];
    browseOffers(all, filters({ sort: 'name', query: 'zzz' }));
    expect(best.name).toBe('Citizens of Soil');
    expect(selectVisibleExperiences(all, null, new Date('2026-10-01'))[0]).toBe(
      best
    );
  });
});

describe('hasActiveFilters', () => {
  const base = { query: '', category: 'All', balanceInput: '', sort: 'value' };

  it('is false for defaults and true when anything differs', () => {
    expect(hasActiveFilters(base)).toBe(false);
    expect(hasActiveFilters({ ...base, query: 'x' })).toBe(true);
    expect(hasActiveFilters({ ...base, category: 'Other' })).toBe(true);
    expect(hasActiveFilters({ ...base, balanceInput: '0' })).toBe(true);
    expect(hasActiveFilters({ ...base, sort: 'name' })).toBe(true);
  });
});

describe('Europe/London expiry boundaries used by the page data', () => {
  const ends = (expiresAt: string) => [offer({ id: expiresAt, expiresAt })];
  const visible = (expiresAt: string, now: string) =>
    selectVisibleExperiences(ends(expiresAt), null, new Date(now)).length === 1;

  it('keeps a summer (BST) expiry day until London midnight', () => {
    expect(visible('2026-07-01', '2026-07-01T22:59:59.999Z')).toBe(true);
    expect(visible('2026-07-01', '2026-07-01T23:00:00.000Z')).toBe(false);
    // 23:30 UTC is already 00:30 on the 2nd in London.
    expect(visible('2026-07-02', '2026-07-01T23:30:00.000Z')).toBe(true);
  });

  it('keeps a winter (GMT) expiry day until London midnight', () => {
    expect(visible('2026-11-30', '2026-11-30T23:59:59.999Z')).toBe(true);
    expect(visible('2026-11-30', '2026-12-01T00:00:00.000Z')).toBe(false);
  });

  it('handles the clock changes themselves', () => {
    // BST starts 2026-03-29 01:00 UTC; GMT resumes 2026-10-25 01:00 UTC.
    expect(visible('2026-03-28', '2026-03-28T23:59:59.999Z')).toBe(true);
    expect(visible('2026-03-28', '2026-03-29T00:00:00.000Z')).toBe(false);
    expect(visible('2026-10-24', '2026-10-24T22:59:59.999Z')).toBe(true);
    expect(visible('2026-10-24', '2026-10-24T23:00:00.000Z')).toBe(false);
  });
});
