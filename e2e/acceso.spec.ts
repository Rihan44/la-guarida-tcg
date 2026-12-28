import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { defaultPages, newCommunity, newSnapshot } from '../app/lib/types';

const origin = 'http://127.0.0.1:3397';
const email = 'pruebas@example.invalid';
const account = { id: '98b00001-abcd-4123-9823-555500000001', email, role: 'authenticated' };
const googleUser = {
  ...account,
  email_confirmed_at: '2026-01-01T10:00:00Z',
  app_metadata: { provider: 'google', providers: ['google'] },
  user_metadata: { email_verified: true },
};
const fakeToken = 'solo-para-prueba-local';

// Usamos el formulario y el SDK reales. Todas las respuestas de identidad son sintéticas.
test.beforeEach(async ({ page }) => {
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const json = (body: object) => route.fulfill({ json: body });
    switch (url.pathname) {
      case '/': {
        const response = await route.fetch({ maxRedirects: 0 });
        const config = { mode: 'test', supabaseUrl: origin, supabaseKey: 'publica-de-prueba' };
        const script = `<script>Object.assign(window.__NUXT__.config.public,${JSON.stringify(config)})</script>`;
        const body = (await response.text()).replace('</body>', script + '</body>');
        return route.fulfill({ response, body });
      }
      case '/api/site':
        return json({
          site: { maintenance: false, pages: defaultPages(), version: 1, activities: [] },
          community: newCommunity(),
        });
      case '/api/catalog':
        return json(newSnapshot());
      case '/api/orders':
        return json([]);
      case '/auth/v1/signup':
        return json({ ...account, email_confirmed_at: null });
      case '/auth/v1/resend':
        return json({});
      case '/auth/v1/authorize':
        return route.fulfill({ contentType: 'text/html', body: '<p>Proveedor de prueba</p>' });
      case '/auth/v1/token':
        return json({
          user: googleUser,
          token_type: 'bearer',
          expires_in: 3600,
          access_token: fakeToken,
          refresh_token: 'renovacion-de-prueba',
        });
      case '/auth/v1/user':
        return json(googleUser);
      default:
        if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return route.abort();
        return route.continue();
    }
  });
});

test('El alta sin confirmar conserva el aviso, permite reenviar y no da acceso a pedidos', async ({
  page,
}) => {
  await page.clock.install();
  let orders = 0;
  page.on('request', (req) => {
    if (new URL(req.url()).pathname === '/api/orders') orders++;
  });
  await page.goto('/#cuenta');
  await page.getByRole('button', { name: 'Crear una cuenta' }).click();
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill('Prueba-Local-2026!');
  const signup = page.waitForRequest((req) => new URL(req.url()).pathname === '/auth/v1/signup');
  await page.getByRole('button', { name: 'Registrarme' }).click();
  expect((await signup).postDataJSON().email).toBe(email);
  const notice = page.getByText('Revisa tu correo', { exact: true });
  await expect(notice).toBeVisible();
  await page.clock.fastForward(65_000);
  await expect(notice).toBeVisible();
  const resend = page.waitForRequest((req) => new URL(req.url()).pathname === '/auth/v1/resend');
  await page.getByRole('button', { name: 'Reenviar confirmación' }).click();
  expect((await resend).postDataJSON()).toMatchObject({ email, type: 'signup' });
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toHaveCount(0);
  await page.goto('/#pedidos');
  await expect(page.getByRole('heading', { name: 'Mis pedidos' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Actualizar pedidos' })).toHaveCount(0);
  expect(orders).toBe(0);
});

test('Google usa PKCE y el retorno local establece la sesión de cliente', async ({ page }) => {
  await page.goto('/#cuenta');
  await page.getByRole('button', { name: 'Continuar con Google' }).click();
  await expect(page).toHaveURL((url) => url.origin === origin && url.pathname === '/auth/v1/authorize');
  const params = new URL(page.url()).searchParams;
  expect(params.get('provider')).toBe('google');
  expect(params.get('redirect_to')).toBe(origin + '/');
  expect(params.get('code_challenge_method')?.toLowerCase()).toBe('s256');
  const challenge = params.get('code_challenge');
  expect(challenge).toMatch(/^[a-zA-Z0-9_-]{43}$/);

  const token = page.waitForRequest((req) => new URL(req.url()).pathname === '/auth/v1/token');
  const orders = page.waitForRequest((req) => new URL(req.url()).pathname === '/api/orders');
  await page.goto('/?code=retorno-ficticio');
  const exchange = await token;
  expect(new URL(exchange.url()).searchParams.get('grant_type')).toBe('pkce');
  const { auth_code, code_verifier } = exchange.postDataJSON();
  expect(auth_code).toBe('retorno-ficticio');
  expect(createHash('sha256').update(code_verifier).digest('base64url')).toBe(challenge);
  expect((await orders).headers().authorization).toBe('Bearer ' + fakeToken);
  await expect(page).toHaveURL(origin + '/#cuenta');
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Administración' })).toHaveCount(0);
});
