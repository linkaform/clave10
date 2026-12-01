import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * pase-entrada-transportista · formulario: lo que manda Nuevo Pase de
 * transportistas al crear el pase. Las lecturas (empleados, andenes,
 * ubicación, proveedores, horarios) salen de respuestas guardadas y la
 * ubicación seleccionada es Planta Monterrey. La creación (Sanic) se simula.
 */
const RUTA = "pase-entrada-transportista";
const CREAR = "transportistas_sdk.py:create_pass_transportista";
const CREADO = {
  success: true,
  response: { data: { status_code: 201, json: { id: "0000000000000000000000e1", folio: "999-1" } } },
};
const UBICACION = "Planta Monterrey";

/** Abre Nuevo Pase con Planta Monterrey como ubicación seleccionada. */
async function abrirNuevoPase(page: Page, back: Back) {
  back.simularDesde(RUTA, [
    "transportistas_sdk__get_users_data",
    "transportistas_sdk__get_andenes",
    "transportistas_sdk__get_location_data",
    "transportistas_sdk__get_proveedores_transportista",
    "transportistas_sdk__get_horarios_data",
    "pase_de_acceso__catalogos_pase_location",
  ]);
  // La ubicación del pase arranca con la primera ubicación seleccionada en el encabezado.
  await page.addInitScript((ubicacion) => {
    localStorage.setItem("selected-locations-storage", JSON.stringify({ state: { selectedLocations: [ubicacion] }, version: 0 }));
  }, UBICACION);
  back.simular(CREAR, CREADO);
  await abrir(page, RUTA);
  await expect(page.getByPlaceholder("Nombre completo")).toBeVisible({ timeout: 45_000 });
}

/** Llena la segunda persona (proveedor o cliente): nombre y correo son obligatorios. */
async function llenarSegundaPersona(page: Page) {
  await page.getByPlaceholder("Nombre completo").fill("Proveedor Contacto QA");
  await page.getByPlaceholder("correo@empresa.com").nth(1).fill("proveedor.qa@ejemplo.com");
}

test.describe("pase-entrada-transportista · formulario", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-066
  test("entrega de materia prima manda el pase con quien recibe, el proveedor y la ubicación", async ({ page, back }) => {
    await abrirNuevoPase(page, back);

    await llenarSegundaPersona(page);
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();
    await page.getByRole("button", { name: "Confirmar y enviar" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const { payload } = back.llamadas(CREAR)[0];
    expect(payload).toMatchObject({
      tipo_de_operacion: "entrega_de_materia_prima",
      creado_desde: "pase_de_entrada_web",
      recibe_el_pase: { nombre: "Proveedor Contacto QA", email: "proveedor.qa@ejemplo.com" },
      lugar_entrega_recepcion: { ubicacion: UBICACION, direccion: "Av. Industrial QA 420, Monterrey" },
    });
    // Quien recibe sale del usuario en sesión.
    expect(payload.crea_el_pase.nombre).not.toBe("");
    expect(payload.crea_el_pase.email).not.toBe("");
    expect(payload).not.toHaveProperty("lugar_recoleccion");
    await expect(page.getByText("Folio 999-1")).toBeVisible();
  });
});
