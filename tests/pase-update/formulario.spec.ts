import type { Page } from "@playwright/test";
import { test, expect, abrir } from "../support/fixtures";
import type { Back } from "../support/mock-back";

/**
 * Liga del pase que completa el visitante (/dashboard/pase-update), sin
 * escribir en prod: el pase y el OCR se simulan, y la subida de la foto
 * (cloud_upload, fuera de scripts/run) se intercepta.
 */

const PASE = "pase_de_acceso_use_api.py:catalogos_pase_no_jwt";
const OCR = "pase_de_acceso_use_api.py:ocr_persona";
const FOTO = "https://f001.backblazeb2.com/file/qa/fotografia-qa.png";
const SIN_CONEXION = /revisa tu conexión a internet/i;

/** Abre un pase en proceso que pide fotografía (obligatoria u opcional). */
async function abrirPase(page: Page, back: Back, fotoObligatoria = true) {
  back.simular(PASE, {
    success: true,
    response: {
      data: {
        pass_selected: {
          _id: "0000000000000000000000a1",
          folio: "PE/QA-1",
          estatus: "proceso",
          nombre: "Visitante QA",
          email: "visitante.qa@example.com",
          telefono: "",
          empresa: "",
          ubicacion: ["Planta QA"],
          visita_a: [{ nombre: "Anfitrión QA" }],
          grupo_equipos: [],
          grupo_vehiculos: [],
          acompanantes_grupo: [],
          habilitar_fotografia: fotoObligatoria,
          walkin: "no",
        },
        permisos_certificaciones: [{ nombre_permiso: "Permiso QA" }],
      },
    },
  });
  back.simular(OCR, { success: true, response: { data: { status_code: 200, data: { es_persona: true } } } });
  await abrir(page, "pase-update?id=0000000000000000000000a1&user=1&docs=foto");
  await expect(page.getByText("Planta QA")).toBeVisible({ timeout: 30_000 });
}

/** Intercepta la subida: `responder` recibe el número de intento (desde 1). */
async function interceptarSubida(page: Page, responder: (intento: number) => "sin-red" | number) {
  const subidas = { intentos: 0 };
  await page.route("**/cloud_upload/**", (route) => {
    subidas.intentos += 1;
    const r = responder(subidas.intentos);
    if (r === "sin-red") return route.abort("failed");
    return route.fulfill({
      status: r,
      contentType: "application/json",
      body: JSON.stringify(r === 200 ? { file: FOTO, file_name: "fotografia-qa.png" } : { error: "Error QA" }),
    });
  });
  return subidas;
}

async function elegirFoto(page: Page, cuantas = 1) {
  await page.locator('input[type="file"][accept^="image"]:not([capture])').first()
    .setInputFiles(Array.from({ length: cuantas }, (_, i) => (
      { name: `foto-qa-${i}.png`, mimeType: "image/png", buffer: Buffer.from(`foto de prueba ${i}`) }
    )));
}

test.describe("Completar pase: subida de la fotografía", () => {
  test("si se corta la red una vez, reintenta y la foto sube sin avisar error", async ({ page, back }) => {
    const subidas = await interceptarSubida(page, (n) => (n === 1 ? "sin-red" : 200));
    await abrirPase(page, back);

    await elegirFoto(page);

    await expect(page.getByText("Archivo cargado con éxito")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(SIN_CONEXION)).toBeHidden();
    expect(subidas.intentos).toBe(2);
    // La foto quedó en el formulario: el OCR se pide con su URL.
    await expect.poll(() => back.llamadas(OCR).length).toBe(1);
    expect(back.llamadas(OCR)[0].image_source).toEqual([FOTO]);
  });

  test("si no hay conexión avisa una sola vez y con un mensaje claro", async ({ page, back }) => {
    const subidas = await interceptarSubida(page, () => "sin-red");
    await abrirPase(page, back);

    await elegirFoto(page);

    await expect(page.getByText(SIN_CONEXION)).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(1);
    await expect(page.getByText("Failed to fetch")).toBeHidden();
    expect(subidas.intentos).toBe(3);
    expect(back.llamadas(OCR)).toHaveLength(0);
  });

  test("si fallan dos fotos a la vez sale un solo aviso", async ({ page, back }) => {
    const subidas = await interceptarSubida(page, () => "sin-red");
    await abrirPase(page, back);

    await elegirFoto(page, 2);

    await expect(page.getByText(SIN_CONEXION).first()).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => subidas.intentos).toBe(6);
    // Margen para que un segundo aviso alcance a pintarse si lo hubiera.
    await page.waitForTimeout(500);
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(1);
  });

  test("si el servidor contesta con error no reintenta", async ({ page, back }) => {
    const subidas = await interceptarSubida(page, () => 500);
    await abrirPase(page, back);

    await elegirFoto(page);

    await expect(page.getByText(/error al subir/i)).toBeVisible({ timeout: 10_000 });
    // Más que la primera espera de reintento (1 s), para ver que no hay otro intento.
    await page.waitForTimeout(1_500);
    expect(subidas.intentos).toBe(1);
  });
});

