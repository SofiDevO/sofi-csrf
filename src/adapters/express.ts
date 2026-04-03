import { Request, Response, NextFunction, RequestHandler } from 'express';
import { CsrfCore } from '../core/csrf';
import { CsrfOptions } from '../core/options';

declare global {
  namespace Express {
    export interface Request {
      csrfToken?: string;
    }
  }
}

/**
 * Creates an Express compatibility adapter for the CSRF core.
 * Provides middlewares to inject tokens, verify them, and rotate them on demand.
 * 
 * @param options - Optional configuration extending defaults.
 * @returns Three RequestHandlers: csrfMiddleware, verifyCsrfToken, and regenerateCsrfToken.
 * 
 * @example
 * ```typescript
 * import express from 'express';
 * import { expressCsrf } from 'sofi-csrf';
 * 
 * const app = express();
 * const { csrfMiddleware, verifyCsrfToken } = expressCsrf();
 * 
 * app.use(csrfMiddleware);
 * app.post('/data', verifyCsrfToken, (req, res) => res.send('OK'));
 * ```
 */
export function expressCsrf(options?: Partial<CsrfOptions>) {
  const core = new CsrfCore(options);

  /**
   * Middleware that injects a valid token into cookies, request, and locals.
   */
  const csrfMiddleware: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
    const { cookieName, cookieOptions } = core.getOptions();
    
    if (!req.cookies || !req.cookies[cookieName]) {
      const newToken = core.generateToken();
      res.cookie(cookieName, newToken, cookieOptions);
      req.csrfToken = newToken;
    } else {
      req.csrfToken = req.cookies[cookieName];
    }
    
    res.locals.csrfToken = req.csrfToken;
    next();
  };

  /**
   * Middleware that prevents unauthorized modifications.
   * Only validates data-modifying HTTP methods (POST, PUT, DELETE, PATCH).
   */
  const verifyCsrfToken: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
    if (!["POST", "PUT", "DELETE", "PATCH"].includes(req.method)) {
      return next();
    }

    const { cookieName } = core.getOptions();
    const cookieToken = req.cookies ? req.cookies[cookieName] : undefined;
    const bodyToken = req.body?._csrf || req.headers["x-csrf-token"];

    if (!core.verifyToken(cookieToken, bodyToken)) {
      return next(core.createError());
    }

    next();
  };

  /**
   * Middleware that rotates the token immediately after sensitive operations.
   */
  const regenerateCsrfToken: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
    if (!["POST", "PUT", "DELETE", "PATCH"].includes(req.method)) {
      return next();
    }

    const { cookieName, cookieOptions } = core.getOptions();
    const newToken = core.generateToken();
    
    res.cookie(cookieName, newToken, cookieOptions);
    req.csrfToken = newToken;
    res.locals.csrfToken = newToken;
    
    next();
  };

  return {
    csrfMiddleware,
    verifyCsrfToken,
    regenerateCsrfToken
  };
}
