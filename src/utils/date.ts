import { formatDistanceToNow, type FormatDistanceToNowOptions } from 'date-fns';

export const PORTAL_LOCALE = 'en-IN';
export const PORTAL_TIMEZONE = 'Asia/Kolkata';

export type PortalDateInput = string | number | Date;

const HAS_EXPLICIT_TIMEZONE_REGEX = /(?:[zZ]|[+-]\d{2}:\d{2})$/;
const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const buildFormatter = (
  locale: string,
  options: Intl.DateTimeFormatOptions,
) =>
  new Intl.DateTimeFormat(locale, {
    timeZone: PORTAL_TIMEZONE,
    ...options,
  });

export const parsePortalDate = (value: PortalDateInput): Date => {
  if (value instanceof Date) {
    return new Date(value.getTime());
  }

  if (typeof value === 'number') {
    return new Date(value);
  }

  const normalized = value.trim();
  if (!normalized) {
    return new Date(NaN);
  }

  if (DATE_ONLY_REGEX.test(normalized) || HAS_EXPLICIT_TIMEZONE_REGEX.test(normalized)) {
    return new Date(normalized);
  }

  return new Date(`${normalized}Z`);
};

export const isPortalDateValid = (value: PortalDateInput) =>
  !Number.isNaN(parsePortalDate(value).getTime());

const formatPortalDate = (
  value: PortalDateInput,
  formatter: (date: Date) => string,
) => {
  const parsed = parsePortalDate(value);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }

  return formatter(parsed);
};

export const formatIST = (
  date: PortalDateInput,
  options?: Intl.DateTimeFormatOptions,
  locale = PORTAL_LOCALE,
) =>
  formatPortalDate(date, (parsed) =>
    parsed.toLocaleString(locale, {
      timeZone: PORTAL_TIMEZONE,
      ...options,
    }),
  );

export const formatISTDateTime = (
  date: PortalDateInput,
  options?: Intl.DateTimeFormatOptions,
  locale = PORTAL_LOCALE,
) => formatIST(date, options, locale);

export const formatISTDate = (
  date: PortalDateInput,
  options?: Intl.DateTimeFormatOptions,
  locale = PORTAL_LOCALE,
) =>
  formatPortalDate(date, (parsed) =>
    parsed.toLocaleDateString(locale, {
      timeZone: PORTAL_TIMEZONE,
      ...options,
    }),
  );

export const formatISTTime = (
  date: PortalDateInput,
  options?: Intl.DateTimeFormatOptions,
  locale = PORTAL_LOCALE,
) =>
  formatPortalDate(date, (parsed) =>
    parsed.toLocaleTimeString(locale, {
      timeZone: PORTAL_TIMEZONE,
      ...options,
    }),
  );

const getISTPart = (
  type: Intl.DateTimeFormatPartTypes,
  options: Intl.DateTimeFormatOptions,
  locale = PORTAL_LOCALE,
) =>
  buildFormatter(locale, options)
    .formatToParts(new Date())
    .find((part) => part.type === type)?.value || '';

export const getISTHour = () =>
  Number(
    getISTPart('hour', {
      hour: '2-digit',
      hourCycle: 'h23',
    }),
  );

export const getISTMonth = () =>
  Number(
    getISTPart('month', {
      month: '2-digit',
    }),
  );

export const getISTWeekday = (
  weekday: 'long' | 'short' | 'narrow' = 'long',
  locale = PORTAL_LOCALE,
) =>
  buildFormatter(locale, { weekday }).format(new Date());

export const getISTCurrentTime = (locale = PORTAL_LOCALE) =>
  formatISTTime(
    new Date(),
    {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      hourCycle: 'h23',
    },
    locale,
  );

export const formatISTRelative = (
  value: PortalDateInput,
  options?: FormatDistanceToNowOptions,
) => {
  const parsed = parsePortalDate(value);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }

  return formatDistanceToNow(parsed, options);
};
