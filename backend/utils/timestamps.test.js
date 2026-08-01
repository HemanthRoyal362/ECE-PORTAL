const { toUtcISOString } = require('./timestamps');

describe('toUtcISOString', () => {
  test('treats database timestamps without timezone as UTC', () => {
    expect(toUtcISOString('2026-03-18 12:00:00')).toBe('2026-03-18T12:00:00.000Z');
  });

  test('preserves explicitly zoned ISO timestamps', () => {
    expect(toUtcISOString('2026-03-18T12:00:00.000Z')).toBe('2026-03-18T12:00:00.000Z');
  });
});
