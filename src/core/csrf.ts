import crypto from 'crypto';
import { CsrfOptions, defaultOptions } from './options';
import { CsrfForbiddenError } from './errors';

/**
 * Core CSRF Token generator and validator.
 * Framework-agnostic implementation handling secure cryptographic operations.
 * 
 * @example
 * ```typescript
 * const core = new CsrfCore({ tokenLength: 32 });
 * const token = core.generateToken();
 * const isValid = core.verifyToken(token, 'user-provided-token');
 * ```
 */
export class CsrfCore {
  private options: CsrfOptions;

  /**
   * Initializes the CSRF Core engine.
   * 
   * @param options - Optional configuration overriding default properties.
   */
  constructor(options?: Partial<CsrfOptions>) {
    this.options = {
      ...defaultOptions,
      ...options,
      cookieOptions: {
        ...defaultOptions.cookieOptions,
        ...(options?.cookieOptions || {}),
      }
    };
  }

  /**
   * Retrieves the current configuration options.
   * 
   * @returns Current CSRF options.
   */
  public getOptions(): CsrfOptions {
    return this.options;
  }

  /**
   * Generates a new secure random token.
   * 
   * @returns A secure hexadecimal string token.
   */
  public generateToken(): string {
    return crypto.randomBytes(this.options.tokenLength).toString('hex');
  }

  /**
   * Validates if the token stored in the cookie matches the token sent in the request.
   * Uses timing-safe equality to prevent timing attacks.
   * 
   * @param cookieToken - The token retrieved from the trusted HTTP cookie.
   * @param bodyOrHeaderToken - The token sent by the client via body or headers.
   * @returns `true` if both tokens match and exist, `false` otherwise.
   */
  public verifyToken(cookieToken?: string, bodyOrHeaderToken?: string): boolean {
    if (!cookieToken || !bodyOrHeaderToken) {
      return false;
    }
    
    try {
      const buffer1 = Buffer.from(cookieToken, 'hex');
      const buffer2 = Buffer.from(bodyOrHeaderToken, 'hex');
      
      if (buffer1.length !== buffer2.length) {
         return false;
      }
      return crypto.timingSafeEqual(buffer1, buffer2);
    } catch {
       return cookieToken === bodyOrHeaderToken;
    }
  }

  /**
   * Creates an instance of the configured CSRF validation error.
   * 
   * @returns A CsrfForbiddenError indicating a forbidden action.
   */
  public createError(): CsrfForbiddenError {
    return new CsrfForbiddenError();
  }
}
