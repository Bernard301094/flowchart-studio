import { expect, test } from '@playwright/test';

test('en móvil: panel oculto al inicio, añadir con toque y menú compacto', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('.react-flow__node')).toHaveCount(6);
  await expect(page.getByRole('tab', { name: 'Mermaid' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Añadir: Proceso', exact: true }).click();
  await expect(page.locator('.react-flow__node')).toHaveCount(7);
  await page.getByRole('button', { name: 'Más opciones' }).click();
  await expect(page.getByRole('menuitem', { name: /Plantillas/ })).toBeVisible();
});

test('en móvil: arrastrar sobre un nodo desplaza la vista; tocarlo antes permite moverlo', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('.react-flow__node')).toHaveCount(6);
  // Aviso de la primera vez en táctil.
  await expect(page.getByRole('status').getByText(/para mover un elemento, tócalo primero/)).toBeVisible();

  const cdp = await page.context().newCDPSession(page);
  const swipe = async (from: { x: number; y: number }, dx: number, dy: number) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] });
    for (let step = 1; step <= 8; step += 1) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (dx * step) / 8, y: from.y + (dy * step) / 8 }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const viewport = () => page.locator('.react-flow__viewport').getAttribute('style');
  const node = page.locator('.react-flow__node').filter({ hasText: 'Leer datos' }).first();
  const nodeTransform = () => node.evaluate((element) => (element as HTMLElement).style.transform);

  const box = await node.boundingBox();
  if (!box) throw new Error('sin caja');
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const viewportBefore = await viewport();
  const nodeBefore = await nodeTransform();
  await swipe(center, 0, 120);
  await expect.poll(viewport).not.toBe(viewportBefore);
  expect(await nodeTransform()).toBe(nodeBefore);

  const moved = await node.boundingBox();
  if (!moved) throw new Error('sin caja');
  const point = { x: moved.x + moved.width / 2, y: moved.y + moved.height / 2 };
  await page.touchscreen.tap(point.x, point.y);
  await expect(node).toHaveClass(/selected/);
  const viewportAfterTap = await viewport();
  await swipe(point, 80, 0);
  await expect.poll(nodeTransform).not.toBe(nodeBefore);
  expect(await viewport()).toBe(viewportAfterTap);
});
