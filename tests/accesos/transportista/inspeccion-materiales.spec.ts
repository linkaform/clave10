import { test, expect, abrir } from "../../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../../support/mock-back";

/**
 * accesos/transportista · inspección de materiales: el modal "Inspección De
 * Material" del detalle de una visita de Control de patio. Sale de la visita
 * guardada BT-QA-1, puesta en Carga / Descarga y con el desglose de empaque
 * ya capturado (así abre directo la inspección). La cantidad esperada trae su
 * unidad ("12 CH"): así la guarda la IA del back (cant_esperada "with unit").
 * La escritura se simula.
 */
const RUTA = "accesos/transportista";
const VISITA = "transportistas_sdk__get_bitac_transportista_record";
const GUARDAR = "transportistas_sdk.py:save_bitac_transportista_record";
const ID = "0000000000000000000000f1";
const OK = { success: true, response: { data: { status_code: 200, msg: "OK" } } };

/** Desglose de empaque de un material (no_referencia_material es su índice). */
const desglose = (indice: number) => ({
  no_referencia_material: String(indice),
  nivel: "1",
  tipo_unidad_empaque: "CH",
  cantidad: "12",
  cantidad_acumulada: "12",
});

/** Abre la visita en Carga / Descarga con `materiales` cantidades esperadas y entra a la inspección. */
async function abrirInspeccion(page: Page, back: Back, esperadas: string[]) {
  back.simular(GUARDAR, OK);
  back.simularDesde(
    RUTA,
    ["script_turnos__load_shift", VISITA, "transportistas_sdk__get_config_flujo_transportistas", "transportistas_sdk__get_andenes"],
    {
      [VISITA]: (visita) => {
        visita.estatus = "carga_/_descarga";
        visita.materiales = esperadas.map((cantidad, i) => ({ ...visita.materiales[0], producto: `Producto QA ${i + 1}`, cantidad }));
        visita.desglose_empaque = esperadas.map((_, i) => desglose(i));
      },
    },
  );
  await abrir(page, `accesos/transportista/${ID}`);
  await expect(page.getByText("BT-QA-1").first()).toBeVisible({ timeout: 45_000 });
  await page.getByRole("button", { name: "Realizar inspección de materiales" }).click();
  await expect(page.getByText("Inspección De Material", { exact: true })).toBeVisible();
}

/** Campo de cantidad (Buenas, Dañadas, Faltantes) del material `i`. */
const cantidad = (page: Page, etiqueta: string, i = 0) => page.locator(`div:has(> label:text-is("${etiqueta}")) > input`).nth(i);

/** Guarda y regresa los materiales que se mandaron. */
async function guardar(page: Page, back: Back) {
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect.poll(() => back.llamadas(GUARDAR).length, { timeout: 10_000 }).toBe(1);
  const { seccion, payload } = back.llamadas(GUARDAR)[0];
  expect(seccion).toBe("remolques");
  return payload.materiales;
}

test.describe("accesos/transportista · inspección de materiales", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-148 · bug 2612-1756 corregido en aa415f58
  test("con la esperada con unidad y las mismas buenas sale correcto", async ({ page, back }) => {
    await abrirInspeccion(page, back, ["12 CH"]);

    await cantidad(page, "Buenas").fill("12");
    // Antes del arreglo: compara Number("12 CH"), que es NaN: la física sale en rojo y manda con_diferencia.
    await expect(page.locator("div:has(> label:text-is('Cant. física')) > span").first()).toHaveClass(/text-green-700/);
    const [material] = await guardar(page, back);
    expect(material).toMatchObject({ cant_esperada: "12 CH", cant_fisica: "12", cant_buena: "12", resultado: "correcto" });
  });

  // TF-149
  test("con menos buenas que las esperadas manda con diferencia", async ({ page, back }) => {
    await abrirInspeccion(page, back, ["12 CH"]);

    await cantidad(page, "Buenas").fill("10");
    const [material] = await guardar(page, back);
    expect(material).toMatchObject({ cant_esperada: "12 CH", cant_fisica: "10", resultado: "con_diferencia" });
  });

  // TF-150
  test("con dañadas manda con diferencia aunque la suma cuadre", async ({ page, back }) => {
    await abrirInspeccion(page, back, ["12 CH"]);

    await cantidad(page, "Buenas").fill("10");
    await cantidad(page, "Dañadas").fill("2");
    const [material] = await guardar(page, back);
    expect(material).toMatchObject({ cant_fisica: "12", cant_danada: "2", resultado: "con_diferencia" });
  });

  // TF-151
  test("un material sin capturar se manda pendiente", async ({ page, back }) => {
    // Con un solo material sin capturar no hay cambios y Guardar queda deshabilitado.
    await abrirInspeccion(page, back, ["12 CH", "5 CAS"]);

    await cantidad(page, "Buenas", 0).fill("10");
    const [, segundo] = await guardar(page, back);
    expect(segundo).toMatchObject({ index: 1, cant_esperada: "5 CAS", cant_fisica: "", resultado: "pendiente" });
  });
});
