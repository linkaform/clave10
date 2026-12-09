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

/** Elige el día 15 del mes que muestra el calendario abierto. */
async function elegirDia15(page: Page) {
  await page.locator('[data-radix-popper-content-wrapper] button[name="day"]').filter({ hasText: /^15$/ }).first().click();
}

/** Elige el día `dia` del mes que muestra el calendario abierto. */
async function elegirDia(page: Page, dia: number) {
  await page.locator('[data-radix-popper-content-wrapper] button[name="day"]').filter({ hasText: new RegExp(`^${dia}$`) }).first().click();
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

  // TF-067
  test("recolección de materia prima manda el lugar de recolección y el transporte", async ({ page, back }) => {
    await abrirNuevoPase(page, back);

    await page.getByRole("button", { name: /Recolección de materia prima/ }).click();
    await llenarSegundaPersona(page);
    await page.getByPlaceholder("Buscar o escribir proveedor...").fill("Proveedor QA");
    await page.getByRole("button", { name: "Proveedor QA", exact: true }).click();
    // La primera fecha de la página es la de la recolección.
    await page.getByRole("button", { name: "Selecciona una fecha" }).first().click();
    await elegirDia15(page);
    await page.getByPlaceholder("Contacto en transportista").fill("Transportista QA");
    await page.getByPlaceholder("transportista@empresa.com").fill("transportista.qa@ejemplo.com");
    await page.getByRole("button", { name: "Enviar a transportista" }).click();
    await page.getByRole("button", { name: "Confirmar y enviar" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const { payload } = back.llamadas(CREAR)[0];
    expect(payload.tipo_de_operacion).toBe("recoleccion_de_materia_prima");
    expect(payload.lugar_recoleccion).toMatchObject({
      lugar: "Proveedor QA",
      es_nuevo: false,
      // La dirección se llena sola con la del proveedor elegido.
      direccion: "Calle Proveedor QA 1, Apodaca",
      transporte: { responsable: "Transportista QA", email: "transportista.qa@ejemplo.com" },
    });
    expect(payload.lugar_recoleccion.fecha).toMatch(/^\d{4}-\d{2}-15$/);
  });

  // TF-068
  test("manda los materiales y documentos capturados y omite las filas vacías", async ({ page, back }) => {
    await abrirNuevoPase(page, back);

    await llenarSegundaPersona(page);
    await page.getByPlaceholder("Buscar tipo...").fill("Factura");
    await page.getByRole("button", { name: "Factura", exact: true }).click();
    await page.getByPlaceholder("Ej. BL-2026-001").fill("FAC-QA-1");
    // exact: "L-2026-001" también aparece dentro de "Ej. BL-2026-001" (número del documento).
    await page.getByPlaceholder("Resina PET", { exact: true }).first().fill("Resina PET QA");
    await page.getByPlaceholder("L-2026-001", { exact: true }).first().fill("LOTE-QA-1");
    await page.getByPlaceholder("1,980 cartones", { exact: true }).first().fill("10 cajas");
    // Segunda fila de material que se queda vacía.
    await page.getByRole("button", { name: "Agregar fila" }).click();
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();
    await page.getByRole("button", { name: "Confirmar y enviar" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const { material } = back.llamadas(CREAR)[0].payload;
    expect(material.items).toEqual([
      {
        contenedor: null,
        sello: null,
        tipo: null,
        cantidad: "10 cajas",
        peso: null,
        volumen: null,
        producto: "Resina PET QA",
        lote: "LOTE-QA-1",
        no_referencia: null,
      },
    ]);
    expect(material.documentos).toHaveLength(1);
    expect(material.documentos[0]).toMatchObject({ tipo: "Factura", no_doc: "FAC-QA-1" });
  });
  // TF-181
  test("si falla la subida de un documento no deja enviar el pase sin él", { tag: "@bug-1661" }, async ({ page, back }) => {
    await page.route("**/cloud_upload/**", (route) =>
      route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "No se pudo subir QA" }) }),
    );
    await abrirNuevoPase(page, back);

    await llenarSegundaPersona(page);
    await page.getByPlaceholder("Buscar tipo...").fill("Factura");
    await page.getByRole("button", { name: "Factura", exact: true }).click();
    await page.getByPlaceholder("Ej. BL-2026-001").fill("FAC-QA-1");
    await page.locator("label", { hasText: "Seleccionar archivo" }).locator('input[type="file"]').first().setInputFiles({
      name: "factura-qa.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4 QA"),
    });
    await expect(page.getByText("Subiendo...")).toBeHidden({ timeout: 10_000 });
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();
    const confirmar = page.getByRole("button", { name: "Confirmar y enviar" });
    if (await confirmar.isVisible()) await confirmar.click();
    await page.waitForTimeout(2_000);

    // Hoy el pase sale con la factura sin archivo, sin decir que la subida falló.
    for (const { payload } of back.llamadas(CREAR)) {
      for (const doc of payload.material.documentos) expect(doc.file_url).toBeTruthy();
    }
  });

  // TF-182
  test("con Desde después de Hasta no deja enviar el pase", { tag: "@bug-1751" }, async ({ page, back }) => {
    await abrirNuevoPase(page, back);

    await llenarSegundaPersona(page);
    await page.getByText("Rango de fechas").locator("..").getByRole("switch").click();
    // Primero Hasta (día 15) y después Desde (día 20): Desde no tiene mínimo.
    await page.getByRole("button", { name: "Selecciona una fecha" }).nth(1).click();
    await elegirDia(page, 15);
    await page.getByRole("button", { name: "Selecciona una fecha" }).first().click();
    await elegirDia(page, 20);
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();
    const confirmar = page.getByRole("button", { name: "Confirmar y enviar" });
    if (await confirmar.isVisible()) await confirmar.click();
    await page.waitForTimeout(2_000);

    expect(back.llamadas(CREAR)).toHaveLength(0);
  });
});
