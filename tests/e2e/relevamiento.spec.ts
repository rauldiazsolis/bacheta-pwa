import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';

// Cámara falsa de Chromium y GPS emulado (el simulador no los usa).
test.use({
  permissions: ['geolocation', 'camera'],
  geolocation: { latitude: -26.8303, longitude: -65.2038, accuracy: 8 },
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
});

/** Lista de detecciones de la pantalla de revisión, comparable entre sesiones. */
async function detecciones(page: Page): Promise<string[]> {
  const items = page.locator('[data-prueba="deteccion"]');
  return items.evaluateAll((lis) =>
    lis.map((li) =>
      ['tipo', 'fuentes', 'estado', 'odometro'].map((a) => (li as HTMLElement).dataset[a]).join(' '),
    ),
  );
}

async function simular(page: Page, escenario: string) {
  await page.getByLabel('Escenario').selectOption({ label: escenario });
  await page.getByLabel('Velocidad').selectOption({ label: 'Instantánea' });
  await page.getByRole('button', { name: 'Iniciar simulación' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Revisión' })).toBeVisible({ timeout: 20_000 });
}

test.describe('simulador', () => {
  test('simulador → detecciones → revisión, y lo revisado queda guardado', async ({ page }) => {
    await page.goto('./?modo=simulacion');
    await expect(page.getByText('MODO SIMULACIÓN · datos sintéticos')).toBeVisible();
    await simular(page, 'Asfalto con baches');
    const lista = await detecciones(page);
    expect(lista.map((d) => d.split(' ').slice(0, 3).join(' '))).toEqual([
      'bache impacto pendiente',
      'bache impacto+boton confirmada',
      'esquive esquive pendiente',
      'bache impacto pendiente',
    ]);
    // Cada detección tiene su foto de evidencia.
    await expect(page.locator('[data-prueba="deteccion"] img')).toHaveCount(4);

    const items = page.locator('[data-prueba="deteccion"]');
    await items.nth(0).getByRole('button', { name: 'Confirmar' }).click();
    await items.nth(2).getByRole('button', { name: 'Descartar' }).click();
    await expect(
      page.getByText('4 detecciones · 1 pendientes · 2 confirmadas · 1 descartadas'),
    ).toBeVisible();

    // Recargar la página (IndexedDB) y abrir la sesión desde la lista.
    await page.reload();
    await page.getByRole('button', { name: 'Sesiones' }).click();
    await page.getByRole('button', { name: /asfalto-baches/ }).click();
    await expect(
      page.getByText('4 detecciones · 1 pendientes · 2 confirmadas · 1 descartadas'),
    ).toBeVisible();
  });

  test('la misma sesión reproducida da exactamente las mismas detecciones', async ({ page }) => {
    await page.goto('./?modo=simulacion');
    await simular(page, 'Un charco');
    const primera = await detecciones(page);
    await page.getByRole('button', { name: 'Volver al inicio' }).click();
    await simular(page, 'Un charco');
    expect(primera.length).toBeGreaterThan(0);
    expect(await detecciones(page)).toEqual(primera);
  });

  test('adoquín sin baches no genera detecciones', async ({ page }) => {
    await page.goto('./?modo=simulacion');
    await simular(page, 'Adoquín sin baches');
    await expect(page.getByText('Esta sesión no tiene detecciones.')).toBeVisible();
  });
});

test.describe('relevamiento con hardware (cámara falsa y GPS emulado)', () => {
  test('el control por teclado marca y deshace, y ningún botón queda con el foco', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Iniciar relevamiento' }).click();
    await expect(page.locator('[data-prueba="estado"]')).toContainText('Esperando');
    await expect(page.evaluate(() => document.activeElement === document.body)).resolves.toBe(true);

    await page.keyboard.press('Enter');
    await expect(page.locator('[data-prueba="contador"]')).toHaveText('1');
    await page.keyboard.press('PageUp');
    await expect(page.locator('[data-prueba="contador"]')).toHaveText('2');
    await expect(page.locator('[data-prueba="ultima"]')).toContainText('Agua');
    // Mantener 1 s = deshacer la última marca (agua).
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(1000);
    await page.keyboard.up('ArrowRight');
    await expect(page.locator('[data-prueba="contador"]')).toHaveText('1');
    // Los botones en pantalla también marcan (y no toman el foco).
    const boton2 = page.locator('[data-prueba="boton-2"]');
    await boton2.click();
    await expect(page.locator('[data-prueba="contador"]')).toHaveText('2');
    await expect(page.evaluate(() => document.activeElement === document.body)).resolves.toBe(true);
    // Un Enter más no «aprieta» ningún botón de la pantalla: solo marca.
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-prueba="contador"]')).toHaveText('3');

    await page.getByRole('button', { name: 'Detener' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Revisión' })).toBeVisible();
    expect((await detecciones(page)).map((d) => d.split(' ').slice(0, 3).join(' '))).toEqual([
      'bache boton confirmada',
      'agua boton confirmada',
      'bache boton confirmada',
    ]);
  });

  test('grabar un tramo, exportarlo y reproducirlo da las mismas detecciones', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Grabar tramo (2 min)' }).click();
    await expect(page.locator('[data-prueba="grabacion"]')).toContainText('Grabando');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(700);
    await page.keyboard.press('PageDown');
    await page.waitForTimeout(700);
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('[data-prueba="contador"]')).toHaveText('3');
    await page.waitForTimeout(2500);
    await page.getByRole('button', { name: 'Detener' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Revisión' })).toBeVisible();
    const enVivo = (await detecciones(page)).map((d) => d.split(' ').slice(0, 3).join(' '));
    expect(enVivo).toEqual(['bache boton confirmada', 'bache boton confirmada', 'agua boton confirmada']);

    await page.getByRole('button', { name: 'Volver al inicio' }).click();
    await page.getByRole('button', { name: 'Grabaciones' }).click();
    await expect(page.locator('[data-prueba="grabacion-item"]')).toHaveCount(1);
    await expect(page.locator('[data-prueba="grabacion-item"]')).toContainText('video');
    const [descarga] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Descargar' }).click(),
    ]);
    expect(descarga.suggestedFilename()).toMatch(/^bacheta-\d{4}-\d{2}-\d{2}-\d{6}-bici\.bacheta\.zip$/);
    const ruta = await descarga.path();
    const archivos = unzipSync(new Uint8Array(await readFile(ruta)));
    const manifiesto = JSON.parse(strFromU8(archivos['manifiesto.json'] ?? new Uint8Array()));
    expect(manifiesto).toMatchObject({ formato: 'bacheta-grabacion', version: 1, perfil: 'bici' });
    expect(manifiesto.video.archivo in archivos).toBe(true);
    expect(strFromU8(archivos['eventos.jsonl'] ?? new Uint8Array())).toContain('"key":"PageDown"');

    // Reproducir el archivo descargado (como en la PC).
    await page.getByRole('button', { name: 'Volver' }).click();
    await page.getByLabel('Velocidad').selectOption({ label: 'Instantánea' });
    await page.locator('input[type="file"]').setInputFiles(ruta);
    await expect(page.getByRole('heading', { level: 1, name: 'Revisión' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('reproducción')).toBeVisible();
    expect((await detecciones(page)).map((d) => d.split(' ').slice(0, 3).join(' '))).toEqual(enVivo);
  });
});
