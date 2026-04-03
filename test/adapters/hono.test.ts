import { Hono } from 'hono';
import { honoCsrf } from '../../src/adapters/hono';

describe('Hono Adapter', () => {
  let app: Hono;

  beforeEach(() => {
    app = new Hono();
    const { csrfMiddleware, verifyCsrfToken, regenerateCsrfToken } = honoCsrf();

    app.use('*', csrfMiddleware);

    app.get('/form', (c) => {
      const csrfToken = c.get('csrfToken');
      return c.json({ csrfToken });
    });

    app.post('/submit', verifyCsrfToken, (c) => {
      return c.json({ success: true });
    });

    app.post('/rotate', regenerateCsrfToken, (c) => {
      const token = c.get('csrfToken');
      return c.json({ token });
    });
  });

  it('should set csrf token cookie and expose it in context', async () => {
    const res = await app.request('/form');
    expect(res.status).toBe(200);
    
    const body = await res.json();
    expect(body.csrfToken).toBeDefined();

    const cookieHeader = res.headers.get('set-cookie');
    expect(cookieHeader).toBeDefined();
    expect(cookieHeader).toMatch(/csrfToken=[^;]+/);
    expect(cookieHeader).toContain('HttpOnly');
  });

  it('should reuse existing token from cookie', async () => {
    const res1 = await app.request('/form');
    const cookieHeader = res1.headers.get('set-cookie') as string;
    const body1 = await res1.json();

    const res2 = await app.request('/form', {
      headers: { Cookie: cookieHeader }
    });
    const body2 = await res2.json();

    expect(body2.csrfToken).toBe(body1.csrfToken);
  });

  it('should allow POST request with valid token in body "_csrf"', async () => {
    const resForm = await app.request('/form');
    const cookieHeader = resForm.headers.get('set-cookie') as string;
    const { csrfToken } = await resForm.json();

    const resSubmit = await app.request('/submit', {
      method: 'POST',
      headers: {
        'Cookie': cookieHeader,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ _csrf: csrfToken })
    });
    
    expect(resSubmit.status).toBe(200);
    const result = await resSubmit.json();
    expect(result.success).toBe(true);
  });

  it('should allow POST request with valid token in header "x-csrf-token"', async () => {
    const resForm = await app.request('/form');
    const cookieHeader = resForm.headers.get('set-cookie') as string;
    const { csrfToken } = await resForm.json();

    const resSubmit = await app.request('/submit', {
      method: 'POST',
      headers: {
        'Cookie': cookieHeader,
        'x-csrf-token': csrfToken
      }
    });

    expect(resSubmit.status).toBe(200);
    const result = await resSubmit.json();
    expect(result.success).toBe(true);
  });

  it('should reject POST request with invalid token', async () => {
    const resForm = await app.request('/form');
    const cookieHeader = resForm.headers.get('set-cookie') as string;

    const resSubmit = await app.request('/submit', {
      method: 'POST',
      headers: {
        'Cookie': cookieHeader,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ _csrf: 'fake-invalid-token' })
    });

    expect(resSubmit.status).toBe(403);
    const result = await resSubmit.json();
    expect(result.error).toBe('Invalid CSRF token');
  });

  it('should regenerate token when rotate middleware is provoked', async () => {
    const resForm = await app.request('/form');
    const cookieHeader = resForm.headers.get('set-cookie') as string;
    const { csrfToken: oldToken } = await resForm.json();

    const resRotate = await app.request('/rotate', {
      method: 'POST',
      headers: {
        'Cookie': cookieHeader
      }
    });

    expect(resRotate.status).toBe(200);
    const body = await resRotate.json();
    const newToken = body.token;

    expect(newToken).toBeDefined();
    expect(newToken).not.toBe(oldToken);

    const newCookieHeader = resRotate.headers.get('set-cookie') as string;
    expect(newCookieHeader).toMatch(/csrfToken=[^;]+/);
  });
});
