import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';

test.use({ viewport: { width: 1440, height: 900 } });

const nodes = (page: Page) => page.locator('.react-flow__node');
const code = (page: Page) => page.locator('.cm-content');
const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

async function setCode(page: Page, text: string) {
  await code(page).click();
  await page.keyboard.press(`${mod}+A`);
  await page.keyboard.press('Backspace');
  await page.keyboard.insertText(text);
}

async function exportItem(page: Page, label: string) {
  await page.getByRole('button', { name: 'Exportar' }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: new RegExp(label) }).click();
  return downloadPromise;
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('Failed to load resource')) errors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400 && !response.url().includes('/api/')) errors.push(`${response.status()} ${response.url()}`);
  });
  (page as Page & { __errors?: string[] }).__errors = errors;
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(nodes(page)).toHaveCount(6);
});

test.afterEach(async ({ page }) => {
  expect((page as Page & { __errors?: string[] }).__errors ?? []).toEqual([]);
});

test('carga el ejemplo en español y genera el código Mermaid', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Mis diagramas' })).toContainText('Diagrama de ejemplo');
  await expect(code(page)).toContainText('N1([Inicio])');
  await expect(code(page)).toContainText('N3 -->|Sí| N4');
});

test('añade nodos, deshace, rehace, edita en línea y crea pasos con Tab', async ({ page }) => {
  await page.getByRole('button', { name: 'Añadir: Base de datos' }).click();
  await expect(nodes(page)).toHaveCount(7);
  await expect(code(page)).toContainText('N7[(Base de datos)]');
  await page.locator('.react-flow__pane').click({ position: { x: 30, y: 30 } });
  await page.keyboard.press(`${mod}+Z`);
  await expect(nodes(page)).toHaveCount(6);
  await page.keyboard.press(`${mod}+Y`);
  await expect(nodes(page)).toHaveCount(7);

  await page.locator('.react-flow__node[data-id="N4"]').dblclick();
  await page.keyboard.press(`${mod}+A`);
  await page.keyboard.type('Procesar pedido');
  await page.keyboard.press('Enter');
  await expect(code(page)).toContainText('N4[Procesar pedido]');

  await page.locator('.react-flow__node[data-id="N4"]').click();
  await page.keyboard.press('Tab');
  await page.keyboard.press(`${mod}+A`);
  await page.keyboard.type('Enviar factura');
  await page.keyboard.press('Enter');
  await expect(code(page)).toContainText('N8[Enviar factura]');
  await expect(code(page)).toContainText('N4 --> N8');
});

test('sincroniza código → lienzo con formas nuevas, grupos y estilos, y muestra errores', async ({ page }) => {
  await setCode(
    page,
    'flowchart LR\n  subgraph G1 [Equipo]\n    A([Inicio]) --> B@{ shape: doc, label: "Informe" }\n  end\n  B --> C{¿OK?}\n  style C fill:#fee2e2\n  linkStyle 1 stroke:#e11d48\n',
  );
  await expect(nodes(page)).toHaveCount(4);
  await expect(page.locator('.react-flow__node-group')).toContainText('Equipo');
  await expect(page.locator('.react-flow__node[data-id="B"] [data-shape="document"]')).toHaveCount(1);

  await setCode(page, 'flowchart TD\n  A --> B\n  C[sin cerrar\n');
  await expect(page.getByRole('alert').first()).toContainText('Falta cerrar la forma');
  await expect(nodes(page)).toHaveCount(4);
  await expect(page.locator('.cm-lint-marker-error')).toHaveCount(1);
  await page.getByRole('button', { name: 'Descartar' }).click();
  await expect(code(page)).toContainText('subgraph G1 [Equipo]');
});

test('agrupa, copia, pega, alinea y usa el menú contextual', async ({ page }) => {
  await page.locator('.react-flow__pane').click({ position: { x: 30, y: 30 } });
  await page.keyboard.press(`${mod}+A`);
  await expect(page.getByRole('toolbar', { name: 'Acciones de la selección' })).toBeVisible();
  await page.keyboard.press(`${mod}+G`);
  await expect(page.locator('.react-flow__node-group')).toHaveCount(1);
  await expect(code(page)).toContainText('subgraph G1 [Grupo]');

  await page.locator('.react-flow__node[data-id="N2"]').click();
  await page.keyboard.press(`${mod}+C`);
  await page.keyboard.press(`${mod}+V`);
  await expect(nodes(page)).toHaveCount(8);

  await page.locator('.react-flow__node[data-id="N6"]').click({ button: 'right' });
  await expect(page.getByRole('menu')).toBeVisible();
  await page.getByRole('menuitem', { name: /Duplicar/ }).click();
  await expect(nodes(page)).toHaveCount(9);

  await page.locator('.react-flow__pane').click({ position: { x: 30, y: 30 }, button: 'right' });
  await page.getByRole('menuitem', { name: /Seleccionar todo/ }).click();
  await page.keyboard.press(`${mod}+Shift+G`);
  await expect(page.locator('.react-flow__node-group')).toHaveCount(0);
});

