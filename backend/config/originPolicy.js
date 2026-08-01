const DEFAULT_ALLOWED_METHODS = Object.freeze([
  'GET',
  'POST',
  'PUT',
  'DELETE',
  'PATCH',
  'OPTIONS',
]);

const DEFAULT_ALLOWED_HEADERS = Object.freeze([
  'Content-Type',
  'Authorization',
  'ngrok-skip-browser-warning',
]);

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const normalizeOrigin = (value) => {
  const raw = String(value || '').trim();
  if (!raw || raw === 'null') {
    return null;
  }

  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
};

const normalizeWildcardRule = (value) => {
  const raw = String(value || '').trim();
  if (!raw) {
    return null;
  }

  return raw.replace(/\/+$/u, '');
};

const parseOriginRules = (csv) =>
  String(csv || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

const mergeHeaderNames = (...lists) => {
  const seen = new Set();
  const merged = [];

  lists.flat().forEach((header) => {
    const normalized = String(header || '').trim();
    if (!normalized) {
      return;
    }

    const key = normalized.toLowerCase();
    if (seen.has(key)) {
      return;
    }

    seen.add(key);
    merged.push(normalized);
  });

  return merged;
};

const parseRequestedHeaders = (headerValue) =>
  String(headerValue || '')
    .split(',')
    .map((header) => header.trim())
    .filter(Boolean);

const createOriginPolicy = (env = process.env) => {
  const exactAllowedOrigins = new Set();
  const wildcardAllowedOriginPatterns = [];

  for (const rule of parseOriginRules(env.ALLOWED_ORIGINS)) {
    if (rule.includes('*')) {
      const normalizedRule = normalizeWildcardRule(rule);
      if (!normalizedRule) {
        continue;
      }

      wildcardAllowedOriginPatterns.push(
        new RegExp(`^${escapeRegex(normalizedRule).replace(/\\\*/g, '.*')}$`, 'i'),
      );
      continue;
    }

    const normalized = normalizeOrigin(rule);
    if (normalized) {
      exactAllowedOrigins.add(normalized);
    }
  }

  if (env.FRONTEND_URL) {
    const normalized = normalizeOrigin(env.FRONTEND_URL);
    if (normalized) {
      exactAllowedOrigins.add(normalized);
    }
  }

  if (env.VERCEL_URL) {
    const normalized = normalizeOrigin(`https://${String(env.VERCEL_URL).trim()}`);
    if (normalized) {
      exactAllowedOrigins.add(normalized);
    }
  }

  if (env.ALLOW_VERCEL_PREVIEWS === 'true') {
    wildcardAllowedOriginPatterns.push(/^https:\/\/[a-z0-9-]+\.vercel\.app$/i);
  }

  if (env.NODE_ENV !== 'production') {
    [
      'http://localhost:3000',
      'http://localhost:5173',
      'http://localhost:8080',
      'http://127.0.0.1:5173',
      'http://127.0.0.1:8080',
    ].forEach((origin) => exactAllowedOrigins.add(origin));
  }

  const isAllowedOrigin = (origin) => {
    const normalizedOrigin = normalizeOrigin(origin);
    if (!normalizedOrigin) {
      return false;
    }

    if (exactAllowedOrigins.has(normalizedOrigin)) {
      return true;
    }

    return wildcardAllowedOriginPatterns.some((pattern) => pattern.test(normalizedOrigin));
  };

  return {
    exactAllowedOrigins,
    wildcardAllowedOriginPatterns,
    isAllowedOrigin,
  };
};

const buildCorsOptions = ({ origin, requestHeaders, originPolicy }) => {
  const requestOrigin = normalizeOrigin(origin);
  const baseOptions = {
    credentials: true,
    methods: [...DEFAULT_ALLOWED_METHODS],
    allowedHeaders: mergeHeaderNames(
      DEFAULT_ALLOWED_HEADERS,
      parseRequestedHeaders(requestHeaders),
    ),
  };

  if (!requestOrigin) {
    return {
      ...baseOptions,
      origin: false,
    };
  }

  if (!originPolicy.isAllowedOrigin(requestOrigin)) {
    return null;
  }

  return {
    ...baseOptions,
    origin: requestOrigin,
  };
};

module.exports = {
  DEFAULT_ALLOWED_HEADERS,
  DEFAULT_ALLOWED_METHODS,
  buildCorsOptions,
  createOriginPolicy,
  normalizeOrigin,
  parseOriginRules,
};
