import { describe, expect, it } from 'vitest';
import { poolConfig } from '../../src/lib/db.ts';

const URL = 'postgresql://postgres.ref:secret@aws-0-eu-central-1.pooler.supabase.com:5432/postgres';
const CA = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----';

describe('poolConfig', () => {
  it('uses the address as it is when no certificate is given', () => {
    expect(poolConfig(`${URL}?sslmode=require`, undefined)).toEqual({ connectionString: `${URL}?sslmode=require` });
    expect(poolConfig(URL, '  ')).toEqual({ connectionString: URL });
  });

  it('checks the server against the given certificate, so ssl settings in the address cannot override it', () => {
    const config = poolConfig(`${URL}?sslmode=require&uselibpqcompat=true&application_name=site`, CA);
    expect(config.connectionString).toBe(`${URL}?application_name=site`);
    expect(config.ssl).toEqual({ ca: CA, rejectUnauthorized: true });
  });

  it('accepts a certificate pasted on one line with \\n between its lines', () => {
    expect(poolConfig(URL, CA.replace(/\n/g, '\\n')).ssl).toEqual({ ca: CA, rejectUnauthorized: true });
  });
});
