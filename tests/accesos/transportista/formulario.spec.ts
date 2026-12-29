import { test, expect, abrir } from "../../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../../support/mock-back";

/**
 * accesos/transportista · formulario: las etapas del detalle de una visita de
 * Control de patio (/dashboard/accesos/transportista/[id]): inspección de
 * sello, pasar a Carga / Descarga y terminar el proceso. La visita, la
 * configuración de etapas y los andenes salen de respuestas guardadas (visita
 * BT-QA-1 en inspección de entrada, con un remolque, la inspección del tractor
 * y el sello del remolque hechos) y todas las escrituras se simulan.
 */
const RUTA = "accesos/transportista";
const VISITA = "transportistas_sdk__get_bitac_transportista_record";
const GUARDAR = "transportistas_sdk.py:save_bitac_transportista_record";
const SELLO = "transportistas_sdk.py:save_inspecciones_sello";
const ID = "0000000000000000000000f1";
const OK = { success: true, response: { data: { status_code: 200, msg: "OK" } } };

// Documentos como los regresa el back (un grupo por tipo); el front los aplana
// en documentos_adicionales. En PDF: next/image solo acepta los dominios de next.config.ts.
const DOCUMENTOS = [
  { tipo: "factura", documento: [{ file_name: "factura-qa.pdf", file_url: "https://f001.backblazeb2.com/file/qa/factura-qa.pdf" }] },
  { tipo: "remision", documento: [{ file_name: "remision-qa.pdf", file_url: "https://f001.backblazeb2.com/file/qa/remision-qa.pdf" }] },
];

const remolque = (n: number) => ({
  tipo_remolque: "Caja seca",
  no_sello: `SELLO-QA-${n}`,
  no_caja: `CAJA-QA-${n}`,
  placas_caja: `QA-78${n}`,
  color: null,
  comentarios: null,
});

/**
 * Abre el detalle de la visita; `cambios` modifica la visita guardada antes de
 * responder y `formas` son las formas de inspección que regresa get_form_fields.
 */
async function abrirVisita(page: Page, back: Back, cambios?: (visita: any) => void, formas: any[] = []) {
  back.simularDesde(
    RUTA,
    [
      "script_turnos__load_shift",
      VISITA,
      "transportistas_sdk__get_config_flujo_transportistas",
      "transportistas_sdk__get_andenes",
    ],
    cambios ? { [VISITA]: cambios } : {},
  );
  // Formas de inspección de la ubicación: sin ellas el modal de sello dice que
  // no pudo cargar. Con formas vacías el modal usa sus puntos por omisión.
  back.simular("transportistas_sdk.py:get_formas_inspeccion_transportista", {
    success: true,
    response: { data: { tractor: "forma-tractor-qa", contenedor: "forma-contenedor-qa", sello: "forma-sello-qa" } },
  });
  back.simular("transportistas_sdk.py:get_form_fields", { success: true, response: { data: formas } });
  await abrir(page, `accesos/transportista/${ID}`);
  // Mientras llegan las lecturas reales (encabezado, puntos de inspección) la
  // página se queda en el spinner; tras un update de prod puede pasar de 30 s.
  await expect(page.getByText("BT-QA-1").first()).toBeVisible({ timeout: 45_000 });
}

const INSPECCION = "transportistas_sdk.py:save_inspecciones";

/**
 * Forma del tractor con un solo punto (radio Sí/No) seguido de su comentario y
 * su evidencia, como la regresa get_form_fields. `evidenciaRequerida` marca la
 * evidencia como obligatoria en Linkaform.
 */
const formaTractor = (evidenciaRequerida = false) => ({
  form_id: "forma-tractor-qa",
  pages: [{
    page_name: "Tractor",
    fields: [
      { field_id: "punto-qa-1", label: "1. Parachoques QA", field_type: "radio", options: [{ label: "Sí", value: "si" }, { label: "No", value: "no" }] },
      { field_id: "comentario-qa-1", label: "Comentario", field_type: "textarea", options: [] },
      { field_id: "evidencia-qa-1", label: "Evidencia", field_type: "images", options: [], required: evidenciaRequerida },
    ],
  }],
});

/**
 * Abre la visita sin la inspección del tractor (solo el sello hecho) y abre
 * Realizar inspección; regresa el modal (la página tiene otro botón Guardar).
 */
