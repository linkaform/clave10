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

/** Llena la segunda persona (nombre y correo) y la Factura / OC, que son obligatorios. */
async function llenarObligatorios(page: Page) {
  await page.getByPlaceholder("Nombre completo").fill("Proveedor Contacto QA");
  await page.getByPlaceholder("correo@empresa.com").nth(1).fill("proveedor.qa@ejemplo.com");
  await page.getByPlaceholder("Mín. 4 caracteres").fill("OC-QA-0001");
}

/** Quita la ubicación precargada con la X del campo Ubicación. */
async function quitarUbicacion(page: Page) {
  await page.locator("div.bg-blue-50").filter({ hasText: UBICACION }).getByRole("button").first().click();
  await expect(page.getByPlaceholder("Buscar ubicación...")).toBeVisible();
}

/** Así contesta el runner cuando el script lanza una excepción (HTTP 400). */
async function fallarCon(page: Page, option: string, mensaje: string) {
  await page.route("**/scripts/run/", async (route) => {
    if (route.request().postDataJSON()?.option !== option) return route.fallback();
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { msg: [mensaje] } } }),
    });
  });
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

    await llenarObligatorios(page);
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
    await llenarObligatorios(page);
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

    await llenarObligatorios(page);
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

  // TF-128
  test("sin ubicación no deja enviar el pase", { tag: "@bug-1751" }, async ({ page, back }) => {
    await abrirNuevoPase(page, back);

    await llenarObligatorios(page);
    await quitarUbicacion(page);
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();

    // Se da un momento para que abra la confirmación si la validación la deja pasar.
    await page.waitForTimeout(2_000);
    await expect(page.getByText("La ubicación es requerida.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Confirmar y enviar" })).toHaveCount(0);
  });

  // TF-129
  test("sin fecha hasta no deja enviar el pase", { tag: "@bug-1751" }, async ({ page, back }) => {
    await abrirNuevoPase(page, back);

    await llenarObligatorios(page);
    // Sin rango la fecha es opcional; "Hasta" solo se exige con el rango activo.
    await page.getByText("Rango de fechas").locator("..").getByRole("switch").click();
    await page.getByRole("button", { name: "Selecciona una fecha" }).first().click();
    await elegirDia15(page);
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();

    // Se da un momento para que abra la confirmación si la validación la deja pasar.
    await page.waitForTimeout(2_000);
    await expect(page.getByText("La fecha es requerida.")).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Confirmar y enviar" })).toHaveCount(0);
  });

  test("sin factura u orden de compra de 4 caracteres no deja enviar el pase", async ({ page, back }) => {
    await abrirNuevoPase(page, back);

    await llenarObligatorios(page);
    await page.getByPlaceholder("Mín. 4 caracteres").fill("OC-1");
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();

    await expect(page.getByText("Mínimo 4 caracteres.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Confirmar y enviar" })).toHaveCount(0);
  });

  // TF-130
  test("quitar el archivo de un documento conserva la fila", { tag: "@bug-1752" }, async ({ page, back }) => {
    await page.route("**/cloud_upload/", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ file: "https://f001.backblazeb2.com/file/qa/factura-qa.pdf", file_name: "factura-qa.pdf" }) }),
    );
    await abrirNuevoPase(page, back);

    await page.getByPlaceholder("Ej. BL-2026-001").fill("FAC-QA-1");
    await page.locator('input[type="file"]').first().setInputFiles({ name: "factura-qa.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%QA\n") });
    const chip = page.locator("span").filter({ hasText: "factura-qa.pdf" }).filter({ has: page.getByRole("button") }).last();
    await expect(chip).toBeVisible({ timeout: 10_000 });
    await chip.getByRole("button").click();

    // Hoy la X del archivo borra la fila completa del documento.
    await expect(page.getByPlaceholder("Ej. BL-2026-001")).toHaveValue("FAC-QA-1");
  });

  // TF-131
  test("el resumen muestra el material aunque solo traiga producto", { tag: "@bug-1753" }, async ({ page, back }) => {
    await abrirNuevoPase(page, back);

    await llenarObligatorios(page);
    await page.getByPlaceholder("Resina PET", { exact: true }).first().fill("Resina PET QA");
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();

    const confirmar = page.getByRole("button", { name: "Confirmar y enviar" });
    await expect(confirmar).toBeVisible({ timeout: 10_000 });
    // Hoy el resumen solo cuenta contenedor, sello, tipo, cantidad, peso y volumen.
    await expect(page.getByText("Sin materiales registrados")).toHaveCount(0);
  });

  // TF-132
  test("si el back rechaza el pase muestra su mensaje", { tag: "@bug-1662" }, async ({ page, back }) => {
    await abrirNuevoPase(page, back);
    // transportistas_sdk.py convierte el error de Sanic en excepción: el runner responde HTTP 400.
    await fallarCon(page, "create_pass_transportista", "No se pudo crear el pase: el andén no existe.");

    await llenarObligatorios(page);
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();
    await page.getByRole("button", { name: "Confirmar y enviar" }).click();

    // Primero que salga algún aviso; luego que traiga el mensaje del back (si no, el error muestra el texto real).
    const aviso = page.locator("[data-sonner-toast]").first();
    await expect(aviso).toBeVisible({ timeout: 10_000 });
    // Antes decía "Error 400": apiPost no leía el mensaje del runner. Corregido en 0a772960.
    await expect(aviso).toContainText(/el and.n no existe/);
  });

  // TF-181
  test("si falla la subida de un documento no deja enviar el pase sin él", { tag: "@bug-1661" }, async ({ page, back }) => {
    await page.route("**/cloud_upload/**", (route) =>
      route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "No se pudo subir QA" }) }),
    );
    await abrirNuevoPase(page, back);

    await llenarObligatorios(page);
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

    // Antes el pase salía con la factura sin archivo, sin decir que la subida falló. Corregido en deb14ae4.
    for (const { payload } of back.llamadas(CREAR)) {
      for (const doc of payload.material.documentos) expect(doc.file_url).toBeTruthy();
    }
  });

  // TF-182
  test("con Desde después de Hasta no deja enviar el pase", { tag: "@bug-1751" }, async ({ page, back }) => {
    await abrirNuevoPase(page, back);

    await llenarObligatorios(page);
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

  // TF-212
  test("con horario habilitado y sin slot no deja enviar el pase", { tag: "@bug-1887" }, async ({ page, back }) => {
    await abrirNuevoPase(page, back);

    await llenarSegundaPersona(page);
    await page.getByText("Habilitar horario").locator("..").getByRole("switch").click();
    await expect(page.getByText("Selecciona un slot")).toBeVisible();
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();

    // Se da un momento para que abra la confirmación si la validación la deja pasar.
    await page.waitForTimeout(2_000);
    // Hoy el slot (marcado obligatorio) no se valida: abre la confirmación sin horario.
    await expect(page.getByRole("button", { name: "Confirmar y enviar" })).toHaveCount(0);
  });

  // TF-213
  test("la lista de empleados pide los de la ubicación", { tag: "@bug-1888" }, async ({ page, back }) => {
    await abrirNuevoPase(page, back);

    const empleados = "transportistas_sdk.py:get_users_data";
    await expect.poll(() => back.llamadas(empleados).length, { timeout: 10_000 }).toBeGreaterThan(0);
    // transportistas_sdk.py filtra por "locations"; hoy el front manda "location" y la lista trae a todos.
    expect(back.llamadas(empleados).at(-1).locations).toEqual(expect.arrayContaining([UBICACION]));
  });

  // TF-575
  test("un correo mal escrito del proveedor no deja enviar el pase", { tag: "@bug-1751" }, async ({ page, back }) => {
    await abrirNuevoPase(page, back);
    await llenarObligatorios(page);
    await page.getByPlaceholder("correo@empresa.com").nth(1).fill("proveedor.qa.ejemplo.com");

    await page.getByRole("button", { name: "Enviar a proveedor" }).click();

    // Hoy el esquema solo pide que el correo no esté vacío: abre la confirmación y deja mandarlo.
    await page.waitForTimeout(1_500);
    await expect(page.getByRole("button", { name: "Confirmar y enviar" })).toHaveCount(0);
    expect(back.llamadas(CREAR)).toHaveLength(0);
  });

  // TF-576
  test("si el back no regresa folio el aviso no dice undefined", async ({ page, back }) => {
    await abrirNuevoPase(page, back);
    back.simular(CREAR, { success: true, response: { data: { status_code: 201, json: { id: "0000000000000000000000e1" } } } });
    await llenarObligatorios(page);

    await page.getByRole("button", { name: "Enviar a proveedor" }).click();
    await page.getByRole("button", { name: "Confirmar y enviar" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // El aviso no debe armar "Folio: undefined" cuando el back no manda folio.
    await expect(page.getByText(/undefined/)).toHaveCount(0);
  });

  // TF-260
  test("la empresa transportista y el teléfono del proveedor viajan en el pase", async ({ page, back }) => {
    await abrirNuevoPase(page, back);
    await llenarObligatorios(page);
    // El primer Teléfono es el de quien recibe; el segundo, el del proveedor.
    await page.getByPlaceholder("Teléfono").nth(1).fill("8112345678");
    await page.getByPlaceholder("Nombre de la empresa transportista").fill("Transportes QA");
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();
    await page.getByRole("button", { name: "Confirmar y enviar" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const { payload } = back.llamadas(CREAR)[0];
    expect(payload.empresa_transportista).toBe("Transportes QA");
    expect(String(payload.recibe_el_pase.telefono)).toContain("8112345678");
  });

  // TF-261
  test("el proveedor y la orden de compra del material viajan en el pase", async ({ page, back }) => {
    await abrirNuevoPase(page, back);
    await llenarObligatorios(page);
    await page.getByPlaceholder("Extraído del documento...").fill("Proveedor Material QA");
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();
    await page.getByRole("button", { name: "Confirmar y enviar" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].payload.material).toMatchObject({ proveedor_cliente: "Proveedor Material QA", orden_compra: "OC-QA-0001" });
  });

  // TF-456
  test("cambiar quien recibe manda el empleado elegido con su correo y teléfono", async ({ page, back }) => {
    await abrirNuevoPase(page, back);
    await llenarObligatorios(page);
    // Empleado QA sale de get_users_data.
    await page.getByRole("button", { name: "Cambiar", exact: true }).click();
    await page.getByPlaceholder("Buscar empleado...").fill("Empleado");
    await page.getByRole("button", { name: /Empleado QA/ }).first().click();
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();
    await page.getByRole("button", { name: "Confirmar y enviar" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].payload.crea_el_pase).toMatchObject({
      nombre: "Empleado QA",
      email: "empleado.qa@ejemplo.com",
      telefono: "+528100000000",
    });
  });

  // TF-457
  test("el horario y el andén de recolección y el teléfono del transporte viajan en el pase", async ({ page, back }) => {
    await abrirNuevoPase(page, back);
    await page.getByRole("button", { name: /Recolección de materia prima/ }).click();
    await llenarObligatorios(page);
    await page.getByPlaceholder("Buscar o escribir proveedor...").fill("Proveedor QA");
    await page.getByRole("button", { name: "Proveedor QA", exact: true }).click();
    await page.getByRole("button", { name: "Selecciona una fecha" }).first().click();
    await elegirDia15(page);
    await page.getByRole("combobox").filter({ hasText: "Seleccionar..." }).first().click();
    await page.getByRole("option", { name: "08:00-10:00", exact: true }).click();
    await page.getByPlaceholder("Opcional").first().fill("Andén R QA");
    await page.getByPlaceholder("Contacto en transportista").fill("Transportista QA");
    await page.getByPlaceholder("transportista@empresa.com").fill("transportista.qa@ejemplo.com");
    // El teléfono del transporte es el último de la página.
    await page.getByPlaceholder("Teléfono").last().fill("8112345678");
    await page.getByRole("button", { name: "Enviar a transportista" }).click();
    await page.getByRole("button", { name: "Confirmar y enviar" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const { lugar_recoleccion } = back.llamadas(CREAR)[0].payload;
    expect(lugar_recoleccion).toMatchObject({ horario: "08:00-10:00", anden: "Andén R QA" });
    expect(lugar_recoleccion.transporte.telefono).toContain("8112345678");
  });

  // TF-458
  test("el área de entrega elegida viaja en el pase", async ({ page, back }) => {
    await abrirNuevoPase(page, back);
    await llenarObligatorios(page);
    // Recepción QA es el área de Planta Monterrey en get_location_data.
    await page.getByPlaceholder("Buscar área...").click();
    await page.getByRole("button", { name: "Recepción QA", exact: true }).click();
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();
    await page.getByRole("button", { name: "Confirmar y enviar" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].payload.lugar_entrega_recepcion).toMatchObject({ ubicacion: UBICACION, area: "Recepción QA" });
  });

  // TF-459
  test("listo después de crear el pase deja el formulario limpio", { tag: "@bug-1937" }, async ({ page, back }) => {
    await abrirNuevoPase(page, back);
    await llenarObligatorios(page);
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();
    await page.getByRole("button", { name: "Confirmar y enviar" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    await expect(page.getByText("Folio 999-1")).toBeVisible({ timeout: 10_000 });
    await page.getByRole("button", { name: "Listo" }).click();

    // Hoy el formulario conserva lo capturado y es fácil reenviar el mismo pase.
    await expect(page.getByPlaceholder("Nombre completo")).toHaveValue("");
    await expect(page.getByPlaceholder("Mín. 4 caracteres")).toHaveValue("");
  });

  // TF-262
  test("el andén de entrega elegido viaja en el pase", async ({ page, back }) => {
    await abrirNuevoPase(page, back);
    await llenarObligatorios(page);
    await page.getByRole("combobox").filter({ hasText: "Seleccionar andén..." }).click();
    await page.getByRole("option", { name: "Andén QA 2", exact: true }).click();
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();
    await page.getByRole("button", { name: "Confirmar y enviar" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].payload.lugar_entrega_recepcion).toMatchObject({ ubicacion: UBICACION, anden: "Andén QA 2" });
  });

  // TF-263
  test("copiar url copia la liga del pase creado", async ({ page, back, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await abrirNuevoPase(page, back);
    await llenarObligatorios(page);
    await page.getByRole("button", { name: "Enviar a proveedor" }).click();
    await page.getByRole("button", { name: "Confirmar y enviar" }).click();
    await expect(page.getByText("Folio 999-1")).toBeVisible({ timeout: 10_000 });

    await page.getByRole("button", { name: "Copiar URL" }).click();

    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText()), { timeout: 5_000 })
      .toContain("/transportistas/preview/transportista/0000000000000000000000e1");
  });
});
