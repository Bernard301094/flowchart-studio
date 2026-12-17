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
