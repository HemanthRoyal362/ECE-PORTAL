const HAS_EXPLICIT_TIMEZONE_REGEX = /(?:[zZ]|[+-]\d{2}:\d{2})$/;
const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function parseDatabaseTimestamp(value) {
  if (!value) {
    return null;
  }

  if (value instanceof Date) {
    return new Date(value.getTime());
  }

  if (typeof value === 'number') {
    return new Date(value);
  }

  const normalized = String(value).trim();
  if (!normalized) {
    return null;
  }

  if (DATE_ONLY_REGEX.test(normalized)) {
    return new Date(`${normalized}T00:00:00.000Z`);
  }

  if (HAS_EXPLICIT_TIMEZONE_REGEX.test(normalized)) {
    return new Date(normalized);
  }

  return new Date(normalized.replace(' ', 'T') + 'Z');
}

function toUtcISOString(value) {
  const parsed = parseDatabaseTimestamp(value);
  if (!parsed || Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed.toISOString();
}

module.exports = {
  parseDatabaseTimestamp,
  toUtcISOString,
};
