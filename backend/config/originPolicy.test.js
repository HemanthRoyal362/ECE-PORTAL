const {
  buildCorsOptions,
  createOriginPolicy,
  normalizeOrigin,
} = require('./originPolicy');

describe('originPolicy', () => {
  it('allows the deployed RGUKT frontend origin', () => {
    const originPolicy = createOriginPolicy({
      NODE_ENV: 'production',
      ALLOWED_ORIGINS:
        'https://ece.rguktrkv.ac.in,https://*.vercel.app,https://oncogenic-incubative-britta.ngrok-free.dev',
    });

    expect(originPolicy.isAllowedOrigin('https://ece.rguktrkv.ac.in')).toBe(true);
  });

  it('normalizes exact origins with trailing slashes', () => {
    const originPolicy = createOriginPolicy({
      NODE_ENV: 'production',
      ALLOWED_ORIGINS: 'https://ece.rguktrkv.ac.in/,https://localhost:8080/',
    });

    expect(originPolicy.isAllowedOrigin('https://ece.rguktrkv.ac.in')).toBe(true);
    expect(originPolicy.isAllowedOrigin('https://localhost:8080')).toBe(true);
  });

  it('allows configured wildcard preview origins', () => {
    const originPolicy = createOriginPolicy({
      NODE_ENV: 'production',
      ALLOWED_ORIGINS: 'https://*.vercel.app',
    });

    expect(originPolicy.isAllowedOrigin('https://ece-rkv-portal.vercel.app')).toBe(true);
    expect(originPolicy.isAllowedOrigin('https://vercel.app')).toBe(false);
  });

  it('builds reflected CORS options for allowed origins and requested headers', () => {
    const originPolicy = createOriginPolicy({
      NODE_ENV: 'production',
      ALLOWED_ORIGINS: 'https://ece.rguktrkv.ac.in',
    });

    const options = buildCorsOptions({
      origin: 'https://ece.rguktrkv.ac.in',
      requestHeaders: 'authorization,content-type,x-custom-header',
      originPolicy,
    });

    expect(options).toMatchObject({
      credentials: true,
      origin: 'https://ece.rguktrkv.ac.in',
    });
    expect(options.allowedHeaders).toEqual(
      expect.arrayContaining([
        'Content-Type',
        'Authorization',
        'ngrok-skip-browser-warning',
        'x-custom-header',
      ]),
    );
  });

  it('rejects disallowed origins', () => {
    const originPolicy = createOriginPolicy({
      NODE_ENV: 'production',
      ALLOWED_ORIGINS: 'https://ece.rguktrkv.ac.in',
    });

    const options = buildCorsOptions({
      origin: 'https://malicious.example.com',
      requestHeaders: 'authorization',
      originPolicy,
    });

    expect(options).toBeNull();
  });

  it('normalizes browser origin header values', () => {
    expect(normalizeOrigin('https://ece.rguktrkv.ac.in/path?x=1')).toBe(
      'https://ece.rguktrkv.ac.in',
    );
    expect(normalizeOrigin('')).toBeNull();
    expect(normalizeOrigin('null')).toBeNull();
  });
});
