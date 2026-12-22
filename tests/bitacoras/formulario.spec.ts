import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";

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
});
