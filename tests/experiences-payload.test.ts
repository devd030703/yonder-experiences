import { describe, expect, it } from 'vitest';
import {
  MalformedExperiencesError,
  parseExperiencesPayload,
  selectVisibleExperiences,
} from '@/lib/experiences-payload';
import { calculateValue } from '@/lib/utils';
import { offer } from './helpers';

const FINITE_VALUE_ERROR = /finite value per 1,000 points/;

describe('parseExperiencesPayload', () => {
  it('returns validated offers with only known fields', () => {
    const valid = offer({
      earnMultiplier: '',
      redeemValues: [{ points: 100, value: 0 }],
    });
    const parsed = parseExperiencesPayload({
      experiences: [{ ...valid, extra: 'dropped' }],
    });
    expect(parsed).toEqual([valid]);
  });

  it('accepts an empty list', () => {
    expect(parseExperiencesPayload({ experiences: [] })).toEqual([]);
  });

  // The admin correction route accepts any string up to 240 characters and
  // stores it trimmed, so '' is a legitimate description.
  it('accepts an empty description', () => {
    const empty = offer({ description: '' });
    expect(parseExperiencesPayload({ experiences: [empty] })).toEqual([empty]);
  });

  it('accepts tiny but representable points with a finite value', () => {
    const tiny = offer({ redeemValues: [{ points: 1e-300, value: 1 }] });
    const [parsed] = parseExperiencesPayload({ experiences: [tiny] });
    expect(Number.isFinite(calculateValue(parsed))).toBe(true);
    const free = offer({
      id: 'free',
      redeemValues: [{ points: Number.MIN_VALUE, value: 0 }],
    });
    expect(parseExperiencesPayload({ experiences: [free] })).toEqual([free]);
  });

  it.each([
    ['a subnormal point cost', [{ points: Number.MIN_VALUE, value: 1 }]],
    ['a huge value', [{ points: 1, value: Number.MAX_VALUE }]],
    [
      'a later overflowing tier',
      [
        { points: 500, value: 5 },
        { points: 1e-306, value: 1 },
      ],
    ],
  ])('rejects %s whose value per 1,000 points overflows', (_label, tiers) => {
    expect(() =>
      parseExperiencesPayload({ experiences: [offer({ redeemValues: tiers })] })
    ).toThrow(FINITE_VALUE_ERROR);
  });

  const malformedBodies: [string, unknown][] = [
    ['null body', null],
    ['missing experiences', {}],
    ['non-array experiences', { experiences: {} }],
    ['error body', { error: 'Experiences are temporarily unavailable.' }],
  ];
  it.each(malformedBodies)('rejects %s', (_label, body) => {
    expect(() => parseExperiencesPayload(body)).toThrow(
      MalformedExperiencesError
    );
  });

  const malformedOffers: [string, unknown][] = [
    ['a null entry', null],
    ['an empty id', { ...offer(), id: '' }],
    ['a whitespace name', { ...offer(), name: '   ' }],
    ['a missing description', { ...offer(), description: undefined }],
    ['a numeric category', { ...offer(), category: 3 }],
    ['a missing earnMultiplier', { ...offer(), earnMultiplier: undefined }],
    ['a null link', { ...offer(), link: null }],
    ['an impossible expiry', offer({ expiresAt: '2026-02-30' })],
    ['an unpadded expiry', offer({ expiresAt: '2026-2-3' })],
    ['an expiry timestamp', offer({ expiresAt: '2026-10-11T00:00:00Z' })],
    ['a free-text submittedAt', offer({ submittedAt: 'yesterday' })],
    [
      'an impossible submittedAt',
      offer({ submittedAt: '2026-02-30T10:00:00Z' }),
    ],
    ['a non-community source', { ...offer(), source: 'official' }],
    ['zero points per pound', offer({ earnPointsPerPound: 0 })],
    ['string points per pound', { ...offer(), earnPointsPerPound: '25' }],
    [
      'infinite points per pound',
      offer({ earnPointsPerPound: Number.POSITIVE_INFINITY }),
    ],
    ['no redemptions', offer({ redeemValues: [] })],
    [
      'non-array redemptions',
      { ...offer(), redeemValues: { points: 1, value: 1 } },
    ],
    [
      'zero redemption points',
      offer({ redeemValues: [{ points: 0, value: 5 }] }),
    ],
    [
      'NaN redemption points',
      offer({ redeemValues: [{ points: Number.NaN, value: 5 }] }),
    ],
    [
      'string redemption points',
      { ...offer(), redeemValues: [{ points: '500', value: 5 }] },
    ],
    [
      'a negative redemption value',
      offer({ redeemValues: [{ points: 500, value: -1 }] }),
    ],
    [
      'a missing redemption value',
      { ...offer(), redeemValues: [{ points: 500 }] },
    ],
    [
      'a bad later redemption',
      offer({
        redeemValues: [
          { points: 500, value: 5 },
          { points: -1, value: 5 },
        ],
      }),
    ],
  ];
  it.each(malformedOffers)(
    'rejects the whole payload for %s',
    (_label, bad) => {
      expect(() =>
        parseExperiencesPayload({ experiences: [offer({ id: 'good' }), bad] })
      ).toThrow(MalformedExperiencesError);
    }
  );

  it('rejects duplicate ids', () => {
    expect(() =>
      parseExperiencesPayload({
        experiences: [offer(), offer({ name: 'Other' })],
      })
    ).toThrow('"offers/2099/a.json" is duplicated');
  });

  it('names the offending field', () => {
    expect(() =>
      parseExperiencesPayload({
        experiences: [offer({ redeemValues: [{ points: 0, value: 1 }] })],
      })
    ).toThrow('experiences[0].redeemValues[0].points');
  });
});

