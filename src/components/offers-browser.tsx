'use client';

import { useMemo, useReducer } from 'react';
import { ExperienceCard } from '@/components/experience-card';
import {
  type Balance,
  type BrowseCategory,
  browseOffers,
  CATEGORIES,
  DEFAULT_FILTERS,
  filterReducer,
  hasActiveFilters,
  parseBalance,
  type Sort,
} from '@/lib/browse-offers';
import type { ExperiencesStatus } from '@/lib/experiences-loader';
import type { CommunityExperience } from '@/lib/parse-screenshot';

export type OffersBrowserProps = {
  experiences: CommunityExperience[];
  status: ExperiencesStatus;
  stale: boolean;
  error: string;
  refresh: () => void;
  /** Starting filter values; used by tests to render a filtered view. */
  initial?: Partial<{
    query: string;
    category: BrowseCategory;
    balanceInput: string;
    sort: Sort;
  }>;
};

const PANEL = 'rounded-2xl border bg-white p-6';

function RefreshButton({
  refresh,
  busy,
}: {
  refresh: () => void;
  busy: boolean;
}) {
  return (
    <button
      className="rounded-full bg-[#eee7da] px-3 py-1.5 font-semibold text-[#22332e] text-xs hover:bg-[#e5d9c5] disabled:opacity-60"
      disabled={busy}
      onClick={refresh}
      type="button"
    >
      {busy ? 'Refreshing…' : 'Refresh offers'}
    </button>
  );
}

function StaleNotice({
  refreshing,
  error,
  refresh,
}: {
  refreshing: boolean;
  error: string;
  refresh: () => void;
}) {
  if (refreshing) {
    return (
      <output className="mb-3 block rounded-2xl border border-[#d9b98f] bg-[#fff6e6] p-4 text-sm">
        Retrying… these offers are from your last successful load and may be out
        of date.
      </output>
    );
  }
  return (
    <p
      className="mb-3 rounded-2xl border border-[#d9b98f] bg-[#fff6e6] p-4 text-sm"
      role="alert"
    >
      {error} The offers below are from your last successful load and may be out
      of date.{' '}
      <button className="underline" onClick={refresh} type="button">
        Retry
      </button>
    </p>
  );
}

function ListMessage({
  hasOffers,
  noMatches,
  reset,
}: {
  hasOffers: boolean;
  noMatches: boolean;
  reset: () => void;
}) {
  if (!hasOffers) {
    return (
      <p className={`mt-4 ${PANEL}`}>
        There are no current offers yet, so there is nothing to filter. Add the
        first screenshot below.
      </p>
    );
  }
  if (!noMatches) {
    return null;
  }
  return (
    <div className={`mt-4 ${PANEL}`}>
      <p>No offers match your filters.</p>
      <p className="mt-1 text-[#675d52] text-sm">
        Try a different search or category, raise or clear your balance, or{' '}
        <button className="underline" onClick={reset} type="button">
          reset filters
        </button>
        .
      </p>
    </div>
  );
}

function BalanceField({
  balance,
  value,
  onChange,
}: {
  balance: Balance;
  value: string;
  onChange: (next: string) => void;
}) {
  const invalid = balance.kind === 'invalid';
  return (
    <div className="sm:col-span-2">
      <label className="block text-sm" htmlFor="offer-balance">
        Your points balance (optional)
      </label>
      <input
        aria-describedby={`balance-scope${invalid ? ' balance-error' : ''}`}
        aria-invalid={invalid}
        className="mt-1 w-full rounded-xl border border-[#d9cbb7] bg-[#fffdf8] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#aa572f] sm:max-w-xs"
        id="offer-balance"
        inputMode="numeric"
        onChange={(event) => onChange(event.target.value)}
        placeholder="e.g. 5000"
        type="text"
        value={value}
      />
      {balance.kind === 'invalid' && (
        <p
          className="mt-1 text-red-700 text-sm"
          id="balance-error"
          role="alert"
        >
          {balance.message}
        </p>
      )}
      <p
        className="mt-1 text-[#675d52] text-xs leading-relaxed"
        id="balance-scope"
      >
        {balance.kind === 'valid'
          ? `Showing offers whose selected redemption tier costs ${balance.points.toLocaleString('en-GB')} points or fewer. `
          : ''}
        The balance filter only checks the selected redemption tier shown on
        each offer (the one in the submitted screenshot). Other tiers are not
        known, so an offer hidden here might still be redeemable at a different
        tier in the Yonder app.
      </p>
    </div>
  );
}