/**
 * Deja cada subida en espera hasta que el test la termina con `terminar(i)`,
 * para revisar la pantalla a media subida sin depender de tiempos.
 */
async function subidasEnEspera(page: Page) {
  const terminar: ((status?: number) => void)[] = [];
  await page.route("**/cloud_upload/**", async (route) => {
    const i = terminar.length;
    const status = await new Promise<number>((resolve) => terminar.push((s = 200) => resolve(s)));
    await route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(status === 200 ? { file: urlFoto(i), file_name: `foto-${i}.png` } : { error: "Error QA" }),
    });
  });
  return {
    esperar: (cuantas: number) => expect.poll(() => terminar.length, { timeout: 10_000 }).toBe(cuantas),
    terminar: (i: number, status?: number) => terminar[i](status),
  };
}

const urlFoto = (i: number) => `https://f001.backblazeb2.com/file/qa/foto-${i}.png`;

test.describe("Completar pase: Siguiente espera a las subidas", () => {
  const siguiente = (page: Page) => page.getByRole("button", { name: "Siguiente" });
  const esperando = (page: Page) => page.getByRole("button", { name: "Subiendo archivos..." });

  test("con una foto opcional a medias no deja avanzar, y al terminar la incluye", async ({ page, back }) => {
    const subidas = await subidasEnEspera(page);
    await abrirPase(page, back, false);
    await page.locator("#aviso").click();

    await elegirFoto(page);
    await subidas.esperar(1);
    await expect(esperando(page)).toBeDisabled();

    subidas.terminar(0);
    await siguiente(page).click({ timeout: 10_000 });
    const confirmacion = page.getByRole("dialog");
    await expect(confirmacion).toBeVisible();
    await expect(confirmacion.getByText("Sin foto")).toBeHidden();
  });

  test("si la subida falla se puede volver a avanzar", async ({ page, back }) => {
    const subidas = await subidasEnEspera(page);
    await abrirPase(page, back, false);

    await elegirFoto(page);
    await subidas.esperar(1);
    await expect(esperando(page)).toBeDisabled();

    subidas.terminar(0, 500);
    await expect(siguiente(page)).toBeEnabled({ timeout: 10_000 });
  });

  test("mientras sube una foto no deja elegir otra", async ({ page, back }) => {
    const subidas = await subidasEnEspera(page);
    await abrirPase(page, back, false);

    await elegirFoto(page);
    await subidas.esperar(1);
    // Antes se podía, y la foto que terminaba al último borraba a la otra.
    await expect(page.getByTitle("Subir archivo").first()).toBeDisabled();
    // Cambiar Imagen/Documento en un permiso reiniciaba ese bloqueo.
    await expect(page.getByRole("switch")).toBeDisabled();

    subidas.terminar(0);
    await expect(page.getByTitle("Subir archivo").first()).toBeEnabled({ timeout: 10_000 });
    await expect(page.getByRole("switch")).toBeEnabled();
  });

  test("con dos fotos espera a que terminen las dos", async ({ page, back }) => {
    const subidas = await subidasEnEspera(page);
    await abrirPase(page, back, false);

    await elegirFoto(page, 2);
    await subidas.esperar(2);
    subidas.terminar(0);
    await expect(page.getByText("Archivo cargado con éxito").first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("Subiendo...", { exact: true })).toBeVisible();
    await expect(esperando(page)).toBeDisabled();

    subidas.terminar(1);
    await expect(siguiente(page)).toBeEnabled({ timeout: 10_000 });
    await expect.poll(() => [...(back.llamadas(OCR).at(-1)?.image_source ?? [])].sort()).toEqual([urlFoto(0), urlFoto(1)]);
  });

  test("sin red en el teléfono avisa y no se queda subiendo", async ({ page, back, context }) => {
    await abrirPase(page, back, false);
    await context.setOffline(true);

    await elegirFoto(page);

    await expect(page.getByText(SIN_CONEXION)).toBeVisible({ timeout: 15_000 });
    await expect(siguiente(page)).toBeEnabled();
  });
});
