/**
 * Server-side HTML sanitization for user-generated content.
 * Strips all HTML tags to prevent stored XSS.
 */

const HTML_TAG_RE = /<\/?[^>]+(>|$)/g;
const SCRIPT_RE = /javascript\s*:/gi;
const EVENT_HANDLER_RE = /\bon\w+\s*=/gi;

function sanitizeContent(input) {
  if (!input || typeof input !== 'string') return input;
  return input
    .replace(HTML_TAG_RE, '')
    .replace(SCRIPT_RE, '')
    .replace(EVENT_HANDLER_RE, '')
    .trim();
}

module.exports = { sanitizeContent };