function BestSection({
  best,
  status,
  stale,
  error,
  refresh,
}: Pick<OffersBrowserProps, 'status' | 'stale' | 'error' | 'refresh'> & {
  best: CommunityExperience | undefined;
}) {
  const loading = status === 'loading';
  const refreshing = status === 'refreshing';
  const failedWithoutData = status === 'error';
  const showStale = stale && (status === 'stale' || refreshing);
  return (
    <section aria-labelledby="best-heading" className="mt-5">
      <div className="mb-3 flex items-end justify-between gap-2">
        <div>
          <p className="font-bold text-[#aa572f] text-xs uppercase tracking-[0.18em]">
            Current picks
          </p>
          <h2 className="mt-1 font-bold text-2xl" id="best-heading">
            Best value right now
          </h2>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className="text-[#675d52] text-xs">£ per 1,000 points</span>
          {!(loading || failedWithoutData) && (
            <RefreshButton busy={refreshing} refresh={refresh} />
          )}
        </div>
      </div>
      {showStale && (
        <StaleNotice error={error} refresh={refresh} refreshing={refreshing} />
      )}
      {loading && (
        <output className={`block ${PANEL}`}>Loading current offers…</output>
      )}
      {failedWithoutData && (
        <p className={`${PANEL} text-red-700`} role="alert">
          {error}{' '}
          <button className="underline" onClick={refresh} type="button">
            Retry
          </button>
        </p>
      )}
      {refreshing && !stale && (
        <output className="mb-3 block text-[#675d52] text-sm">
          Refreshing offers…
        </output>
      )}
      {!(loading || failedWithoutData) &&
        (best ? (
          <ExperienceCard experience={best} featured />
        ) : (
          <p className={PANEL}>
            No current offers yet. Add the first screenshot below.
          </p>
        ))}
    </section>
  );
}

export function OffersBrowser({
  experiences,
  status,
  stale,
  error,
  refresh,
  initial = {},
}: OffersBrowserProps) {
  const [{ query, category, balanceInput, sort }, dispatch] = useReducer(
    filterReducer,
    { ...DEFAULT_FILTERS, ...initial }
  );

  const balance = useMemo(() => parseBalance(balanceInput), [balanceInput]);
  const visible = useMemo(
    () => browseOffers(experiences, { query, category, balance, sort }),
    [experiences, query, category, balance, sort]
  );

  const loading = status === 'loading';
  const failedWithoutData = status === 'error';
  const filtersActive = hasActiveFilters({
    query,
    category,
    balanceInput,
    sort,
  });
  const hasOffers = experiences.length > 0;
  // The global best ignores search, category, balance and sort.
  const best = experiences[0];

  function reset() {
    dispatch({ type: 'reset' });
  }

  return (
    <>
      <BestSection
        best={best}
        error={error}
        refresh={refresh}
        stale={stale}
        status={status}
      />

      <section aria-labelledby="browse-heading" className="mt-7">
        <div className="mb-3 flex items-end justify-between">
          <div>
            <p className="font-bold text-[#aa572f] text-xs uppercase tracking-[0.18em]">
              Explore
            </p>
            <h2 className="mt-1 font-bold text-2xl" id="browse-heading">
              All current offers
            </h2>
          </div>
          <span className="text-[#675d52] text-sm">
            {loading || failedWithoutData
              ? 'Offers unavailable'
              : `Showing ${visible.length} of ${experiences.length} ${
                  experiences.length === 1 ? 'offer' : 'offers'
                }`}
          </span>
        </div>
        <div className="grid gap-3 rounded-2xl border border-[#ded7c9] bg-white p-3 sm:grid-cols-[1fr_auto] sm:p-4">
          <label className="sr-only" htmlFor="offer-search">
            Search experiences
          </label>
          <input
            className="w-full rounded-xl border border-[#d9cbb7] bg-[#fffdf8] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#aa572f]"
            id="offer-search"
            onChange={(event) =>
              dispatch({ type: 'search', query: event.target.value })
            }
            placeholder="Search experiences"
            type="search"
            value={query}
          />
          <label className="flex items-center gap-2 text-sm">
            Sort by{' '}
            <select
              className="rounded-xl border border-[#d9cbb7] bg-[#fffdf8] px-3 py-3"
              onChange={(event) =>
                dispatch({ type: 'sort', sort: event.target.value as Sort })
              }
              value={sort}
            >
              <option value="value">Best value</option>
              <option value="expiry">Ending soon</option>
              <option value="name">Name A–Z</option>
            </select>
          </label>
          <fieldset className="flex flex-wrap gap-2 sm:col-span-2">
            <legend className="sr-only">Offer category</legend>
            {CATEGORIES.map((item) => (
              <button
                aria-pressed={category === item}
                className={`rounded-full px-3 py-2 text-sm ${category === item ? 'bg-[#22332e] text-white' : 'bg-[#eee7da] text-[#22332e] hover:bg-[#e5d9c5]'}`}
                key={item}
                onClick={() => dispatch({ type: 'category', category: item })}
                type="button"
              >
                {item}
              </button>
            ))}
          </fieldset>
          <BalanceField
            balance={balance}
            onChange={(next) =>
              dispatch({ type: 'balance', balanceInput: next })
            }
            value={balanceInput}
          />
          {filtersActive && (
            <div className="sm:col-span-2">
              <button
                className="rounded-full bg-[#eee7da] px-3 py-2 text-sm hover:bg-[#e5d9c5]"
                onClick={reset}
                type="button"
              >
                Reset filters
              </button>
            </div>
          )}
        </div>
        {!(loading || failedWithoutData) && (
          <ListMessage
            hasOffers={hasOffers}
            noMatches={visible.length === 0}
            reset={reset}
          />
        )}
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {visible.map((item) => (
            <ExperienceCard experience={item} key={item.id} />
          ))}
        </div>
      </section>
    </>
  );
}
