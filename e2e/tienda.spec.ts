import { test, expect, type Page } from '@playwright/test';
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const open = async (p: Page, hash = 'inicio') => {
  await p.goto('/#' + hash);
  await expect(p.getByText('Demo · Sin compras reales')).toBeVisible();
};
const fits = async (p: Page) =>
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
test('Portada, cartas, certificado, cupón y envío en móvil', async ({ page: p }) => {
  const errors: string[] = [];
  p.on('pageerror', (err) => errors.push(err.message));
  await open(p);
  await expect(p.locator('.hero')).toBeVisible();
  await expect(p.locator('.event-card')).toHaveCount(3);
  await fits(p);
  await button(p, 'Abrir menú').click();
  await p.getByRole('dialog').getByText('Cartas', { exact: true }).click();
  await button(p, 'Añadir Lotus Cobra').click();
  await button(p, 'Cesta, 1 artículos').click();
  await button(p, 'Sumar unidad').click();
  await p.getByText('Finalizar pedido', { exact: true }).click();
  await button(p, 'Envío').click();
  await p.getByLabel('Código de descuento').fill('GUARIDA10');
  await expect(p.getByText('Envío certificado', { exact: true })).toBeVisible();
  await expect(p.getByText(/18,55/)).toBeVisible();
  await fits(p);
  await button(p, 'Simular pago').click();
  await expect(p).toHaveURL(/#pedidos$/);
  await expect(p.getByText(/18,55/).first()).toBeVisible();
  await fits(p);
  await open(p, 'admin');
  await button(p, 'Pedidos').click();
  await p.locator('summary').first().click();
  await button(p, 'Nuevo paquete').click();
  await p.getByLabel('Transportista').fill('Correos');
  await p.getByLabel('Número de seguimiento').fill('PRUEBA12345');
  await button(p, 'Crear paquete').click();
  await button(p, 'Editar y enviar').click();
  p.once('dialog', (d) => d.accept());
  await button(p, 'Marcar como enviado').click();
  await expect(button(p, 'Confirmar entrega').first()).toBeVisible();
  await open(p, 'pedidos');
  await expect(p.getByText(/PRUEBA12345/).first()).toBeVisible();
  await fits(p);
  expect(errors).toEqual([]);
});
test('Recogida gratuita y pedido listo en tienda', async ({ page: p }) => {
  await open(p, 'tienda');
  await button(p, 'Añadir El Hobbit · 3 sobres').click();
  await button(p, 'Cesta, 1 artículos').click();
  await p.getByText('Finalizar pedido', { exact: true }).click();
  await expect(p.getByText(/0,00/)).toBeVisible();
  await button(p, 'Simular pago').click();
  await expect(p).toHaveURL(/#pedidos$/);
  await open(p, 'admin');
  await button(p, 'Pedidos').click();
  await p.locator('summary').first().click();
  await button(p, 'Nuevo paquete').click();
  await button(p, 'Crear paquete').click();
  await button(p, 'Editar y preparar').click();
  p.once('dialog', (d) => d.accept());
  await button(p, 'Listo para recoger').click();
  await expect(button(p, 'Confirmar recogida')).toBeVisible();
});
test('Panel, cierre de tienda, pestañas y buzón', async ({ page: p }) => {
  await open(p, 'admin');
  for (const tab of [
    'Productos',
    'Cartas',
    'Pedidos',
    'Envíos',
    'Cupones',
    'Eventos',
    'Sorteos',
    'Socios',
    'Instagram',
    'Páginas',
  ]) {
    await button(p, tab).click();
    await fits(p);
  }
  await button(p, 'Editar Buzón de sugerencias').click();
  await p.getByLabel('Visible en la web').check();
  await button(p, 'Guardar página').click();
  await p.getByRole('link', { name: 'Buzón de sugerencias' }).click();
  await p.getByLabel('Tu sugerencia privada').fill('Organizar un torneo.');
  await button(p, 'Enviar pergamino').click();
  await open(p, 'admin');
  await button(p, 'Buzón').click();
  await expect(p.getByText('Organizar un torneo.')).toBeVisible();
  await button(p, 'Ajustes').click();
  await button(p, 'Activar mantenimiento').click();
  await open(p, 'tienda');
  await expect(p.getByText(/está en mantenimiento/)).toBeVisible();
  await open(p, 'admin');
  await button(p, 'Ajustes').click();
  await button(p, 'Reabrir la tienda').click();
  await open(p, 'tienda');
  await expect(p.locator('article.product')).toHaveCount(8);
});
test('Cambia tarifas, crea descuento y descuenta existencias', async ({ page: p }) => {
  await open(p, 'admin');
  await button(p, 'Cartas').click();
  await button(p, 'Editar Lotus Cobra').click();
  await p.getByLabel('Existencias totales').fill('1');
  await p.getByLabel('Portes en euros').fill('3');
  await button(p, 'Guardar producto').click();
  await button(p, 'Cupones').click();
  await button(p, 'Nuevo código').click();
  await p.getByLabel('Código', { exact: true }).fill('MESA20');
  await p.getByLabel('Descuento en %').fill('20');
  await button(p, 'Guardar código').click();
  await open(p, 'cartas');
  await button(p, 'Añadir Lotus Cobra').click();
  await button(p, 'Cesta, 1 artículos').click();
  await p.getByText('Finalizar pedido', { exact: true }).click();
  await button(p, 'Envío').click();
  await p.getByLabel('Código de descuento').fill('MESA20');
  await expect(p.getByText(/8,60/)).toBeVisible();
  await button(p, 'Simular pago').click();
  await open(p, 'cartas');
  await expect(button(p, 'Añadir Lotus Cobra')).toBeDisabled();
});
test('Registro, evento y página nueva con texto seguro', async ({ page: p }) => {
  await open(p, 'cuenta');
  await p.getByLabel('Alias público de jugador').fill('Niebla');
  await button(p, 'Crear mi carné gratis').click();
  await button(p, 'Probar plan Guardián').click();
  await expect(button(p, 'Volver a Aventurero')).toBeVisible();
  await button(p, 'Volver a Aventurero').click();
  await open(p, 'eventos');
  if (await p.locator('.event-card').count()) {
    await p.locator('.event-card').first().click();
    await button(p, 'Apuntarme').click();
    await expect(p.getByText('Inscrito', { exact: true })).toBeVisible();
  }
  await open(p, 'admin');
  await button(p, 'Páginas').click();
  await button(p, 'Nueva página').click();
  await p.getByLabel('Título').fill('Reglas del club');
  await p.getByLabel('Ruta tras #').fill('reglas');
  await p.getByLabel('Texto de la página').fill('Las <b>reglas</b> del club');
  await p.getByLabel('Visible en la web').check();
  await button(p, 'Guardar página').click();
  await open(p, 'reglas');
  await expect(p.getByText('Las <b>reglas</b> del club')).toBeVisible();
});
test('Escritorio, navegación y aislamiento de visitantes', async ({ page: p, browser }) => {
  await p.setViewportSize({ width: 1440, height: 950 });
  await open(p, 'inicio');
  await expect(p.locator('.nav').getByText('Tienda')).toBeVisible();
  await p.locator('.nav').getByText('Tienda').click();
  await button(p, 'Añadir El Hobbit · 3 sobres').click();
  await fits(p);
  const other = await browser.newPage({ baseURL: 'http://127.0.0.1:3397' });
  try {
    await open(other, 'tienda');
    await expect(button(other, 'Cesta, 0 artículos')).toBeVisible();
    await expect(button(p, 'Cesta, 1 artículos')).toBeVisible();
  } finally {
    await other.close();
  }
});