async function abrirInspeccionEntrada(page: Page, back: Back, evidenciaRequerida = false) {
  await abrirVisita(page, back, (visita) => {
    visita.inspecciones = visita.inspecciones.filter((i: any) => i.tipo !== "tractor");
  }, [formaTractor(evidenciaRequerida)]);
  await page.getByRole("button", { name: "Realizar inspección", exact: true }).click();
  const modal = page.locator("div.fixed.inset-0").filter({ hasText: "Parachoques QA" });
  await expect(modal).toBeVisible({ timeout: 10_000 });
  return modal;
}

/** Imagen mínima para la captura sin cámara; la subida a cloud_upload se simula. */
const FOTO_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const FOTO_SUBIDA = { file: "https://f001.backblazeb2.com/file/qa/carta-porte-qa.png", file_name: "carta-porte-qa.png" };

/** Toma una foto de "Documento de carga" subiendo una imagen (el navegador de pruebas no tiene cámara). */
async function capturarDocumentoDeCarga(page: Page) {
  await page.route("**/cloud_upload/", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(FOTO_SUBIDA) }),
  );
  await page.getByRole("button", { name: "Tomar foto a otro documento" }).click();
  await page.getByRole("button", { name: "Documento de carga" }).click();
  // El input de la captura es el único con capture="environment" (hay otro de imagen en la página).
  await page.locator('input[type="file"][capture="environment"]').setInputFiles({ name: "carta-porte-qa.png", mimeType: "image/png", buffer: FOTO_PNG });
  await expect(page.getByRole("button", { name: /Guardar documentos \(1\)/ })).toBeEnabled({ timeout: 10_000 });
}

const INE_SUBIDA = { file: "https://f001.backblazeb2.com/file/qa/ine-qa.png", file_name: "ine-qa.png" };

/**
 * Abre el selector de la identificación del conductor (`boton` es IDENTIFICACIÓN
 * o, si ya tiene imagen, Licencia) y sube una imagen nueva; con `falla` la subida
 * a cloud_upload responde con error.
 */
async function subirIdentificacion(page: Page, boton: string, falla = false) {
  await page.route("**/cloud_upload/", (route) =>
    falla
      ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" })
      : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(INE_SUBIDA) }),
  );
  await page.getByRole("button", { name: boton, exact: true }).click();
  const selector = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Subir nueva imagen/ }).click();
  await (await selector).setFiles({ name: "ine-qa.png", mimeType: "image/png", buffer: FOTO_PNG });
}

const ANALIZAR = "ocr_docs_sdk.py:ocr_acceso_transportista";

/** Respuesta de la IA: `detectados` son las ligas con el tipo que reconoció; sin datos para llenar el formulario. */
const respuestaIA = (detectados: { url: string; tipo: string }[]) => ({
  success: true,
  response: { data: { status_code: 200, data: { documentos_detectados: detectados } } },
});

