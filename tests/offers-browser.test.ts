import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  OffersBrowser,
  type OffersBrowserProps,
} from '@/components/offers-browser';
import { LOAD_ERROR } from '@/lib/experiences-loader';
import { offer } from './helpers';

// Server rendering shows the first paint for given loader state; typing and
// clicking need a real DOM, which is not installed, so those paths are covered
// by the pure helpers in browse-offers.test.ts.
const best = offer({
  id: 'best',
  name: 'Top Tea',
  category: 'Dining',
  redeemValues: [{ points: 1000, value: 8 }],
});
const events = offer({
  id: 'events',
  name: 'Gig Night',
  category: 'Events',
  redeemValues: [{ points: 6000, value: 12 }],
});

function render(props: Partial<OffersBrowserProps> = {}) {
  return renderToStaticMarkup(
    createElement(OffersBrowser, {
      experiences: [best, events],
      status: 'ready',
      stale: false,
      error: '',
      refresh: vi.fn(),
      ...props,
    })
  );
}

describe('OffersBrowser loader states', () => {
  it('shows a loading status and no offers on first load', () => {
    const html = render({ experiences: [], status: 'loading' });
    expect(html).toContain('<output');
    expect(html).toContain('Loading current offers…');
    expect(html).toContain('Offers unavailable');
    expect(html).not.toContain('No current offers yet');
    expect(html).not.toContain('Refresh offers');
  });

  it('shows an alert with Retry when nothing has ever loaded', () => {
    const html = render({
      experiences: [],
      status: 'error',
      error: LOAD_ERROR,
    });
    expect(html).toContain('role="alert"');
    expect(html).toContain(LOAD_ERROR);
    expect(html).toContain('Retry');
    expect(html).not.toContain('Top Tea');
  });

  it('shows the best offer, list, counts and refresh action when ready', () => {
    const html = render();
    expect(html).toContain('Best value right now');
    expect(html).toContain('Top Tea');
    expect(html).toContain('Gig Night');
    expect(html).toContain('Showing 2 of 2 offers');
    expect(html).toContain('Refresh offers');
    expect(html).not.toContain('may be out of date');
  });

  it('keeps stale offers, including the best, with an alert and Retry', () => {
    const html = render({ status: 'stale', stale: true, error: LOAD_ERROR });
    expect(html).toContain('role="alert"');
    expect(html).toContain(LOAD_ERROR);
    expect(html).toContain('may be out of date');
    expect(html).toContain('Retry');
    expect(html).toContain('Top Tea');
    expect(html).toContain('Gig Night');
  });

  it('keeps the stale notice and cards while a retry is in flight', () => {
    const html = render({ status: 'refreshing', stale: true, error: '' });
    expect(html).toContain('<output');
    expect(html).toContain('Retrying…');
    expect(html).toContain('may be out of date');
    expect(html).toContain('Top Tea');
    expect(html).toContain('Gig Night');
    expect(html).toContain('disabled');
  });

  it('announces a normal refresh without a stale warning', () => {
    const html = render({ status: 'refreshing' });
    expect(html).toContain('Refreshing offers…');
    expect(html).not.toContain('may be out of date');
    expect(html).toContain('Top Tea');
  });

  it('distinguishes no offers from no matches', () => {
    const empty = render({ experiences: [] });
    expect(empty).toContain('There are no current offers yet');
    expect(empty).not.toContain('No offers match your filters');
    expect(empty).toContain('Showing 0 of 0 offers');

    const none = render({ initial: { query: 'zzz' } });
    expect(none).toContain('No offers match your filters');
    expect(none).toContain('reset filters');
    expect(none).toContain('Showing 0 of 2 offers');
    expect(none).toContain('Reset filters');
  });
});

describe('OffersBrowser filters', () => {
  it('labels the optional balance input and explains the tier scope', () => {
    const html = render();
    expect(html).toContain('Your points balance (optional)');
    expect(html).toContain('for="offer-balance"');
    expect(html).toContain('aria-invalid="false"');
    expect(html).toContain('selected redemption tier');
    expect(html).toContain('Other tiers');
    expect(html).not.toContain('Reset filters');
  });

  it('applies a valid balance, including the exact boundary', () => {
    const exact = render({ initial: { balanceInput: '6000' } });
    expect(exact).toContain('Showing 2 of 2 offers');
    const below = render({ initial: { balanceInput: '5999' } });
    expect(below).toContain('Showing 1 of 2 offers');
    expect(below).toContain('5,999 points or fewer');
    const zero = render({ initial: { balanceInput: '0' } });
    expect(zero).toContain('Showing 0 of 2 offers');
  });

  it('explains an invalid balance and still applies search and category', () => {
    const html = render({
      initial: { balanceInput: '-3', category: 'Other' },
    });
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="balance-scope balance-error"');
    expect(html).toContain('id="balance-error"');
    expect(html).toContain('not applied');
    expect(html).toContain('Showing 1 of 2 offers');
    expect(html).toContain('Gig Night');
  });

  it('keeps the global best card when filters hide it from the list', () => {
    const html = render({ initial: { category: 'Other' } });
    expect(html.match(/Top Tea/g)).toHaveLength(1);
    expect(html).toContain('Best value right now');
    expect(html).toContain('Showing 1 of 2 offers');
  });

  it('orders the list by the chosen sort', () => {
    const byName = render({ initial: { sort: 'name' } });
    const list = byName.slice(byName.indexOf('All current offers'));
    expect(list.indexOf('Gig Night')).toBeLessThan(list.indexOf('Top Tea'));
    const byValue = render();
    const valueList = byValue.slice(byValue.indexOf('All current offers'));
    expect(valueList.indexOf('Top Tea')).toBeLessThan(
      valueList.indexOf('Gig Night')
    );
  });
});
