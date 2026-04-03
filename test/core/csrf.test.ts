import { CsrfCore } from '../../src/core/csrf';
import { CsrfForbiddenError } from '../../src/core/errors';

describe('CsrfCore (Framework Agnostic)', () => {
  it('should generate a token of correct length', () => {
    const core = new CsrfCore();
    const token = core.generateToken();
    // 24 bytes => 48 hex characters
    expect(token.length).toBe(48);
  });

  it('should verify matching tokens exactly', () => {
    const core = new CsrfCore();
    const token = core.generateToken();
    expect(core.verifyToken(token, token)).toBe(true);
  });

  it('should reject non-matching tokens', () => {
    const core = new CsrfCore();
    const token1 = core.generateToken();
    const token2 = core.generateToken();
    expect(core.verifyToken(token1, token2)).toBe(false);
  });

  it('should reject if any token is missing', () => {
    const core = new CsrfCore();
    const token = core.generateToken();
    expect(core.verifyToken(undefined, token)).toBe(false);
    expect(core.verifyToken(token, undefined)).toBe(false);
    expect(core.verifyToken(undefined, undefined)).toBe(false);
  });

  it('should create an instance of CsrfForbiddenError', () => {
    const core = new CsrfCore();
    const error = core.createError();
    expect(error).toBeInstanceOf(CsrfForbiddenError);
    expect(error.status).toBe(403);
    expect(error.message).toBe("Invalid CSRF token");
  });

  it('should allow overriding tokenLength via options', () => {
    const core = new CsrfCore({ tokenLength: 16 });
    const token = core.generateToken();
    // 16 bytes = 32 hex chars
    expect(token.length).toBe(32);
  });
});
