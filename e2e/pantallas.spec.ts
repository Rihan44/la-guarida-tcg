import { test, expect, type Locator, type Page } from '@playwright/test';

const sizes = [
  [360, 800],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1440, 900],
] as const;

async function fits(page: Page, control: Locator) {
  await expect(control).toBeVisible();
  await control.scrollIntoViewIfNeeded();
  await expect(control).toBeInViewport({ ratio: 0.99 });
  await expect
    .poll(() =>
      control.evaluate((element) => {
        const { left, right } = element.getBoundingClientRect();
        const width = document.documentElement.clientWidth;
        return (
          document.documentElement.scrollWidth <= width + 1 &&
          left >= -1 &&
          right <= width + 1 &&
          (getComputedStyle(element).overflowX === 'visible' ||
            element.scrollWidth <= element.clientWidth + 1)
        );
      }),
    )
    .toBe(true);
}

for (const [width, height] of sizes) {
  const touch = width < 1440;
  test.describe(`${width} × ${height} · ${touch ? 'táctil' : 'teclado'}`, () => {
    test.use({
      viewport: { width, height },
      isMobile: touch,
      hasTouch: touch,
      reducedMotion: touch ? 'no-preference' : 'reduce',
    });

    test('Navegación, compra, pergamino y entrega de un pedido', async ({ page }) => {
      const button = (name: string) => page.getByRole('button', { name, exact: true });
      const activate = async (control: Locator) => {
        await fits(page, control);
        if (touch) await control.tap();
        else await control.press('Enter');
      };
      await page.goto('/#inicio');
      await expect(page.locator('.hero')).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const menu = button('Abrir menú');
      const compact = await menu.isVisible();
      if (compact) await activate(menu);
      const navigation = compact ? page.getByRole('dialog') : page.locator('.nav');
      await activate(navigation.getByRole('link', { name: 'Tienda', exact: true }));
      await expect(page.getByRole('heading', { name: 'La tienda', level: 1 })).toBeVisible();
      await activate(button('Añadir El Hobbit · 3 sobres'));
      await activate(button('Cesta, 1 artículos'));
      await activate(page.getByRole('link', { name: 'Finalizar pedido' }));
      await fits(page, button('Simular pago'));

      await page.goto('/#pedidos');
      const toggle = page.locator('.order-scroll .toggle').first();
      const route = page.getByRole('list', { name: 'Seguimiento del paquete 1' }).first();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      const panel = page.locator('.order-scroll').first().locator('.reveal');
      // Al desplegarse, Vue recorta el panel hasta acabar la transición de la cuadrícula.
      // Esperamos al estado final sin desactivar el movimiento ni rebajar el umbral visible.
      const settled = async () => {
        await expect(panel).toBeVisible();
        await expect(panel).not.toHaveClass(/unroll-(enter|leave)-active/);
        await expect
          .poll(() =>
            panel.evaluate((el) => {
              const clip = el.querySelector('.clip')!;
              return clip.clientHeight + 1 >= clip.scrollHeight;
            }),
          )
          .toBe(true);
      };
      await settled();
      await activate(toggle);
      await expect(panel).toHaveCount(0);
      await expect(route).toBeHidden();
      await activate(toggle);
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await settled();
      await fits(page, route);

      await activate(page.getByRole('link', { name: 'Probar el panel' }));
      await activate(button('Pedidos'));
      await activate(page.locator('.adm-main summary').first());
      await fits(page, button('Imprimir albarán'));
      await fits(page, button('Confirmar entrega'));
    });
  });
}
