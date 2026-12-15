/**
 * Rules ported from pii-airlock's recognizers.py (review Phase 2, item 8a): national
 * IDs with their checksum, secret formats, and secrets under a key that says so.
 * Fake or published example values only.
 */
import { describe, it, expect } from 'bun:test';
import { detectRegex } from '../../lib/detection/regex';

const found = (text: string, type: string) =>
  detectRegex(text).filter((d) => d.entityType === type).map((d) => d.value);

describe('national IDs: the checksum decides', () => {
  it.each([
    ['IT_FISCAL_CODE', 'Il codice fiscale è RSSMRA85T10A562S.', 'RSSMRA85T10A562S', 'Il codice fiscale è RSSMRA85T10A562T.'],
    ['FR_VAT_CODE', 'TVA intracommunautaire FR11123456782.', 'FR11123456782', 'TVA intracommunautaire FR12123456782.'],
    ['ES_NIF', 'El cliente, DNI 12345678Z, escribió.', '12345678Z', 'El cliente, DNI 12345678A, escribió.'],
    ['ES_NIE', 'Residente con NIE X1234567L, teléfono.', 'X1234567L', 'Residente con NIE X1234567M, teléfono.'],
    ['UK_NHS', 'Patient NHS number 401 023 2137 on file.', '401 023 2137', 'Patient NHS number 401 023 2138 on file.'],
  ])('%s', (type, valid, value, wrongCheck) => {
    expect(found(valid, type)).toEqual([value]);
    expect(found(wrongCheck, type)).toEqual([]);
  });

  it('a passport number needs the word "passport"', () => {
    expect(found('Copie du passeport n° 12AB34567 jointe.', 'FR_PASSPORT')).toEqual(['12AB34567']);
    expect(found('Reference 12AB34567 attached.', 'FR_PASSPORT')).toEqual([]);
  });

  it('an NHS-valid number needs the word NHS', () => {
    expect(found('Order 4010232137 shipped.', 'UK_NHS')).toEqual([]);
  });
});

describe('secret formats', () => {
  it.each([
    ['a Slack app token', 'Set it to xapp-1-A0FAKE0001-1234567890123-abcdef0123456789 now', 'xapp-1-A0FAKE0001-1234567890123-abcdef0123456789'],
    ['a Stripe webhook secret', 'secret is whsec_abcdefghijklmnopqrstuvwxyz012345, keep it', 'whsec_abcdefghijklmnopqrstuvwxyz012345'],
    ['an npm token', '//registry.npmjs.org/:_authToken=npm_abcdefghijklmnopqrstuvwxyz0123456789', 'npm_abcdefghijklmnopqrstuvwxyz0123456789'],
    ['a PyPI token', 'token pypi-AgEIcHlwaS5vcmcCJGFiY2RlZmFrZWZha2VmYWtlZmFrZQ from CI', 'pypi-AgEIcHlwaS5vcmcCJGFiY2RlZmFrZWZha2VmYWtlZmFrZQ'],
    ['a PGP private key block', 'key:\n-----BEGIN PGP PRIVATE KEY BLOCK-----\nlQOYBF0fake\n-----END PGP PRIVATE KEY BLOCK-----', '-----BEGIN PGP PRIVATE KEY BLOCK-----\nlQOYBF0fake\n-----END PGP PRIVATE KEY BLOCK-----'],
    ['Basic authorization', 'sent Authorization: Basic dXNlcjpwYXNzd29yZA== and got 401', 'dXNlcjpwYXNzd29yZA=='],
    ['a URL password holding @ and /', 'DATABASE_URL=postgres://app:p@ss/w0rd@db.internal:5432/app', 'p@ss/w0rd'],
  ])('%s', (_, text, value) => {
    expect(found(text, 'SECRET_KEY')).toContain(value);
  });

  it('a port and a path after the host are not a URL password', () => {
    expect(found('registry https://host:8080/npm/@scope/pkg@1.2 works', 'SECRET_KEY')).toEqual([]);
  });
});

describe('a secret under a key that says so', () => {
  it.each([
    ['a prefixed password key', 'The staging .env has DB_PASSWORD=hunter22 on line 4.', 'hunter22'],
    ['a short YAML password', 'database:\n  user: app\n  password: s3cr3t!\n  host: db', 's3cr3t!'],
    ['a generated value under a secret key', 'STRIPE_SECRET_KEY=Qw8eRt2YuI4oPa6SdF9gHj1Kl3Zx', 'Qw8eRt2YuI4oPa6SdF9gHj1Kl3Zx'],
    ['an AWS secret with slashes', 'aws_secret_access_key = wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY was old', 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY'],
    ['an Azure account key', 'AccountName=fakeacct;AccountKey=Zm9vYmFyZmFrZWtleS9mYWtla2V5K2Zha2VrZXk=;EndpointSuffix=x', 'Zm9vYmFyZmFrZWtleS9mYWtla2V5K2Zha2VrZXk='],
    ['a signature in a URL', 'https://a.blob.core.windows.net/c/r.csv?sv=2022-11-02&sp=r&sig=Zm9vYmFy2FZmFrZSUyQnNpZw3D today', 'Zm9vYmFy2FZmFrZSUyQnNpZw3D'],
    ['a glued password in a sentence', 'then set password=Tr0ub4dor&3 and retry', 'Tr0ub4dor&3'],
  ])('%s', (_, text, value) => {
    expect(found(text, 'SECRET_KEY')).toContain(value);
  });

  it.each([
    'secretName: db-credentials',
    'The secret: keep it simple.',
    'password = getPassword()',
    'password: Secret = load()',
    'password: ${DB_PASSWORD}',
    'password: ********',
    'login(user, password=pwd)',
    'api_key: your-api-key-here',
    'password: <your-password-here>',
    'DB_PASSWORD={{ db_password }}',
    'DB_PASS=changeme',
    'token_url: /oauth/token',
  ])('code, a mask or prose is not a secret: %s', (text) => {
    expect(found(text, 'SECRET_KEY')).toEqual([]);
  });
});
