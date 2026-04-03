import express, { Request, Response, NextFunction } from 'express';
import request from 'supertest';
import cookieParser from 'cookie-parser';
import { expressCsrf } from '../../src/adapters/express';

describe('Express Adapter', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use(cookieParser());
    
    // Inject adapter
    const { csrfMiddleware, verifyCsrfToken, regenerateCsrfToken } = expressCsrf();
    app.use(csrfMiddleware);

    // Endpoints mock
    app.get('/form', (req: Request, res: Response) => {
      res.json({ csrfToken: req.csrfToken, localToken: res.locals.csrfToken });
    });

    app.post('/submit', verifyCsrfToken, (req: Request, res: Response) => {
      res.json({ success: true });
    });

    app.post('/rotate', regenerateCsrfToken, (req: Request, res: Response) => {
      res.json({ token: req.csrfToken, localToken: res.locals.csrfToken });
    });

    // Error handler catch
    app.use((err: any, req: Request, res: Response, next: NextFunction) => {
      res.status(err.status || 500).json({ error: err.message });
    });
  });

  it('should set csrf token cookie and expose it in req and locals', async () => {
    const response = await request(app).get('/form');
    expect(response.status).toBe(200);
    expect(response.body.csrfToken).toBeDefined();
    expect(response.body.localToken).toBeDefined();
    expect(response.body.csrfToken).toBe(response.body.localToken);
    
    // Should have cookie headers
    const cookies = response.headers['set-cookie'];
    expect(cookies[0]).toMatch(/csrfToken=[^;]+/);
    expect(cookies[0]).toContain('HttpOnly');
  });

  it('should reuse existing token from cookie', async () => {
    const response1 = await request(app).get('/form');
    const cookies = response1.headers['set-cookie'];
    const csrfToken = response1.body.csrfToken;

    const response2 = await request(app)
      .get('/form')
      .set('Cookie', cookies);
    
    expect(response2.body.csrfToken).toBe(csrfToken);
  });

  it('should allow POST request with valid token in body "_csrf"', async () => {
    const resForm = await request(app).get('/form');
    const cookies = resForm.headers['set-cookie'];
    const csrfToken = resForm.body.csrfToken;

    const resSubmit = await request(app)
      .post('/submit')
      .set('Cookie', cookies)
      .send({ _csrf: csrfToken });
    
    expect(resSubmit.status).toBe(200);
    expect(resSubmit.body.success).toBe(true);
  });

  it('should allow POST request with valid token in header "x-csrf-token"', async () => {
    const resForm = await request(app).get('/form');
    const cookies = resForm.headers['set-cookie'];
    const csrfToken = resForm.body.csrfToken;

    const resSubmit = await request(app)
      .post('/submit')
      .set('Cookie', cookies)
      .set('x-csrf-token', csrfToken);
    
    expect(resSubmit.status).toBe(200);
    expect(resSubmit.body.success).toBe(true);
  });

  it('should reject POST request with invalid token', async () => {
    const resForm = await request(app).get('/form');
    const cookies = resForm.headers['set-cookie'];

    const resSubmit = await request(app)
      .post('/submit')
      .set('Cookie', cookies)
      .send({ _csrf: 'fake-invalid-token' });
    
    expect(resSubmit.status).toBe(403);
    expect(resSubmit.body.error).toBe('Invalid CSRF token');
  });

  it('should regenerate token when rotate middleware is provoked', async () => {
    const resForm = await request(app).get('/form');
    const cookies = resForm.headers['set-cookie'];
    const oldToken = resForm.body.csrfToken;

    const resRotate = await request(app)
      .post('/rotate')
      .set('Cookie', cookies);
    
    expect(resRotate.status).toBe(200);
    const newToken = resRotate.body.token;
    expect(newToken).toBeDefined();
    expect(newToken).not.toBe(oldToken);
    
    const newCookies = resRotate.headers['set-cookie'];
    expect(newCookies[0]).toMatch(/csrfToken=[^;]+/);
  });
});