test.describe("accesos/transportista · formulario", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-029
  test("con material sobre el vehículo se puede pasar a Carga / Descarga al terminar el sello", { tag: "@bug-1664" }, async ({ page, back }) => {
    await abrirVisita(page, back, (visita) => {
      // Material sin remolque: el detalle arma una unidad "solo vehículo", que no lleva sello.
      visita.materiales.push({ ...visita.materiales[0], lugar: "vehiculo", no_referencia: null, producto: "Producto en vehículo QA" });
    });

    // Antes el total del sello contaba la unidad "solo vehículo" (1 de 2) y el botón no aparecía.
    // Corregido en 95f9b485.
    await expect(page.getByRole("button", { name: "Pasar a etapa · Carga / Descarga" })).toBeVisible();
  });

  // TF-030
  test("la inspección de sello solo manda las unidades que faltaban", { tag: "@bug-1665" }, async ({ page, back }) => {
    back.simular(SELLO, OK);
    await abrirVisita(page, back, (visita) => {
      visita.remolques = [remolque(1), remolque(2)];
    });

    await page.getByRole("button", { name: "Realizar inspección de sello" }).click();
    // El modal abre en el remolque principal, que ya tiene su sello.
    await page.getByRole("button", { name: "Siguiente · Remolque #2" }).click();
    await page.getByRole("checkbox", { name: /No aplica/ }).click();
    await page.getByRole("button", { name: "Guardar", exact: true }).filter({ visible: true }).click();

    await expect.poll(() => back.llamadas(SELLO).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(SELLO);
    // Antes también mandaba el remolque 1, que ya tenía su sello, y lo duplicaba.
    // Corregido en 596dbd46.
    expect(body.inspecciones.map((i: any) => i.unidad)).toEqual([2]);
  });

  // TF-031
  test("pasar a Carga / Descarga manda el estatus y el andén elegido", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await abrirVisita(page, back);

    await page.getByRole("button", { name: "Pasar a etapa · Carga / Descarga" }).click();
    await page.getByRole("button", { name: "Andén QA 1" }).click();
    await page.getByRole("button", { name: "Confirmar y pasar a Carga / Descarga" }).click();

    await expect.poll(() => back.llamadas(GUARDAR).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(GUARDAR);
    expect(body.record_id).toBe(ID);
    expect(body.payload).toEqual({ estatus: "carga_/_descarga", anden: "Andén QA 1" });
  });

  // TF-032
  test("terminar el proceso manda el estatus terminado", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await abrirVisita(page, back, (visita) => {
      visita.estatus = "inspeccion_salida";
      visita.inspecciones.push({ tipo: "salida_tractor" });
    });

    await page.getByRole("button", { name: "Terminar proceso · Dar salida" }).click();

    await expect.poll(() => back.llamadas(GUARDAR).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(GUARDAR);
    expect(body.record_id).toBe(ID);
    expect(body.payload).toEqual({ estatus: "terminado" });
  });

  // TF-561
  test("la miga transportistas regresa al control de patio", { tag: "@bug-1965" }, async ({ page, back }) => {
    await abrirVisita(page, back);

    await page.locator("span.cursor-pointer").filter({ hasText: /^Transportistas$/ }).click();

    // Hoy las migas son texto con cursor de mano: no llevan a ningún lado.
    await expect(page).toHaveURL(/\/dashboard\/bitacoras_transportistas/, { timeout: 10_000 });
  });

  // TF-562
  test("enviar aviso con un correo mal escrito no manda nada", { tag: "@bug-1966" }, async ({ page, back }) => {
    const AVISO = "transportistas_sdk.py:send_aviso_correo_transportista";
    back.simular(AVISO, OK);
    await abrirVisita(page, back, (visita) => (visita.estatus = "terminado"));

    await page.getByPlaceholder("correo1@ejemplo.com, correo2@ejemplo.com").fill("almacen.qa.test");
    await page.getByRole("button", { name: "Enviar aviso", exact: true }).click();

    // Hoy solo revisa que haya texto: manda el correo inválido y dice "Aviso enviado".
    await page.waitForTimeout(2_000);
    expect(back.llamadas(AVISO)).toHaveLength(0);
  });

  // TF-563
  test("si el aviso por correo falla dice el motivo del back", { tag: "@bug-1966" }, async ({ page, back }) => {
    // Así contesta el runner cuando el script lanza LKFException (HTTP 400).
    await page.route("**/scripts/run/", async (route) => {
      if (route.request().postDataJSON()?.option !== "send_aviso_correo_transportista") return route.fallback();
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { msg: ["Servidor de correo QA no disponible"] } } }),
      });
    });
    await abrirVisita(page, back, (visita) => (visita.estatus = "terminado"));

    await page.getByPlaceholder("correo1@ejemplo.com, correo2@ejemplo.com").fill("almacen@qa.test");
    await page.getByRole("button", { name: "Enviar aviso", exact: true }).click();

    // Hoy el catch ignora el mensaje que ya trae apiPost: dice "Error al enviar el aviso".
    await expect(page.getByText(/Servidor de correo QA no disponible/)).toBeVisible({ timeout: 10_000 });
  });

  // TF-064
  test("eliminar un documento manda su índice", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await abrirVisita(page, back, (visita) => (visita.documentos = structuredClone(DOCUMENTOS)));

    await page.getByRole("button", { name: "Eliminar remision-qa.pdf" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Eliminar", exact: true }).click();

    await expect.poll(() => back.llamadas(GUARDAR).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(GUARDAR);
    expect(body.record_id).toBe(ID);
    expect(body.seccion).toBe("documentos");
    expect(body.payload).toEqual({ delete_documentos: [1] });
  });

  // TF-065
  test("un doble clic en eliminar solo borra un documento", { tag: "@bug-1709" }, async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await abrirVisita(page, back, (visita) => (visita.documentos = structuredClone(DOCUMENTOS)));

    // Antes el primer clic quitaba el documento de la lista antes de que respondiera
    // el back y el segundo caía en el botón del documento que subía a su lugar.
    // El doble clic se corrigió en c407e8fb y la confirmación en 5e739667 (2612-1709).
    await page.getByRole("button", { name: "Eliminar factura-qa.pdf" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Eliminar", exact: true }).dblclick();

    await expect.poll(() => back.llamadas(GUARDAR).length, { timeout: 10_000 }).toBeGreaterThan(0);
    await page.waitForTimeout(2_000);
    expect(back.llamadas(GUARDAR)).toHaveLength(1);
  });

  // TF-264
  test("eliminar un documento pide confirmación antes de borrarlo", { tag: "@bug-1709" }, async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await abrirVisita(page, back, (visita) => (visita.documentos = structuredClone(DOCUMENTOS)));

    await page.getByRole("button", { name: "Eliminar remision-qa.pdf" }).click();

    // Un solo clic no debe borrar: primero pregunta.
    await page.waitForTimeout(2_000);
    // Hoy no pregunta: el clic manda delete_documentos de inmediato.
    expect(back.llamadas(GUARDAR)).toHaveLength(0);
    await expect(page.getByRole("alertdialog").or(page.getByRole("dialog"))).toBeVisible();
  });

  // TF-136
  test("guardar documentos manda la foto con su tipo", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await abrirVisita(page, back);

    await capturarDocumentoDeCarga(page);
    await page.getByRole("button", { name: /Guardar documentos \(1\)/ }).click();

    await expect.poll(() => back.llamadas(GUARDAR).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(GUARDAR);
    expect(body.record_id).toBe(ID);
    expect(body.seccion).toBe("documentos");
    expect(body.payload).toEqual({
      documentos_adicionales: [{ file_url: FOTO_SUBIDA.file, file_name: FOTO_SUBIDA.file_name, tipo: "factura_orden_compra", index: null }],
    });
  });

  // TF-137
  test("si guardar documentos falla conserva la foto para reintentar", async ({ page, back }) => {
    await abrirVisita(page, back);
    // Así contesta el runner cuando el script lanza una excepción (HTTP 400).
    await page.route("**/scripts/run/", async (route) => {
      if (route.request().postDataJSON()?.option !== "save_bitac_transportista_record") return route.fallback();
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { msg: ["No se pudo guardar la bitácora."] } } }),
      });
    });

    await capturarDocumentoDeCarga(page);
    await page.getByRole("button", { name: /Guardar documentos \(1\)/ }).click();

    await expect(page.getByText("No se pudo guardar la bitácora.")).toBeVisible({ timeout: 10_000 });
    // La foto sigue pendiente: se puede volver a guardar.
    await expect(page.getByRole("button", { name: /Guardar documentos \(1\)/ })).toBeEnabled();
  });

  // TF-467
  test("subir una identificación nueva la manda como identificación del chofer", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await abrirVisita(page, back);

    await subirIdentificacion(page, "IDENTIFICACIÓN");

    await expect.poll(() => back.llamadas(GUARDAR).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(GUARDAR);
    expect(body.record_id).toBe(ID);
    expect(body.seccion).toBe("documentos");
    // Sin identificación en el registro va como documento nuevo.
    expect(body.payload).toEqual({
      documentos_adicionales: { file_url: INE_SUBIDA.file, file_name: INE_SUBIDA.file_name, tipo: "identificacion_chofer", index: null },
    });
    await expect(page.getByText("Imagen actualizada")).toBeVisible();
  });

  // TF-468
  test("subir otra identificación reemplaza la que ya tenía el registro", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await abrirVisita(page, back, (visita) => {
      visita.documentos = [
        structuredClone(DOCUMENTOS[0]),
        { tipo: "identificacion_chofer", documento: [{ file_name: "ine-anterior-qa.png", file_url: "https://f001.backblazeb2.com/file/qa/ine-anterior-qa.png" }] },
      ];
    });

    // Con imagen, el botón de la identificación se nombra por su foto.
    await subirIdentificacion(page, "Licencia");

    await expect.poll(() => back.llamadas(GUARDAR).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(GUARDAR);
    // Va al índice de la identificación anterior en lugar de agregar otra.
    expect(body.payload).toEqual({
      documentos_adicionales: { file_url: INE_SUBIDA.file, file_name: INE_SUBIDA.file_name, tipo: "identificacion_chofer", index: 1 },
    });
  });

  // TF-469
  test("elegir un documento del registro como identificación manda ese documento con su índice", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await abrirVisita(page, back, (visita) => (visita.documentos = structuredClone(DOCUMENTOS)));

    await page.getByRole("button", { name: "IDENTIFICACIÓN", exact: true }).click();
    // El selector va en un portal encima de la página, que también lista los documentos.
    const selector = page.locator("div.fixed.inset-0").filter({ hasText: "Del registro" });
    await selector.getByRole("button", { name: /remision-qa\.pdf/ }).click();

    await expect.poll(() => back.llamadas(GUARDAR).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(GUARDAR);
    expect(body.seccion).toBe("documentos");
    // Reusa el documento en su mismo índice y le pone el tipo de identificación.
    expect(body.payload).toEqual({
      documentos_adicionales: {
        file_url: "https://f001.backblazeb2.com/file/qa/remision-qa.pdf",
        file_name: "remision-qa.pdf",
        tipo: "identificacion_chofer",
        index: 1,
      },
    });
  });

  // TF-470
  test("si falla la subida de la identificación avisa y no guarda nada", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await abrirVisita(page, back);

    await subirIdentificacion(page, "IDENTIFICACIÓN", true);

    await expect(page.getByText("Error al subir la imagen")).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(2_000);
    expect(back.llamadas(GUARDAR)).toHaveLength(0);
  });

  // TF-162
  test("editar el sello esperado conserva la inspección de materiales", { tag: "@bug-1781" }, async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await abrirVisita(page, back, (visita) => {
      visita.remolques = [remolque(1), remolque(2)];
      // Material ya inspeccionado: 8 buenas y 2 dañadas de 10.
      Object.assign(visita.materiales[0], {
        cantidad_fisica: "10",
        cantidad_buena: "8",
        cantidad_danada: "2",
        cantidad_faltante: "0",
        comentario: "Dos cajas golpeadas QA",
      });
    });

    await page.getByRole("button", { name: "Realizar inspección de sello" }).click();
    // El modal abre en el remolque principal, que ya tiene su sello y no ofrece el lápiz.
    await page.getByRole("button", { name: "Remolque #2", exact: true }).click();
    await page.getByRole("button", { name: "Editar sello esperado" }).click();
    await page.getByLabel("Nuevo sello esperado").fill("SELLO-QA-9");
    await page.getByRole("button", { name: "Guardar sello esperado" }).click();

    await expect.poll(() => back.llamadas(GUARDAR).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(GUARDAR);
    // El back reescribe cada fila de material completa: lo que no llega queda vacío.
    // Antes el front no mandaba la inspección y se perdía. Corregido en 8325674a.
    expect(body.payload.materiales[0]).toMatchObject({
      cant_buena: "8",
      cant_danada: "2",
      cant_faltante: "0",
      comentario: "Dos cajas golpeadas QA",
    });
  });

  // TF-163
  test("si falla la subida de la evidencia del sello lo avisa", { tag: "@bug-1780" }, async ({ page, back }) => {
    await page.route("**/cloud_upload/**", (route) =>
      route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "No se pudo subir QA" }) }),
    );
    await abrirVisita(page, back, (visita) => {
      visita.remolques = [remolque(1), remolque(2)];
    });

    await page.getByRole("button", { name: "Realizar inspección de sello" }).click();
    await page.getByRole("button", { name: "Siguiente · Remolque #2" }).click();
    // Que el aviso que se espera no sea uno que ya estaba antes de subir la foto.
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 10_000 });
    const selector = page.waitForEvent("filechooser");
    // El botón del espacio de foto no tiene nombre: se busca junto a su título.
    await page.getByText("1. Foto del sello", { exact: true }).locator("xpath=..").getByRole("button").click();
    // PNG de 1x1.
    await (await selector).setFiles({
      name: "sello-qa.png",
      mimeType: "image/png",
      buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"),
    });

    // Antes la subida fallaba sin aviso y el espacio de la foto quedaba vacío.
    // Corregido en cf23c918.
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
  });

  // TF-530
  test("analizar con ia manda los documentos del registro con su tipo como pista", async ({ page, back }) => {
    back.simular(ANALIZAR, respuestaIA([]));
    await abrirVisita(page, back, (visita) => (visita.documentos = structuredClone(DOCUMENTOS)));

    await page.getByRole("button", { name: "Analizar con IA" }).click();

    await expect.poll(() => back.llamadas(ANALIZAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(ANALIZAR)[0].image_source).toEqual([
      { file_url: DOCUMENTOS[0].documento[0].file_url, file_name: "factura-qa.pdf", tipo_hint: "factura" },
      { file_url: DOCUMENTOS[1].documento[0].file_url, file_name: "remision-qa.pdf", tipo_hint: "remision" },
    ]);
    await expect(page.getByText("Análisis completado, sin documentos por clasificar")).toBeVisible({ timeout: 10_000 });
  });

  // TF-531
  test("el tipo que detecta la ia queda pendiente y se guarda con guardar cambios", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    const remision = DOCUMENTOS[1].documento[0];
    back.simular(ANALIZAR, respuestaIA([{ url: remision.file_url, tipo: "carta_porte" }]));
    await abrirVisita(page, back, (visita) => (visita.documentos = structuredClone(DOCUMENTOS)));

    await page.getByRole("button", { name: "Analizar con IA" }).click();
    await expect(page.getByText("Documentos analizados — revisa y guarda los cambios pendientes")).toBeVisible({ timeout: 10_000 });
    // Ya no se autoguarda: el tipo queda como cambio pendiente.
    expect(back.llamadas(GUARDAR)).toHaveLength(0);
    await page.getByRole("button", { name: "Guardar cambios" }).click();

    await expect.poll(() => back.llamadas(GUARDAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(GUARDAR)[0].payload.documentos_adicionales).toEqual([
      { tipo: "carta_porte", file_url: remision.file_url, file_name: "remision-qa.pdf", index: 1 },
    ]);
  });

  // TF-200
  test("el detalle muestra la fecha y hora de descarga", { tag: "@bug-1834" }, async ({ page, back }) => {
    await abrirVisita(page, back, (visita) => {
      // "Lugar de entrega / recepción" solo se muestra si la operación no es entrega.
      visita.tipo_de_operacion = "recoleccion";
      visita.estatus = "carga_/_descarga";
      visita.fecha_hora_descarga = "2026-11-26 09:30:00";
    });

    const descarga = page.locator("div").filter({ has: page.getByText("Fecha y Hora de Descarga", { exact: true }) }).last();
    await expect(descarga).toBeVisible();
    // Antes el campo estaba fijo en null y decía "Sin información" aunque el back mandara la fecha.
  // Corregido en 21b69163.
    await expect(descarga).toContainText(/0?9:30/);
  });

  // TF-255
  test("enviar aviso por correo manda el registro y los correos", async ({ page, back }) => {
    const AVISO = "transportistas_sdk.py:send_aviso_correo_transportista";
    back.simular(AVISO, OK);
    await abrirVisita(page, back, (visita) => (visita.estatus = "terminado"));

    await page.getByPlaceholder("correo1@ejemplo.com, correo2@ejemplo.com").fill("almacen@qa.test, calidad@qa.test");
    await page.getByRole("button", { name: "Enviar aviso", exact: true }).click();

    await expect.poll(() => back.llamadas(AVISO).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(AVISO)[0]).toMatchObject({ record_id: ID, email_to: ["almacen@qa.test", "calidad@qa.test"] });
    await expect(page.getByText("Aviso enviado")).toBeVisible({ timeout: 10_000 });
  });

  // TF-256
  test("enviar aviso sin correo pide escribir uno y no manda nada", async ({ page, back }) => {
    const AVISO = "transportistas_sdk.py:send_aviso_correo_transportista";
    back.simular(AVISO, OK);
    await abrirVisita(page, back, (visita) => (visita.estatus = "terminado"));

    await page.getByRole("button", { name: "Enviar aviso", exact: true }).click();

    await expect(page.getByText("Escribe al menos un correo")).toBeVisible({ timeout: 10_000 });
    expect(back.llamadas(AVISO)).toHaveLength(0);
  });

  // TF-365
  test("guardar la inspección de entrada manda cada punto del tractor con su resultado", async ({ page, back }) => {
    back.simular(INSPECCION, OK);
    const modal = await abrirInspeccionEntrada(page, back);
    await modal.getByRole("button", { name: "No", exact: true }).click();
    await modal.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect.poll(() => back.llamadas(INSPECCION).length, { timeout: 10_000 }).toBe(1);
    const { record_id, inspecciones } = back.llamadas(INSPECCION)[0];
    expect(record_id).toBe(ID);
    expect(inspecciones[0]).toMatchObject({
      tipo: "tractor",
      form_id: "forma-tractor-qa",
      puntos: [expect.objectContaining({ field_id: "punto-qa-1", resultado: "no", evidencia_field_id: "evidencia-qa-1" })],
    });
  });

  // TF-366
  test("con evidencia obligatoria sin foto no guarda la inspección y dice qué falta", async ({ page, back }) => {
    back.simular(INSPECCION, OK);
    const modal = await abrirInspeccionEntrada(page, back, true);
    await modal.getByRole("button", { name: "No", exact: true }).click();
    await modal.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect(page.getByText(/"Parachoques QA": falta subir evidencia/)).toBeVisible({ timeout: 10_000 });
    expect(back.llamadas(INSPECCION)).toHaveLength(0);
  });

  // TF-367
  test("la tarjeta de inspección de entrada dice si falta o si ya se completó", async ({ page, back }) => {
    // Sin la inspección del tractor: pendiente.
    await abrirVisita(page, back, (visita) => {
      visita.inspecciones = visita.inspecciones.filter((i: any) => i.tipo !== "tractor");
    });
    const tarjeta = page.locator("div.rounded-xl").filter({ has: page.getByText("Inspección de entrada", { exact: true }) }).last();
    await expect(tarjeta).toContainText("Pendiente");
    await expect(tarjeta).toContainText(/0\s*de 1 secciones/);
    await expect(tarjeta.getByRole("button", { name: "Realizar inspección" })).toBeVisible();

    // Con la inspección del tractor (la visita guardada): completada.
    await abrirVisita(page, back);
    await expect(tarjeta).toContainText("Completada");
    await expect(tarjeta).toContainText(/1\s*de 1 secciones/);
    await expect(tarjeta.getByRole("button", { name: "Ver inspección" })).toBeVisible();
  });

  // TF-373
  test("en la etapa de salida guardar la inspección de salida manda el tractor como salida_tractor", async ({ page, back }) => {
    back.simular(INSPECCION, OK);
    await abrirVisita(page, back, (visita) => {
      visita.estatus = "inspeccion_salida";
    }, [formaTractor()]);
    const tarjeta = page.locator("div.rounded-xl").filter({ has: page.getByText("Inspección de salida", { exact: true }) }).last();
    await tarjeta.getByRole("button", { name: "Realizar inspección" }).click();
    const modal = page.locator("div.fixed.inset-0").filter({ hasText: "Inspección De Salida" });
    await modal.getByRole("button", { name: "Sí", exact: true }).click({ timeout: 10_000 });
    await modal.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect.poll(() => back.llamadas(INSPECCION).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(INSPECCION)[0].inspecciones[0]).toMatchObject({
      tipo: "salida_tractor",
      form_id: "forma-tractor-qa",
      puntos: [expect.objectContaining({ field_id: "punto-qa-1", resultado: "si" })],
    });
  });

  // TF-374
  test("la tarjeta de inspección de salida solo sale en la etapa de salida y dice si ya se completó", async ({ page, back }) => {
    const tarjeta = page.locator("div.rounded-xl").filter({ has: page.getByText("Inspección de salida", { exact: true }) }).last();
    // En inspección de entrada (la visita guardada) todavía no aparece.
    await abrirVisita(page, back);
    await expect(page.getByText("Inspección de salida", { exact: true })).toHaveCount(0);

    // En la etapa de salida, sin inspección: pendiente.
    await abrirVisita(page, back, (visita) => {
      visita.estatus = "inspeccion_salida";
    });
    await expect(tarjeta).toContainText("Pendiente");
    await expect(tarjeta).toContainText(/0\s*de 1 secciones/);

    // Con salida_tractor hecho: completada.
    await abrirVisita(page, back, (visita) => {
      visita.estatus = "inspeccion_salida";
      visita.inspecciones.push({ tipo: "salida_tractor" });
    });
    await expect(tarjeta).toContainText("Completada");
    await expect(tarjeta).toContainText(/1\s*de 1 secciones/);
  });
});