test('paleta de comandos, búsqueda y panel de propiedades', async ({ page }) => {
  await page.keyboard.press(`${mod}+K`);
  await page.getByPlaceholder('Escribe un comando o una forma…').fill('cinta perforada');
  await page.keyboard.press('Enter');
  await expect(nodes(page)).toHaveCount(7);
  await expect(code(page)).toContainText('shape: flag');

  await page.locator('.react-flow__pane').click({ position: { x: 30, y: 30 } });
  await page.keyboard.press(`${mod}+F`);
  await page.getByPlaceholder('Buscar nodos…').fill('valid');
  await page.keyboard.press('Enter');
  await expect(page.locator('.react-flow__node[data-id="N3"].selected')).toHaveCount(1);
  await page.keyboard.press('Escape');

  await page.getByRole('tab', { name: 'Propiedades' }).click();
  await page.getByRole('button', { name: '#fee2e2' }).first().click();
  await page.getByRole('tab', { name: 'Mermaid' }).click();
  await expect(code(page)).toContainText('style N3 fill:#fee2e2');
});

test('plantillas, biblioteca de diagramas y cambio de idioma', async ({ page }) => {
  await page.getByRole('button', { name: 'Plantillas' }).click();
  await page.getByRole('button', { name: /Aprobación de compra/ }).click();
  await expect(page.locator('.react-flow__node-group')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Mis diagramas' })).toContainText('Aprobación de compra');

  await page.getByRole('button', { name: 'Mis diagramas' }).click();
  await page.getByRole('menuitemradio', { name: 'Diagrama de ejemplo' }).click();
  await expect(nodes(page)).toHaveCount(6);

  await page.getByRole('button', { name: 'Idioma' }).click();
  await page.getByRole('menuitemradio', { name: 'Português' }).click();
  await expect(page.getByRole('tab', { name: 'Propriedades' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Exportar' })).toBeVisible();
});

test('exporta PNG, PDF, JSON, .mmd y draw.io, e importa de nuevo', async ({ page }) => {
  for (const [label, extension] of [['Imagen PNG', '.png'], ['Documento PDF', '.pdf'], ['Proyecto', '.json'], ['Código Mermaid', '.mmd'], ['draw.io', '.drawio']] as const) {
    const download = await exportItem(page, label);
    expect(download.suggestedFilename()).toMatch(new RegExp(`\\${extension}$`));
    const path = await download.path();
    expect(fs.statSync(path).size).toBeGreaterThan(200);
    if (extension === '.json' || extension === '.drawio') {
      await page.locator('input[type="file"]').setInputFiles({ name: `copia${extension}`, mimeType: 'application/octet-stream', buffer: fs.readFileSync(path) });
      await expect(nodes(page)).toHaveCount(6);
      await expect(page.getByRole('status')).toContainText('importado');
    }
  }
});

test('enlace compartido abre una copia del diagrama', async ({ page, context }) => {
  await page.getByRole('button', { name: 'Compartir' }).click();
  const url = await page.getByRole('textbox', { name: 'Enlace con copia del diagrama' }).inputValue();
  expect(url).toContain('#share=');
  const other = await context.newPage();
  await other.goto(url);
  await expect(other.locator('.react-flow__node')).toHaveCount(6);
  await expect(other.getByRole('button', { name: 'Mis diagramas' })).toContainText('Diagrama de ejemplo');
  await other.close();
});

test('guarda en localStorage, recuerda el tema y edita conexiones', async ({ page }) => {
  await page.locator('.fs-edge-label', { hasText: 'Reintentar' }).click();
  await page.getByRole('button', { name: 'Añadir punto intermedio' }).click();
  await expect(page.locator('.fs-waypoint')).toHaveCount(1);
  await page.getByRole('button', { name: 'Modo oscuro' }).click();
  await page.waitForTimeout(600);
  await page.reload();
  await expect(nodes(page)).toHaveCount(6);
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(code(page)).toContainText('"p":');
});

test('genera un diagrama con IA (API simulada)', async ({ page }) => {
  await page.route('**/api/generate', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: { enabled: true, requiresCode: true, model: 'anthropic/claude-sonnet-4.5' } });
      return;
    }
    const body = route.request().postDataJSON() as { prompt: string; accessCode: string; language: string };
    expect(body).toMatchObject({ accessCode: 'secreto', language: 'es' });
    await route.fulfill({ json: { code: 'flowchart TD\n  A([Inicio]) --> B[/Pedir datos/]\n  B --> C{¿Correctos?}\n  C -->|Sí| D[(Guardar)]\n  C -->|No| B\n' } });
  });
  await page.reload();
  await page.getByRole('button', { name: 'Generar con IA' }).click();
  await page.getByLabel('Describe el proceso').fill('Registro de clientes con validación');
  await page.getByLabel('Código de acceso').fill('secreto');
  await page.getByRole('button', { name: 'Generar diagrama' }).click();
  await expect(nodes(page)).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Mis diagramas' })).toContainText('Registro de clientes con validación');
  await expect(code(page)).toContainText('D[(Guardar)]');
});
