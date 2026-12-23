import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * bitacoras · formulario: lo que manda cada acción de Entradas & Salidas al
 * back y lo que muestra con su respuesta. La lista y los KPIs salen de
 * respuestas guardadas (dos visitantes dentro, el primero con gafete) y
 * todas las escrituras se simulan: nunca se da salida ni se toca un gafete
 * de verdad.
 */
const DO_OUT = "script_turnos.py:do_out";
const SALIDA_MASIVA = "script_turnos.py:force_quit_all_persons";
const GAFETE = "script_turnos.py:assing_gafete";
const AGREGAR = "script_turnos.py:update_bitacora_entrada";
const OK = { success: true, response: { data: { status_code: 202, json: {} } } };

const LISTA = "script_turnos.py:list_bitacora2";
const CAMPOS = "script_turnos.py:get_search_fields";
/** Campos del buscador como los arma el back (bitacora_search_fields, pestaña Personal). */
const CAMPOS_BUSCADOR = {
  success: true,
  response: {
    data: [
      { key: "folio", label: "Folio", type: "text" },
      { key: "nombre_visitante", label: "Visitante", type: "text" },
      { key: "contratista", label: "Empresa", type: "text" },
      { key: "status", label: "Estatus", type: "enum", options: [{ value: "entrada", label: "Entrada" }, { value: "salida", label: "Salida" }] },
      { key: "perfil_visita", label: "Perfil", type: "text" },
      { key: "visita_a", label: "Visita a", type: "text" },
      { key: "caseta", label: "Caseta", type: "text" },
    ],
  },
};

/** ¿La última lista pidió el filtro del panel `key` con `valor`? Viajan en dynamic_filters como [{ key, value }]. */
const pidioFiltro = (back: Back, key: string, valor: string) =>
  (back.llamadas(LISTA).at(-1)?.dynamic_filters ?? []).some((f: any) => f.key === key && f.value?.includes(valor));

/** Sugerencia del buscador cuyo texto es exactamente `texto` (h-9: las tarjetas también son cursor-pointer). */
const sugerencia = (page: Page, texto: RegExp) =>
  page.locator("div.cursor-pointer.h-9").filter({ has: page.locator("span").filter({ hasText: texto }) });

const UNO = "Visitante QA Uno";
const DOS = "Visitante QA Dos";

/** Tarjeta de la vista de fotos: el div más chico con el nombre y su casilla. */
function tarjeta(page: Page, nombre: string) {
  return page
    .locator("div")
    .filter({ has: page.getByText(nombre, { exact: true }) })
    .filter({ has: page.getByRole("checkbox") })
    .last();
}

/** Elige `valor` en el select (react-select) del campo `etiqueta` de un modal. */
async function elegir(page: Page, etiqueta: string, valor: string) {
  const campo = page.getByRole("dialog").locator("div").filter({ has: page.getByText(etiqueta, { exact: true }) }).last();
  await campo.getByRole("combobox").fill(valor);
  await page.keyboard.press("Enter");
}

