import type { Context, Next } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { CsrfCore } from '../core/csrf';
import { CsrfOptions } from '../core/options';

declare module 'hono' {
  interface ContextVariableMap {
    csrfToken: string;
  }
}

/**
 * Creates a Hono compatibility adapter for the CSRF core.
 * Provides middlewares to inject tokens, verify them, and rotate them on demand.
 * 
 * @param options - Optional configuration extending defaults.
 * @returns Three RequestHandlers: csrfMiddleware, verifyCsrfToken, and regenerateCsrfToken.
 * 
 * @example
 * ```typescript
 * import { Hono } from 'hono';
 * import { honoCsrf } from 'sofi-csrf';
 * 
 * const app = new Hono();
 * const { csrfMiddleware, verifyCsrfToken } = honoCsrf();
 * 
 * app.use('*', csrfMiddleware);
 * app.post('/data', verifyCsrfToken, (c) => c.text('OK'));
 * ```
 */
export function honoCsrf(options?: Partial<CsrfOptions>) {
  const core = new CsrfCore(options);

  /**
   * Middleware that injects a valid token into cookies and Hono Context variables.
   * Exposes token in `c.get('csrfToken')`.
   */
  const csrfMiddleware = async (c: Context, next: Next) => {
    const { cookieName, cookieOptions } = core.getOptions();
    
    let token = getCookie(c, cookieName);

    if (!token) {
      token = core.generateToken();
      // En hono, maxAge es en segundos si no me equivoco, pero respetaremos la interfaz original (milisegundos) o ajustaremos.
      // Hono setCookie takes maxAge strictly as number (in seconds generally as per standard).
      // Express maxAge is MS. Let's make it compatible.
      const honoCookieOpts = { ...cookieOptions, maxAge: Math.floor(cookieOptions.maxAge / 1000) };
      setCookie(c, cookieName, token, honoCookieOpts);
    }
    
    // Almacenar variable en el request context
    c.set('csrfToken', token);
    await next();
  };

  /**
   * Middleware that prevents unauthorized modifications.
   * Only validates data-modifying HTTP methods (POST, PUT, DELETE, PATCH).
   */
  const verifyCsrfToken = async (c: Context, next: Next) => {
    if (!["POST", "PUT", "DELETE", "PATCH"].includes(c.req.method)) {
      return await next();
    }

    const { cookieName } = core.getOptions();
    const cookieToken = getCookie(c, cookieName);

    let bodyToken: string | undefined = undefined;
    
    // 1. Header lookup (Safest)
    bodyToken = c.req.header('x-csrf-token');

    // 2. Body lookup via cloning to prevent destructive reading
    if (!bodyToken) {
        const contentType = c.req.header('content-type') || '';
        try {
            if (contentType.includes('application/json')) {
                const cloned = c.req.raw.clone();
                const data = await cloned.json();
                bodyToken = data._csrf;
            } else if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
                const cloned = c.req.raw.clone();
                const formData = await cloned.formData();
                bodyToken = formData.get('_csrf')?.toString();
            }
        } catch {
            // Ignore parse errors, bodyToken will remain undefined
        }
    }

    if (!core.verifyToken(cookieToken, bodyToken)) {
      const error = core.createError();
      return c.json({ error: error.message }, error.status as any);
    }

    await next();
  };

  /**
   * Middleware that rotates the token immediately after sensitive operations.
   */
  const regenerateCsrfToken = async (c: Context, next: Next) => {
    if (!["POST", "PUT", "DELETE", "PATCH"].includes(c.req.method)) {
      return await next();
    }

    const { cookieName, cookieOptions } = core.getOptions();
    const honoCookieOpts = { ...cookieOptions, maxAge: Math.floor(cookieOptions.maxAge / 1000) };
    const newToken = core.generateToken();
    
    setCookie(c, cookieName, newToken, honoCookieOpts);
    c.set('csrfToken', newToken);
    
    await next();
  };

  return {
    csrfMiddleware,
    verifyCsrfToken,
    regenerateCsrfToken
  };
}