describe('selectVisibleExperiences', () => {
  it('keeps offers through their expiry day in Europe/London', () => {
    const offers = [
      offer({ id: 'a', expiresAt: '2026-10-11' }),
      offer({ id: 'b', expiresAt: '2026-10-12' }),
    ];
    // 23:30 UTC is already 12 October in London during BST.
    const ids = (at: string) =>
      selectVisibleExperiences(offers, null, new Date(at)).map((o) => o.id);
    expect(ids('2026-10-11T22:59:00Z')).toEqual(['a', 'b']);
    expect(ids('2026-10-11T23:30:00Z')).toEqual(['b']);
    // In GMT, 23:30 UTC is still the same London day.
    expect(
      selectVisibleExperiences(
        [offer({ expiresAt: '2026-12-31' })],
        null,
        new Date('2026-12-31T23:30:00Z')
      )
    ).toHaveLength(1);
  });

  const mixed = [
    offer({ id: 'shop', category: 'Shopping' }),
    offer({ id: 'dine', category: 'dining' }),
    offer({ id: 'event', category: 'Events' }),
  ];
  const now = new Date('2026-10-11T12:00:00Z');
  it.each([
    [null, ['shop', 'dine', 'event']],
    ['dining', ['dine']],
    ['Shopping', ['shop']],
    ['other', ['event']],
  ])('filters category %s case-insensitively', (category, expected) => {
    expect(
      selectVisibleExperiences(mixed, category, now).map((o) => o.id)
    ).toEqual(expected);
  });

  it('orders by value per 1,000 points and keeps API order for ties', () => {
    const offers = [
      offer({ id: 'low', redeemValues: [{ points: 1000, value: 2 }] }),
      offer({ id: 'tie-1', redeemValues: [{ points: 1000, value: 5 }] }),
      offer({ id: 'high', redeemValues: [{ points: 1000, value: 9 }] }),
      offer({ id: 'tie-2', redeemValues: [{ points: 2000, value: 10 }] }),
      offer({ id: 'free', redeemValues: [{ points: 1000, value: 0 }] }),
    ];
    expect(
      selectVisibleExperiences(offers, null, now).map((o) => o.id)
    ).toEqual(['high', 'tie-1', 'tie-2', 'low', 'free']);
  });

  it('does not mutate the input', () => {
    const offers = [
      offer({ id: 'a', redeemValues: [{ points: 1000, value: 1 }] }),
      offer({ id: 'b', redeemValues: [{ points: 1000, value: 2 }] }),
    ];
    selectVisibleExperiences(offers, null, now);
    expect(offers.map((o) => o.id)).toEqual(['a', 'b']);
  });
});
