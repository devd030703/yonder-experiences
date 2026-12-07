import type { CommunityExperience } from './parse-screenshot';
import { calculateValue } from './utils';

export type Sort = 'value' | 'expiry' | 'name';
export const CATEGORIES = ['All', 'Dining', 'Shopping', 'Other'] as const;
export type BrowseCategory = (typeof CATEGORIES)[number];

export type Balance =
  | { kind: 'none' }
  | { kind: 'valid'; points: number }
  | { kind: 'invalid'; message: string };

export const INVALID_BALANCE_MESSAGE =
  'Enter your balance as a whole number of points, such as 5000 (zero or more). The balance filter is not applied.';
export const TOO_LARGE_BALANCE_MESSAGE =
  'That balance is too large to compare exactly. The balance filter is not applied.';

const DIGITS = /^\d+$/;

/**
 * Blank means no balance filter. Otherwise only a non-negative, safe whole
 * number (zero included) is accepted; anything else is reported as invalid
 * rather than being treated as zero.
 */
export function parseBalance(raw: string): Balance {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { kind: 'none' };
  }
  if (!DIGITS.test(trimmed)) {
    return { kind: 'invalid', message: INVALID_BALANCE_MESSAGE };
  }
  const points = Number(trimmed);
  if (!Number.isSafeInteger(points)) {
    return { kind: 'invalid', message: TOO_LARGE_BALANCE_MESSAGE };
  }
  return { kind: 'valid', points };
}

export function matchesCategory(
  offerCategory: string,
  category: BrowseCategory
) {
  const actual = offerCategory.trim().toLocaleLowerCase();
  if (category === 'All') {
    return true;
  }
  if (category === 'Other') {
    return actual !== 'dining' && actual !== 'shopping';
  }
  return actual === category.toLocaleLowerCase();
}

/** The only tier whose point cost is known: the one selected in the screenshot. */
export function selectedTierPoints(offer: CommunityExperience) {
  return offer.redeemValues[0].points;
}

export function isAffordable(offer: CommunityExperience, balance: Balance) {
  return (
    balance.kind !== 'valid' || selectedTierPoints(offer) <= balance.points
  );
}

export type BrowseFilters = {
  query: string;
  category: BrowseCategory;
  balance: Balance;
  sort: Sort;
};

function compareName(a: CommunityExperience, b: CommunityExperience) {
  return a.name.localeCompare(b.name, 'en-GB', { sensitivity: 'base' });
}

function compareValueDesc(a: CommunityExperience, b: CommunityExperience) {
  return calculateValue(b) - calculateValue(a);
}

const COMPARATORS: Record<
  Sort,
  (a: CommunityExperience, b: CommunityExperience) => number
> = {
  value: (a, b) => compareValueDesc(a, b) || compareName(a, b),
  expiry: (a, b) =>
    a.expiresAt.localeCompare(b.expiresAt) ||
    compareValueDesc(a, b) ||
    compareName(a, b),
  name: (a, b) => compareName(a, b) || compareValueDesc(a, b),
};

/** Filters then sorts a copy; the input array is never mutated. */
export function browseOffers(
  offers: CommunityExperience[],
  { query, category, balance, sort }: BrowseFilters
) {
  const needle = query.trim().toLocaleLowerCase();
  return offers
    .filter(
      (offer) =>
        matchesCategory(offer.category, category) &&
        `${offer.name} ${offer.description}`
          .toLocaleLowerCase()
          .includes(needle) &&
        isAffordable(offer, balance)
    )
    .sort(COMPARATORS[sort]);
}

export const DEFAULT_FILTERS = {
  query: '',
  category: 'All',
  balanceInput: '',
  sort: 'value',
} as const;

export type FilterState = {
  query: string;
  category: BrowseCategory;
  balanceInput: string;
  sort: Sort;
};

export type FilterAction =
  | { type: 'search'; query: string }
  | { type: 'category'; category: BrowseCategory }
  | { type: 'balance'; balanceInput: string }
  | { type: 'sort'; sort: Sort }
  | { type: 'reset' };

/** Every change handler on the page dispatches one of these actions. */
export function filterReducer(
  state: FilterState,
  action: FilterAction
): FilterState {
  switch (action.type) {
    case 'search':
      return { ...state, query: action.query };
    case 'category':
      return { ...state, category: action.category };
    case 'balance':
      return { ...state, balanceInput: action.balanceInput };
    case 'sort':
      return { ...state, sort: action.sort };
    case 'reset':
      return { ...DEFAULT_FILTERS };
    default:
      return state;
  }
}

export function hasActiveFilters(state: {
  query: string;
  category: string;
  balanceInput: string;
  sort: string;
}) {
  return (
    state.query !== DEFAULT_FILTERS.query ||
    state.category !== DEFAULT_FILTERS.category ||
    state.balanceInput !== DEFAULT_FILTERS.balanceInput ||
    state.sort !== DEFAULT_FILTERS.sort
  );
}
