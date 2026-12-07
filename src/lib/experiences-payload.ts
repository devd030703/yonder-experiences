import type { RedeemValue } from './experiences';
import { type CommunityExperience, londonDate } from './parse-screenshot';
import { calculateValue } from './utils';

export class MalformedExperiencesError extends Error {
  constructor(detail: string) {
    super(`Malformed experiences payload: ${detail}`);
    this.name = 'MalformedExperiencesError';
  }
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATE_TIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;

type Fields = Record<string, unknown>;

function isRecord(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCalendarDate(value: string) {
  const match = ISO_DATE.exec(value);
  if (!match) {
    return false;
  }
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function text(item: Fields, key: string, path: string) {
  const value = item[key];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new MalformedExperiencesError(
      `${path}.${key} must be a non-empty string`
    );
  }
  return value;
}

// Fields the store legitimately writes as '' (unknown multiplier, no link) and
// the admin correction route accepts as '' (an empty description, trimmed).
function optionalText(item: Fields, key: string, path: string) {
  const value = item[key];
  if (typeof value !== 'string') {
    throw new MalformedExperiencesError(`${path}.${key} must be a string`);
  }
  return value;
}

function redeemValue(value: unknown, path: string): RedeemValue {
  if (!isRecord(value)) {
    throw new MalformedExperiencesError(`${path} must be an object`);
  }
  const { points, value: pounds } = value;
  if (typeof points !== 'number' || !Number.isFinite(points) || points <= 0) {
    throw new MalformedExperiencesError(
      `${path}.points must be a positive finite number`
    );
  }
  if (typeof pounds !== 'number' || !Number.isFinite(pounds) || pounds < 0) {
    throw new MalformedExperiencesError(
      `${path}.value must be a non-negative finite number`
    );
  }
  return { points, value: pounds };
}

function experience(value: unknown, path: string): CommunityExperience {
  if (!isRecord(value)) {
    throw new MalformedExperiencesError(`${path} must be an object`);
  }
  const expiresAt = text(value, 'expiresAt', path);
  if (!isCalendarDate(expiresAt)) {
    throw new MalformedExperiencesError(
      `${path}.expiresAt must be a real YYYY-MM-DD date`
    );
  }
  const submittedAt = text(value, 'submittedAt', path);
  if (
    !(
      ISO_DATE_TIME.test(submittedAt) &&
      isCalendarDate(submittedAt.slice(0, 10))
    ) ||
    Number.isNaN(Date.parse(submittedAt))
  ) {
    throw new MalformedExperiencesError(
      `${path}.submittedAt must be a real ISO timestamp`
    );
  }
  if (value.source !== 'community') {
    throw new MalformedExperiencesError(`${path}.source must be "community"`);
  }
  const { earnPointsPerPound, redeemValues } = value;
  if (
    typeof earnPointsPerPound !== 'number' ||
    !Number.isFinite(earnPointsPerPound) ||
    earnPointsPerPound <= 0
  ) {
    throw new MalformedExperiencesError(
      `${path}.earnPointsPerPound must be a positive finite number`
    );
  }
  if (!Array.isArray(redeemValues) || redeemValues.length === 0) {
    throw new MalformedExperiencesError(
      `${path}.redeemValues must be a non-empty array`
    );
  }
  const parsed: CommunityExperience = {
    id: text(value, 'id', path),
    name: text(value, 'name', path),
    description: optionalText(value, 'description', path),
    category: text(value, 'category', path),
    earnMultiplier: optionalText(value, 'earnMultiplier', path),
    link: optionalText(value, 'link', path),
    earnPointsPerPound,
    redeemValues: redeemValues.map((entry, index) =>
      redeemValue(entry, `${path}.redeemValues[${index}]`)
    ),
    expiresAt,
    submittedAt,
    source: 'community',
  };
  // Every tier must give a finite value per 1,000 points (a tiny point cost
  // can overflow), because cards, the chart and sorting all display it.
  parsed.redeemValues.forEach((tier, index) => {
    if (!Number.isFinite(calculateValue({ ...parsed, redeemValues: [tier] }))) {
      throw new MalformedExperiencesError(
        `${path}.redeemValues[${index}] must give a finite value per 1,000 points`
      );
    }
  });
  return parsed;
}

/**
 * Validates the GET /api/experiences body. Any malformed entry rejects the
 * whole payload so callers never render partially trusted data.
 */
export function parseExperiencesPayload(data: unknown): CommunityExperience[] {
  if (!(isRecord(data) && Array.isArray(data.experiences))) {
    throw new MalformedExperiencesError('experiences must be an array');
  }
  const ids = new Set<string>();
  return data.experiences.map((entry, index) => {
    const parsed = experience(entry, `experiences[${index}]`);
    if (ids.has(parsed.id)) {
      throw new MalformedExperiencesError(
        `experiences[${index}].id "${parsed.id}" is duplicated`
      );
    }
    ids.add(parsed.id);
    return parsed;
  });
}

/**
 * Hides offers that expired before today in Europe/London (the expiry day
 * itself stays visible), applies the category filter and orders by value
 * per 1,000 points. The sort is stable, so ties keep API order.
 */
export function selectVisibleExperiences(
  experiences: CommunityExperience[],
  category: string | null,
  now: Date = new Date()
) {
  const today = londonDate(now);
  return experiences
    .filter((exp) => exp.expiresAt >= today)
    .filter(
      (exp) =>
        category === null ||
        (category === 'other' &&
          exp.category.toLocaleLowerCase() !== 'dining' &&
          exp.category.toLocaleLowerCase() !== 'shopping') ||
        exp.category.toLocaleLowerCase() === category.toLocaleLowerCase()
    )
    .sort((a, b) => calculateValue(b) - calculateValue(a));
}