test.describe("bitacoras · formulario", () => {
  test.beforeEach(async ({ page, back }) => {
    back.simularDesde("bitacoras", [
      "script_turnos__list_bitacora2",
      "get_stats__get_stats",
      // Config del panel de filtros: es lectura, pero "in_and_out" no empieza
      // con un prefijo de LECTURA y el candado la bloquearía.
      "filters__in_and_out",
    ]);
    await abrir(page, "bitacoras");
    await expect(page.getByText(UNO, { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(DOS, { exact: true })).toBeVisible();
  });

  // TF-014 · bug 2610-1483 corregido
  test("da salida a todos los visitantes seleccionados", async ({ page, back }) => {
    back.simular(DO_OUT, { success: true, response: { data: { status_code: 202, json: {} } } });

    await tarjeta(page, UNO).getByRole("checkbox").click();
    await page.getByRole("button", { name: "Seleccionar todos (2)" }).click();
    await page.getByRole("button", { name: "Dar salida" }).click();
    await page.getByRole("button", { name: "Confirmar Salida" }).click();

    await expect.poll(() => back.llamadas(DO_OUT).length, { timeout: 5_000 }).toBe(2);
    const registros = back.llamadas(DO_OUT).map((body) => body.record_id);
    expect(registros.sort()).toEqual(["000000000000000000000001", "000000000000000000000002"]);
  });

  // TF-015 · bug 2610-1483 corregido
  test("ofrece la salida masiva cuando hay personas dentro", async ({ page }) => {
    await expect(page.getByRole("button", { name: "Sacar" })).toBeVisible();
  });

  // TF-016 · bug 2610-1483 corregido
  test("manda la ubicación como texto en la salida masiva", { tag: "@bug-1653" }, async ({ page, back }) => {
    back.simular(SALIDA_MASIVA, {
      success: true,
      response: { data: { status_code: 202, json: { msg: "Salida registrada." } } },
    });

    await page.getByRole("button", { name: "Sacar" }).click();
    await page.getByRole("button", { name: "Confirmar" }).click();

    await expect.poll(() => back.llamadas(SALIDA_MASIVA).length, { timeout: 5_000 }).toBe(1);
    const [body] = back.llamadas(SALIDA_MASIVA);
    // force_quit_all_persons compara la ubicación con igualdad: una lista no
    // coincide con ningún registro y responde "No hay personas dentro".
    expect(typeof body.location).toBe("string");
    expect(body.location).not.toBe("");
  });

  // TF-017 · bug 2610-1483 corregido
  test("dice cuántas personas van a salir en la salida masiva", { tag: "@bug-1654" }, async ({ page }) => {
    await page.getByRole("button", { name: "Sacar" }).click();

    // La respuesta guardada de get_stats trae personas_dentro: 2.
    await expect(page.getByText("2 personas", { exact: true })).toBeVisible();
  });

  // TF-018
  test("muestra el mensaje del back si no se puede regresar el gafete", { tag: "@bug-1655" }, async ({ page, back }) => {
    const mensaje = "El gafete no está asignado a esta visita.";
    // Así contesta el runner cuando el script lanza LKFException.
    back.simular(GAFETE, { success: false, response: "", error: { exception: { msg: mensaje } } });

    await tarjeta(page, UNO).hover();
    await tarjeta(page, UNO).getByTitle("Regresar gafete").click();
    await page.getByRole("button", { name: "Confirmar" }).click();

    await expect.poll(() => back.llamadas(GAFETE).length, { timeout: 5_000 }).toBe(1);
    await expect(page.getByText(mensaje)).toBeVisible();
  });

  // TF-043
  test("registrar salida manda el pase, la ubicación, la caseta y el registro", async ({ page, back }) => {
    back.simular(DO_OUT, OK);

    await tarjeta(page, UNO).hover();
    await tarjeta(page, UNO).getByTitle("Registrar salida").click();
    await page.getByRole("button", { name: "Confirmar" }).click();

    await expect.poll(() => back.llamadas(DO_OUT).length, { timeout: 5_000 }).toBe(1);
    const [body] = back.llamadas(DO_OUT);
    expect(body).toMatchObject({
      qr_code: "0000000000000000000000a1",
      location: "Planta Monterrey",
      area: "Caseta Principal",
      record_id: "000000000000000000000001",
    });
  });

  // TF-044
  test("agregar vehículo manda el vehículo a la entrada", async ({ page, back }) => {
    back.simular(AGREGAR, OK);
    // Lecturas con typo en el nombre: el candado las bloquearía. El catálogo de
    // tipos, marcas y modelos que usa el modal es local (src/app/catalogo.json).
    back.simular("pase_de_acceso_use_api.py:catalago_vehiculo", { success: true, response: { data: [] } });
    back.simular("pase_de_acceso_use_api.py:catalago_estados", { success: true, response: { data: [] } });

    await tarjeta(page, UNO).hover();
    await tarjeta(page, UNO).getByTitle("Agregar vehículo").click();
    await elegir(page, "* Tipo de vehículo", "Autobús");
    await elegir(page, "Marca", "AYATS");
    await elegir(page, "Modelo", "Bravo");
    await elegir(page, "Color", "Blanco");
    await page.getByRole("dialog").getByLabel("Placas").fill("QA-123");
    await page.getByRole("dialog").getByRole("button", { name: "Agregar", exact: true }).click();

    await expect.poll(() => back.llamadas(AGREGAR).length, { timeout: 5_000 }).toBe(1);
    const [body] = back.llamadas(AGREGAR);
    expect(body.record_id).toBe("000000000000000000000001");
    expect(body.vehiculo).toMatchObject({ tipo: "Autobús", marca: "AYATS", modelo: "Bravo", color: "Blanco", placas: "QA-123" });
  });

  // TF-045 · bug 2612-1704 corregido
  test("agregar equipo manda el equipo a la entrada", async ({ page, back }) => {
    back.simular(AGREGAR, OK);
    // Tipos de equipo de la cuenta; "catalago" (con typo) no pasa como lectura.
    back.simular("pase_de_acceso_use_api.py:catalago_tipo_equipo", { success: true, response: { data: ["Computo"] } });

    await tarjeta(page, UNO).hover();
    await tarjeta(page, UNO).getByTitle("Agregar equipo").click();
    await elegir(page, "* Tipo", "Computo");
    const modal = page.getByRole("dialog");
    await modal.getByPlaceholder("Nombre del equipo").fill("Laptop QA");
    await modal.getByPlaceholder("Marca").fill("Dell");
    await modal.getByPlaceholder("Modelo").fill("Latitude");
    await modal.getByPlaceholder("No. de serie").fill("SERIE-QA-1");
    await elegir(page, "Color", "Negro");
    await modal.getByRole("button", { name: "Agregar", exact: true }).click();

    await expect.poll(() => back.llamadas(AGREGAR).length, { timeout: 5_000 }).toBe(1);
    const [body] = back.llamadas(AGREGAR);
    expect(body.record_id).toBe("000000000000000000000001");
    expect(body.equipo).toMatchObject({
      tipo: "Computo",
      nombre: "Laptop QA",
      marca: "Dell",
      modelo: "Latitude",
      serie: "SERIE-QA-1",
      color: "Negro",
    });
  });

  // TF-046
  test("la siguiente página pide los registros que siguen", async ({ page, back }) => {
    const LISTA = "script_turnos.py:list_bitacora2";
    // Con 250 registros hay tres páginas de 100.
    back.simularDesde("bitacoras", ["script_turnos__list_bitacora2"], {
      script_turnos__list_bitacora2: (data) => Object.assign(data, { total_records: 250, total_pages: 3 }),
    });
    await page.reload();
    await expect(page.getByText(UNO, { exact: true })).toBeVisible({ timeout: 20_000 });

    await page.getByRole("button", { name: "Go to next page" }).click();

    await expect.poll(() => back.llamadas(LISTA).some((body) => body.offset === 100), { timeout: 5_000 }).toBe(true);
    const siguiente = back.llamadas(LISTA).find((body) => body.offset === 100);
    expect(siguiente.limit).toBe(100);
  });

  // TF-158
  test("si la lista no carga avisa el error", { tag: "@bug-1777" }, async ({ page }) => {
    // Así contesta el runner cuando list_bitacora2 lanza LKFException.
    await page.route("**/scripts/run/", async (route) => {
      if (route.request().postDataJSON()?.option !== "list_bitacora2") return route.fallback();
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { msg: ["No se pudo consultar la bitácora QA."] } } }),
      });
    });
    await page.reload();

    // react-query reintenta 3 veces (unos 7 s) antes de dar el error.
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("[data-sonner-toast]").first()).toContainText(/No se pudo consultar la bit/);
  });

  // TF-159
  test("recibir gafete cierra el modal al guardar", { tag: "@bug-1776" }, async ({ page, back }) => {
    back.simular(GAFETE, OK);

    await tarjeta(page, UNO).hover();
    await tarjeta(page, UNO).getByTitle("Regresar gafete").click();
    await page.getByRole("button", { name: "Confirmar" }).click();

    await expect.poll(() => back.llamadas(GAFETE).length, { timeout: 5_000 }).toBe(1);
    await expect(page.getByText("Gafete actualizado correctamente.")).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden({ timeout: 5_000 });
  });

  // TF-209
  test("si la salida masiva falla avisa el error y no dice que salió", { tag: "@bug-1885" }, async ({ page, back }) => {
    const mensaje = "Error QA al registrar la salida masiva";
    // Así contesta el runner cuando el script lanza LKFException.
    back.simular(SALIDA_MASIVA, { success: false, response: {}, error: { exception: { msg: [mensaje] } } });

    await page.getByRole("button", { name: "Sacar" }).click();
    await page.getByRole("button", { name: "Confirmar" }).click();

    await expect.poll(() => back.llamadas(SALIDA_MASIVA).length, { timeout: 5_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy no revisa success: cierra el modal y muestra un aviso verde vacío.
    expect(await page.locator('[data-sonner-toast][data-type="success"]').count()).toBe(0);
    await expect(page.getByText(mensaje)).toBeVisible();
  });

  // TF-210
  test("si agregar vehículo falla el aviso muestra el motivo del back", { tag: "@bug-1886" }, async ({ page, back }) => {
    const mensaje = "Error QA al actualizar la entrada";
    back.simular(AGREGAR, { success: false, response: {}, error: { exception: { msg: [mensaje] } } });
    back.simular("pase_de_acceso_use_api.py:catalago_vehiculo", { success: true, response: { data: [] } });
    back.simular("pase_de_acceso_use_api.py:catalago_estados", { success: true, response: { data: [] } });

    await tarjeta(page, UNO).hover();
    await tarjeta(page, UNO).getByTitle("Agregar vehículo").click();
    await elegir(page, "* Tipo de vehículo", "Autobús");
    await elegir(page, "Marca", "AYATS");
    await elegir(page, "Modelo", "Bravo");
    await elegir(page, "Color", "Blanco");
    await page.getByRole("dialog").getByLabel("Placas").fill("QA-123");
    await page.getByRole("dialog").getByRole("button", { name: "Agregar", exact: true }).click();

    await expect.poll(() => back.llamadas(AGREGAR).length, { timeout: 5_000 }).toBe(1);
    // Hoy avisa "Vehículo agregado correctamente." antes de la respuesta y, con el error, useUpdateBitacora truena al leer status_code.
    await expect(page.getByText(mensaje)).toBeVisible({ timeout: 10_000 });
  });

  // TF-246
  test("entradas, salidas y accesos de hoy piden la bitácora con su filtro", async ({ page, back }) => {
    test.setTimeout(150_000);
    const LISTA = "script_turnos.py:list_bitacora2";
    // El estatus del menú viaja en dynamic_filters como [{ key: "status", value: [...] }].
    const conEstatus = (estatus: string) =>
      back.llamadas(LISTA).some((b) => b.dynamic_filters?.some?.((f: any) => f.key === "status" && f.value?.includes(estatus)));

    await abrir(page, "bitacoras?status=entrada");
    await expect.poll(() => conEstatus("entrada"), { timeout: 45_000 }).toBe(true);

    await abrir(page, "bitacoras?status=salida");
    await expect.poll(() => conEstatus("salida"), { timeout: 45_000 }).toBe(true);

    await abrir(page, "bitacoras?date=today");
    await expect.poll(() => back.llamadas(LISTA).some((b) => b.filterDate === "today"), { timeout: 45_000 }).toBe(true);
  });

  // TF-247
  test("imprimir pase pide el pdf del pase y lo descarga", async ({ page, back }) => {
    const PDF = "https://f001.backblazeb2.com/file/qa/pase-qa.pdf";
    back.simular("pase_de_acceso_use_api.py:get_pdf", { success: true, response: { data: { status_code: 200, json: { download_url: PDF } } } });
    await page.route(PDF, (route) =>
      route.fulfill({ contentType: "application/pdf", headers: { "Access-Control-Allow-Origin": "*" }, body: "%PDF-1.4 QA" }),
    );

    const descarga = page.waitForEvent("download");
    await tarjeta(page, UNO).getByTitle("Imprimir pase").click();

    await expect.poll(() => back.llamadas("pase_de_acceso_use_api.py:get_pdf").length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas("pase_de_acceso_use_api.py:get_pdf")[0]).toMatchObject({ qr_code: "0000000000000000000000a1" });
    expect((await descarga).suggestedFilename()).toBe("pase-qa.pdf");
  });

  // TF-248
  test("si el pdf del pase no se genera avisa el error del back", async ({ page, back }) => {
    back.simular("pase_de_acceso_use_api.py:get_pdf", { success: true, response: { data: { status_code: 400, json: { error: "Plantilla QA no encontrada" } } } });

    await tarjeta(page, UNO).getByTitle("Imprimir pase").click();

    await expect(page.getByText("Error del servidor: Plantilla QA no encontrada")).toBeVisible({ timeout: 10_000 });
  });

  // TF-249
  test("el detalle de la visita muestra sus datos", async ({ page }) => {
    await page.getByText(UNO, { exact: true }).click();

    const detalle = page.getByRole("dialog").filter({ hasText: "Fecha de Entrada" });
    // Cada dato es una etiqueta seguida de su valor.
    const valor = (etiqueta: string) => detalle.getByText(etiqueta, { exact: true }).locator("xpath=following::p[1]");
    await expect(valor("Fecha de Entrada")).toHaveText("2026-11-26 09:15:00", { timeout: 10_000 });
    await expect(valor("Visita a")).toHaveText("Empleado QA");
    await expect(valor("Perfil de Visita")).toHaveText("Visita General");
    await expect(valor("Empresa")).toHaveText("Proveedor QA");
    await expect(valor("Ubicación")).toHaveText("Planta Monterrey");
  });

  // TF-250
  test("la vista de tabla muestra las mismas visitas", async ({ page }) => {
    await page.locator("button:has(svg.lucide-sheet)").click();

    await expect(page.getByRole("row").filter({ hasText: UNO })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("row").filter({ hasText: DOS })).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: UNO })).toContainText("101-1");
  });

  // TF-344
  test("elegir Visitante en el buscador filtra por el nombre del visitante", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    await abrir(page, "bitacoras");
    await page.getByPlaceholder("Buscar por visitante, empresa, folio...").fill("Uno", { timeout: 45_000 });
    await sugerencia(page, /^Buscar Uno en\s*Visitante$/).click({ timeout: 10_000 });

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "nombre_visitante", values: ["Uno"], exact: false });
  });

  // TF-345
  test("las sugerencias del buscador muestran cuántas visitas darían", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    // Un número por candidato, en el orden en que los manda el front.
    back.simular("script_turnos.py:get_search_counts", (body: any) => ({
      success: true,
      response: { data: body.candidates.map((c: any) => (c.key === "nombre_visitante" ? 1 : 0)) },
    }));
    await abrir(page, "bitacoras");
    await page.getByPlaceholder("Buscar por visitante, empresa, folio...").fill("Uno", { timeout: 45_000 });

    await expect(sugerencia(page, /^Buscar Uno en\s*Visitante$/)).toContainText("1 registro", { timeout: 10_000 });
    await expect(sugerencia(page, /^Buscar Uno en\s*Empresa$/)).toContainText("Sin resultados");
  });

  // TF-346
  test("elegir Entrada en el buscador la manda como filtro del panel", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    await abrir(page, "bitacoras");
    // El estatus es un enum: con "entr" sale su opción Entrada.
    await page.getByPlaceholder("Buscar por visitante, empresa, folio...").fill("entr", { timeout: 45_000 });
    await sugerencia(page, /^Entrada$/).click({ timeout: 10_000 });

    // Los filtros exactos viven en el panel: viajan en dynamic_filters, no en facets.
    await expect.poll(() => pidioFiltro(back, "status", "entrada"), { timeout: 10_000 }).toBe(true);
    expect((back.llamadas(LISTA).at(-1)?.facets ?? []).some((f: any) => f.key === "status")).toBe(false);
  });

  // TF-347
  test("el filtro Perfil del panel pide solo las visitas de ese perfil", async ({ page, back }) => {
    const panel = page.locator("aside").filter({ hasText: "Perfil" });
    // Perfil arranca cerrado.
    await panel.getByRole("button", { name: "Perfil" }).click();
    await panel.getByRole("button", { name: "Visita General", exact: true }).click();

    await expect.poll(() => pidioFiltro(back, "perfil_visita", "Visita General"), { timeout: 10_000 }).toBe(true);
  });

  // TF-348
  test("el filtro Visita a del panel pide solo las visitas a ese empleado", async ({ page, back }) => {
    const panel = page.locator("aside").filter({ hasText: "Visita a" });
    // Visita a arranca cerrado.
    await panel.getByRole("button", { name: "Visita a" }).click();
    // react-select: el input tapa el placeholder, el clic va al control.
    await panel.locator("div[class*='-control']").filter({ hasText: "Buscar visita a..." }).click();
    await page.getByRole("option", { name: "Empleado QA", exact: true }).click();

    await expect.poll(() => pidioFiltro(back, "visita_a", "Empleado QA"), { timeout: 10_000 }).toBe(true);
  });

  // TF-375
  test("las pestañas Vehículos, Equipos y Personal piden la bitácora con su desglose", async ({ page, back }) => {
    const LISTA = "script_turnos.py:list_bitacora2";
    const desglose = () => back.llamadas(LISTA).at(-1)?.desglose;

    await page.getByRole("tab", { name: "Vehículos" }).click();
    await expect.poll(desglose, { timeout: 10_000 }).toBe("vehiculos");

    await page.getByRole("tab", { name: "Equipos" }).click();
    await expect.poll(desglose, { timeout: 10_000 }).toBe("equipos");

    // Personal ya se pidió al entrar (sin desglose): al regresar vuelven a salir las visitas.
    expect(back.llamadas(LISTA)[0]?.desglose).toBe("");
    await page.getByRole("tab", { name: "Personal" }).click();
    await expect(page.getByText(UNO, { exact: true })).toBeVisible({ timeout: 10_000 });
  });
});
