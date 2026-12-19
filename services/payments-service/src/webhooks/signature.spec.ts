import { sign, verifySignature } from './signature';

const body = Buffer.from('{"id":"p1:capture","type":"deposit.captured"}');

describe('webhook signature', () => {
  it('accepts a correct signature', () => expect(verifySignature('secret', sign('secret', body), body)).toBe(true));
  it('rejects a changed body', () => expect(verifySignature('secret', sign('secret', body), Buffer.from('{"id":"x"}'))).toBe(false));
  it('rejects a wrong secret', () => expect(verifySignature('other', sign('secret', body), body)).toBe(false));
  it('rejects a missing, short or non-hex header', () => {
    expect(verifySignature('secret', undefined, body)).toBe(false);
    expect(verifySignature('secret', 'abc', body)).toBe(false);
    expect(verifySignature('secret', 'z'.repeat(64), body)).toBe(false);
  });
  it('rejects a missing raw body or secret', () => {
    expect(verifySignature('secret', sign('secret', body), undefined)).toBe(false);
    expect(verifySignature('', sign('', body), body)).toBe(false);
  });
});
