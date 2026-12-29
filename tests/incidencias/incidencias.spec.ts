import * as XLSX from "xlsx";
import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * incidencias: /dashboard/incidencias?tab=incidencia. La lista, el catálogo de
 * tipos y las áreas salen de respuestas guardadas: incidencia INC-QA-1 con dos
 * seguimientos (guardados en orden inverso a su fecha). La caseta es "Caseta
 * QA" de "Planta QA" (booth-storage). Los filtros (incidencias y fallas) se
 * simulan porque el candado los bloquea por nombre. Todas las escrituras se
 * simulan. incidencias_sdk.py no convierte los errores de Sanic en 400: el
 * runner responde success:true con { error } en lugar de data.
 */
const RUTA = "incidencias";
const UBICACION = "Planta QA";
const CASETA = "Caseta QA";
const CREAR = "incidencias_sdk.py:nueva_incidencia";
const LISTA = "incidencias_sdk.py:get_incidences";
const EDITAR_INCIDENCIA = "incidencias_sdk.py:update_incidence";
const TAGS = "incidencias_sdk.py:get_tags_incidencias";
const SEGUIMIENTO = "incidencias_sdk.py:update_incidence_seguimiento";
const EDITADA = { success: true, response: { data: { status_code: 202, json: {} } } };

const CAMPOS = "incidencias_sdk.py:get_search_fields";
const CREADA = { success: true, response: { data: { status_code: 201, json: { id: "0000000000000000000000d2" } } } };
/** Así llega un error de Sanic (p. ej. LinkaForm sin responder) por incidencias_sdk.py. */
const ERROR_SANIC = { success: true, response: { error: "Linkaform no respondio a tiempo" } };
/** Campos del buscador como los arma Sanic (incidencias_search_fields). */
const CAMPOS_BUSCADOR = {
  success: true,
  response: {
    data: [
      { key: "folio", label: "Folio", type: "text" },
      { key: "tipo_incidencia", label: "Incidente", type: "text" },
      { key: "categoria", label: "Categoría", type: "text" },
      { key: "estatus_incidencia", label: "Estatus", type: "enum", options: [{ value: "abierto", label: "Abierto" }, { value: "cerrado", label: "Cerrado" }] },
      { key: "prioridad_incidencia", label: "Gravedad", type: "enum", options: [{ value: "leve", label: "Leve" }, { value: "moderada", label: "Moderada" }, { value: "critica", label: "Crítica" }] },
      { key: "reportado_por", label: "Reportado por", type: "text" },
      { key: "area", label: "Lugar del incidente", type: "text" },
      { key: "comentario_incidencia", label: "Descripción", type: "text" },
    ],
  },
};

/** Panel de filtros como lo arma filters.py (get_filters_incidencias), con opciones de prueba. */
const FILTROS_PANEL = [
  { defaultDisplayOpen: true, key: "estatus_incidencia", label: "Estatus", type: "multiple", options: [{ label: "Abierto", value: "abierto" }, { label: "Cerrado", value: "cerrado" }] },
  { defaultDisplayOpen: true, key: "prioridad_incidencia", label: "Gravedad", type: "multiple", options: [{ label: "Leve", value: "leve" }, { label: "Moderada", value: "moderada" }, { label: "Crítica", value: "critica" }] },
  { defaultDisplayOpen: true, key: "tipo_incidencia", label: "Incidente", type: "multiselect", options: [{ label: "Persona sospechosa", value: "Persona sospechosa" }, { label: "Robo", value: "Robo" }] },
  { defaultDisplayOpen: false, key: "area", label: "Lugar del incidente", type: "multiselect", options: [{ label: CASETA, value: CASETA }] },
];
const conPanel = { filters__incidencias: (data: any[]) => data.push(...FILTROS_PANEL) };

/** Simula las lecturas, fija la caseta y abre la ruta (con o sin ?action). */
async function abrirIncidencias(page: Page, back: Back, ruta = `${RUTA}?tab=incidencia`, cambios: Record<string, (data: any) => void> = {}) {
  back.simularDesde(RUTA, [
    "incidencias_sdk__get_incidences",
    "incidencias_sdk__get_incidence_permissions",
    "incidencias_sdk__catalogo_incidencias_plano",
    "pase_de_acceso__catalogos_pase_area",
    "filters__incidencias",
    "filters__fallas",
    "fallas__get_search_fields",
  ], cambios);
  await page.addInitScript(
    ({ area, location }) => {
      localStorage.setItem("booth-storage", JSON.stringify({ state: { area, location, extra_locations: [] }, version: 0 }));
      localStorage.setItem("selected-locations-storage", JSON.stringify({ state: { selectedLocations: [location] }, version: 0 }));
    },
    { area: CASETA, location: UBICACION },
  );
  await abrir(page, ruta);
}

/** Abre Nueva incidencia y elige el tipo, el área y la descripción. */
async function llenarAlta(page: Page, back: Back, tipo: string, cambios: Record<string, (data: any) => void> = {}) {
  await abrirIncidencias(page, back, `${RUTA}?tab=incidencia&action=nueva_incidencia`, cambios);
  const modal = page.getByRole("dialog", { name: "Nueva incidencia" });
  await modal.getByPlaceholder("Busca el tipo de incidencia").click();
  await modal.getByRole("button", { name: new RegExp(`^${tipo}`) }).first().click();
  await modal.getByRole("combobox").filter({ hasText: /Selecciona el .rea/ }).click();
  await page.getByRole("option", { name: CASETA, exact: true }).click();
  await modal.getByPlaceholder("Describe qué ocurrió, cómo lo detectaste y el estado actual.").fill("Persona rondando la caseta QA");
  return modal;
}

/** Abre Descargar Excel y confirma; regresa la descarga. */
async function descargarExcel(page: Page) {
  await page.getByRole("button", { name: "Descargar Excel" }).click({ timeout: 45_000 });
  const descarga = page.waitForEvent("download");
  await page.getByRole("dialog", { name: "Descargar Excel" }).getByRole("button", { name: "Descargar", exact: true }).click();
  return descarga;
}

/** Abre el detalle de INC-QA-1: el botón Ver solo está en la vista de tabla. */
async function verIncidencia(page: Page) {
  await page.locator("button:has(svg.lucide-sheet)").click({ timeout: 45_000 });
  await page.locator("[data-ver-incidencia]").first().click({ timeout: 10_000 });
}

test.describe("incidencias", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-138
  test("crear incidencia manda el tipo, el área, la gravedad y la descripción", async ({ page, back }) => {
    back.simular(CREAR, CREADA);
    const modal = await llenarAlta(page, back, "Persona sospechosa");
    await modal.getByRole("button", { name: "Leve", exact: true }).click();
    await modal.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_incidence).toMatchObject({
      ubicacion_incidencia: UBICACION,
      area_incidencia: CASETA,
      incidencia: "Persona sospechosa",
      categoria: "Seguridad",
      sub_categoria: "Intrusión",
      prioridad_incidencia: "Leve",
      comentario_incidencia: "Persona rondando la caseta QA",
    });
  });

  // TF-139
  test("si sanic falla al crear no avisa que se creó", { tag: "@bug-1757" }, async ({ page, back }) => {
    back.simular(CREAR, ERROR_SANIC);
    const modal = await llenarAlta(page, back, "Persona sospechosa");
    await modal.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    // Se revisa en cuanto sale el aviso (los avisos se borran solos a los segundos).
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy solo revisa success y data.status_code: con { error } dice que se creó y cierra.
    expect(await page.getByText("Incidencia creada correctamente.").count()).toBe(0);
  });

  // TF-405
  test("reportar como falla manda la falla junto con la incidencia", async ({ page, back }) => {
    // Con la falla creada, el back agrega falla.ok a la respuesta de la incidencia.
    back.simular(CREAR, { success: true, response: { data: { ...CREADA.response.data, falla: { ok: true } } } });
    const modal = await llenarAlta(page, back, "Persona sospechosa");
    await modal.getByText("Reportar como falla", { exact: true }).locator("xpath=following::button[@role='switch'][1]").click();
    await modal.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_incidence.reportar_falla).toEqual({});
    await expect(page.getByText("También se generó la falla.")).toBeVisible({ timeout: 10_000 });
  });

  // TF-406
  test("si no se generó la falla avisa que hay que crearla desde Fallas", async ({ page, back }) => {
    // La incidencia se crea pero la respuesta no trae falla.ok.
    back.simular(CREAR, CREADA);
    const modal = await llenarAlta(page, back, "Persona sospechosa");
    await modal.getByText("Reportar como falla", { exact: true }).locator("xpath=following::button[@role='switch'][1]").click();
    await modal.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    await expect(page.getByText("La incidencia se creó, pero no se pudo generar la falla. Créala desde Fallas.")).toBeVisible({ timeout: 10_000 });
  });

  // TF-407
  test("personas involucradas manda los datos de la persona agregada", async ({ page, back }) => {
    back.simular(CREAR, CREADA);
    const modal = await llenarAlta(page, back, "Persona sospechosa");
    await modal.getByRole("heading", { name: "Personas involucradas" }).locator("xpath=following::button[normalize-space()='Agregar'][1]").click();
    const persona = page.getByRole("dialog", { name: "Persona involucrada" });
    await persona.getByPlaceholder("Nombre y apellidos").fill("Testigo QA");
    await persona.getByRole("button", { name: "Visitante", exact: true }).click();
    await persona.getByRole("button", { name: "Testigo", exact: true }).click();
    await persona.getByRole("button", { name: "Hombre", exact: true }).click();
    await persona.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(persona).toBeHidden();
    await modal.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_incidence.personas_involucradas_incidencia).toMatchObject([
      { nombre_completo: "Testigo QA", tipo_persona: "Visitante", rol: "Testigo", sexo: "Masculino" },
    ]);
  });

  // TF-408
  test("acciones tomadas manda la acción con la autoridad y el folio", async ({ page, back }) => {
    back.simular(CREAR, CREADA);
    const modal = await llenarAlta(page, back, "Persona sospechosa");
    await modal.getByRole("heading", { name: "Acciones tomadas" }).locator("xpath=following::button[normalize-space()='Agregar'][1]").click();
    const accion = page.getByRole("dialog", { name: "Acción tomada" });
    await accion.getByPlaceholder("Ej. Se aseguró el área y se acordonó la puerta.").fill("Se acordonó la caseta QA");
    await accion.getByRole("button", { name: "Sí", exact: true }).click();
    await accion.getByPlaceholder("Nombre").fill("Guardia QA");
    await accion.getByRole("combobox").click();
    await page.getByRole("option", { name: "911 Emergencias", exact: true }).click();
    await accion.getByPlaceholder("Folio que dio la autoridad").fill("FOLIO-QA-911");
    await accion.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(accion).toBeHidden();
    await modal.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_incidence.acciones_tomadas_incidencia).toEqual([
      {
        acciones_tomadas: "Se acordonó la caseta QA",
        llamo_a_policia: "sí",
        autoridad: "911 Emergencias",
        numero_folio_referencia: "FOLIO-QA-911",
        responsable: "Guardia QA",
      },
    ]);
  });

  // TF-409
  test("afectación patrimonial manda el tipo, el estatus, el monto y la duración", async ({ page, back }) => {
    back.simular(CREAR, CREADA);
    const modal = await llenarAlta(page, back, "Persona sospechosa");
    await modal.getByRole("tab", { name: /Afectación patrimonial/ }).click();
    await modal.getByRole("tabpanel").getByRole("button", { name: "Agregar" }).click();
    const afectacion = page.getByRole("dialog", { name: "Afectación patrimonial" });
    await afectacion.getByRole("button", { name: "Daño a infraestructura", exact: true }).click();
    await afectacion.getByPlaceholder("Describe qué se afectó y cómo.").fill("Se rompió la pluma de la caseta QA");
    await afectacion.getByRole("combobox").filter({ hasText: "Selecciona" }).click();
    await page.getByRole("option", { name: "Perdido", exact: true }).click();
    await afectacion.getByPlaceholder("0.00").fill("1500");
    // La unidad de la duración viene en Horas.
    await afectacion.getByPlaceholder("0", { exact: true }).fill("4");
    await afectacion.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(afectacion).toBeHidden();
    await modal.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_incidence.afectacion_patrimonial_incidencia).toMatchObject([
      {
        tipo_afectacion: "Daño a infraestructura",
        descripcion_afectacion: "Se rompió la pluma de la caseta QA",
        estatus_afectacion: "Perdido",
        monto_estimado: "1500",
        duracion_estimada: "4 Horas",
      },
    ]);
  });

  // TF-140
  test("borrar un seguimiento en el modal borra el que se eligió", { tag: "@bug-1758" }, async ({ page, back }) => {
    await abrirIncidencias(page, back);

    await page.getByRole("button", { name: "Editar" }).first().click();
    const modal = page.getByRole("dialog", { name: "Editar INC-QA-1" });
    await modal.getByRole("tab", { name: /Seguimiento/ }).click();
    // La tabla va por fecha: primero el de la mañana (guardado en segundo lugar).
    const fila = modal.getByRole("row").filter({ hasText: "Revisión QA de la mañana" });
    await fila.getByTitle("Borrar").click();

    // Hoy borra por el índice de la lista sin ordenar: se va el de la tarde.
    await expect(modal.getByText("Revisión QA de la mañana")).toHaveCount(0);
    await expect(modal.getByText("Revisión QA de la tarde")).toBeVisible();
  });

  // TF-141
  test("el total de depósitos suma las cantidades", { tag: "@bug-1759" }, async ({ page, back }) => {
    const modal = await llenarAlta(page, back, "Depósitos y retiros de valores");

    for (const [origen, cantidad] of [["Caja QA 1", "100"], ["Caja QA 2", "200"]]) {
      // El "Agregar" de depósitos es un div (los de personas y acciones son botones).
      await modal.locator("div.cursor-pointer").filter({ hasText: /^Agregar\s*$/ }).click();
      const deposito = page.getByRole("dialog", { name: "Depositos" });
      await deposito.getByRole("combobox").click();
      await page.getByRole("option", { name: "Efectivo", exact: true }).click();
      await deposito.getByPlaceholder("Origen...").fill(origen);
      await deposito.getByPlaceholder("Cantidad...").fill(cantidad);
      await deposito.getByRole("button", { name: "Agregar", exact: true }).click();
      await expect(deposito).toBeHidden();
    }

    // Hoy la cantidad es texto y se concatena: "0100200" → $100,200.00.
    await expect(modal.getByText("$300.00")).toBeVisible();
  });

  // TF-573
  test("borrar un depósito no dice que se eliminó un seguimiento", { tag: "@bug-1759" }, async ({ page, back }) => {
    const modal = await llenarAlta(page, back, "Depósitos y retiros de valores");
    await modal.locator("div.cursor-pointer").filter({ hasText: /^Agregar\s*$/ }).click();
    const deposito = page.getByRole("dialog", { name: "Depositos" });
    await deposito.getByRole("combobox").click();
    await page.getByRole("option", { name: "Efectivo", exact: true }).click();
    await deposito.getByPlaceholder("Origen...").fill("Caja QA 1");
    await deposito.getByPlaceholder("Cantidad...").fill("100");
    await deposito.getByRole("button", { name: "Agregar", exact: true }).click();
    await expect(deposito).toBeHidden();
    // Se espera a que se vaya el aviso de agregar para leer solo el de borrar.
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 15_000 });

    const fila = modal.getByRole("row").filter({ hasText: "Caja QA 1" });
    await fila.getByTitle("Borrar").click();
    await expect(fila).toHaveCount(0);

    const aviso = page.locator('[data-sonner-toast][data-type="success"]').first();
    await expect(aviso).toBeVisible({ timeout: 10_000 });
    // Hoy handleDeleteDepositos copia el aviso de seguimientos.
    await expect(aviso).not.toContainText("Seguimiento");
  });

  // TF-574
  test("subir una foto de evidencia no vuelve a pedir la lista de incidencias", { tag: "@bug-1978" }, async ({ page, back }) => {
    await page.route("**/cloud_upload/**", (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ file: "https://f001.backblazeb2.com/file/qa/incidencia-qa.jpg", file_name: "incidencia-qa.jpg" }) }),
    );
    const modal = await llenarAlta(page, back, "Persona sospechosa");
    await page.waitForTimeout(2_000);
    const antes = back.llamadas(LISTA).length;

    await modal.getByRole("button", { name: "Foto", exact: true }).click();
    await modal.locator('input[type="file"][accept^="image"]:not([capture])').first()
      .setInputFiles({ name: "incidencia-qa.jpg", mimeType: "image/jpeg", buffer: Buffer.from("foto de prueba") });
    await expect(modal.getByRole("button", { name: "Foto (1)" })).toBeVisible({ timeout: 10_000 });

    // Hoy useUploadImage invalida getListIncidencias en cada subida y la lista de atrás se vuelve a pedir.
    await page.waitForTimeout(2_000);
    expect(back.llamadas(LISTA).length).toBe(antes);
  });

  // TF-410
  test("usar otro manda el tipo escrito sin clasificar", async ({ page, back }) => {
    back.simular(CREAR, CREADA);
    await abrirIncidencias(page, back, `${RUTA}?tab=incidencia&action=nueva_incidencia`);
    const modal = page.getByRole("dialog", { name: "Nueva incidencia" });
    await modal.getByPlaceholder("Busca el tipo de incidencia").fill("Fuga de agua QA");
    await modal.getByRole("button", { name: 'Usar "Otro": Fuga de agua QA' }).click();
    await modal.getByRole("combobox").filter({ hasText: /Selecciona el .rea/ }).click();
    await page.getByRole("option", { name: CASETA, exact: true }).click();
    await modal.getByPlaceholder("Describe qué ocurrió, cómo lo detectaste y el estado actual.").fill("Se encontró agua en el piso de la caseta QA");
    await modal.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    // Un tipo fuera del catálogo se guarda en "Sin clasificar" para que el supervisor lo clasifique.
    expect(back.llamadas(CREAR)[0].data_incidence).toMatchObject({
      incidencia: "Fuga de agua QA",
      categoria: "Sin clasificar",
      sub_categoria: "",
    });
  });

  // TF-411
  test("tareas en el alta manda la tarea con su tipo y responsable", async ({ page, back }) => {
    back.simular(CREAR, CREADA);
    const modal = await llenarAlta(page, back, "Persona sospechosa");
    await modal.getByRole("tab", { name: /Tareas/ }).click();
    await modal.getByRole("tabpanel").getByRole("button", { name: "Agregar" }).click();
    const tarea = page.getByRole("dialog", { name: "Nueva tarea" });
    await tarea.getByRole("button", { name: "Correctiva", exact: true }).click();
    await tarea.getByPlaceholder("Ej. Reemplazar la barra de pánico e instalar sensor de apertura.").fill("Instalar cámara en la caseta QA");
    // Rol se escribe a mano: no depende del catálogo de empleados.
    await tarea.getByRole("button", { name: "Rol", exact: true }).click();
    await tarea.getByPlaceholder("Ej. Supervisor de turno").fill("Supervisor de turno QA");
    await tarea.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(tarea).toBeHidden();
    await modal.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_incidence.acciones_correctivas_incidencia).toMatchObject([
      {
        tipo: "Correctiva",
        accion: "Instalar cámara en la caseta QA",
        responsable_tipo: "Rol",
        responsable: "Supervisor de turno QA",
        estatus: "Abierta",
      },
    ]);
  });

  // TF-412
  test("nueva afectación desde el detalle guarda la incidencia con la afectación", async ({ page, back }) => {
    back.simular(EDITAR_INCIDENCIA, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirIncidencias(page, back);

    await verIncidencia(page);
    await page.getByRole("button", { name: "Nueva Afectación" }).click();
    const afectacion = page.getByRole("dialog", { name: "Afectación patrimonial" });
    await afectacion.getByRole("button", { name: "Paro de producción", exact: true }).click();
    await afectacion.getByPlaceholder("Describe qué se afectó y cómo.").fill("Se detuvo la línea QA mientras se revisaba la caseta");
    await afectacion.getByRole("combobox").filter({ hasText: "Selecciona" }).click();
    await page.getByRole("option", { name: "Recuperación total", exact: true }).click();
    await afectacion.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect.poll(() => back.llamadas(EDITAR_INCIDENCIA).length, { timeout: 10_000 }).toBe(1);
    const body = back.llamadas(EDITAR_INCIDENCIA)[0];
    expect(body.folio).toBe("INC-QA-1");
    // Se guarda la incidencia completa con la afectación nueva.
    expect(body.data_incidence_update.comentario_incidencia).toBe("Persona rondando la caseta QA");
    expect(body.data_incidence_update.afectacion_patrimonial_incidencia).toMatchObject([
      {
        tipo_afectacion: "Paro de producción",
        descripcion_afectacion: "Se detuvo la línea QA mientras se revisaba la caseta",
        estatus_afectacion: "Recuperación total",
      },
    ]);
  });

  // TF-413
  test("nueva tarea desde el detalle guarda la incidencia con la tarea", async ({ page, back }) => {
    back.simular(EDITAR_INCIDENCIA, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirIncidencias(page, back);

    await verIncidencia(page);
    await page.getByRole("button", { name: "Nueva Tarea" }).click();
    const tarea = page.getByRole("dialog", { name: "Nueva tarea" });
    await tarea.getByRole("button", { name: "Preventiva", exact: true }).click();
    await tarea.getByPlaceholder("Ej. Reemplazar la barra de pánico e instalar sensor de apertura.").fill("Rondín extra por la caseta QA");
    await tarea.getByRole("button", { name: "Rol", exact: true }).click();
    await tarea.getByPlaceholder("Ej. Supervisor de turno").fill("Supervisor de turno QA");
    await tarea.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect.poll(() => back.llamadas(EDITAR_INCIDENCIA).length, { timeout: 10_000 }).toBe(1);
    const body = back.llamadas(EDITAR_INCIDENCIA)[0];
    expect(body.folio).toBe("INC-QA-1");
    expect(body.data_incidence_update.acciones_correctivas_incidencia).toMatchObject([
      {
        tipo: "Preventiva",
        accion: "Rondín extra por la caseta QA",
        responsable_tipo: "Rol",
        responsable: "Supervisor de turno QA",
        estatus: "Abierta",
      },
    ]);
  });

  // TF-414
  test("historial muestra los cambios que manda el back", async ({ page, back }) => {
    const HISTORIAL = "incidencias_sdk.py:get_historial_incidencia";
    back.simular(HISTORIAL, {
      success: true,
      response: {
        data: [
          {
            fecha: "2026-12-02 11:00:00",
            usuario: "Supervisor QA",
            tipo_evento: "datos",
            accion: "cambio",
            descripcion: "Cambió la gravedad",
            valor_anterior: "Leve",
            valor_nuevo: "Moderada",
          },
        ],
      },
    });
    await abrirIncidencias(page, back);

    await verIncidencia(page);
    await expect.poll(() => back.llamadas(HISTORIAL).length, { timeout: 10_000 }).toBeGreaterThan(0);
    // Se pide con el _id de INC-QA-1.
    expect(back.llamadas(HISTORIAL)[0].record_id).toBe("0000000000000000000000d1");
    const evento = page.getByRole("listitem").filter({ hasText: "Cambió la gravedad" });
    await expect(evento).toContainText("Supervisor QA");
    await expect(evento).toContainText("Leve");
    await expect(evento).toContainText("Moderada");
  });

  // TF-142
  test("si la lista no carga avisa el error", { tag: "@bug-1760" }, async ({ page, back }) => {
    await abrirIncidencias(page, back);
    // Después de cargar las guardadas: la lista responde con el error de Sanic.
    back.simular(LISTA, ERROR_SANIC);
    await page.reload();

    // Hoy la lista queda vacía ("No hay registros disponibles") sin ningún aviso.
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 45_000 });
    await expect(page.locator("[data-sonner-toast]").first()).toContainText(/no respondi/);
  });

  // TF-220
  test("persona extraviada manda si la información coincide con los videos", { tag: "@bug-1893" }, async ({ page, back }) => {
    back.simular(CREAR, CREADA);
    const modal = await llenarAlta(page, back, "Persona extraviada", {
      incidencias_sdk__catalogo_incidencias_plano: (data) => {
        data.push({ incidente: "Persona extraviada", categoria: "Seguridad", sub_categoria: "Personas" });
      },
    });
    await modal.getByRole("button", { name: "Leve", exact: true }).click();
    const videos = modal.locator("div").filter({ has: page.getByText("La información coincide con los videos?") }).last();
    await videos.getByRole("button", { name: "Sí", exact: true }).click();
    await modal.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    // Hoy la línea que la manda está comentada: el back la guarda si llega, pero nunca llega.
    expect(back.llamadas(CREAR)[0].data_incidence).toMatchObject({ incidencia: "Persona extraviada", info_coincide_con_videos: "sí" });
  });

  // TF-221
  test("si el back rechaza eliminar la incidencia no dice que se eliminó", { tag: "@bug-1894" }, async ({ page, back }) => {
    // check_status_code del back regresa el código como texto cuando LinkaForm no borra.
    back.simular("incidencias_sdk.py:delete_incidence", { success: true, response: { data: { status_code: "400" } } });
    await abrirIncidencias(page, back);

    await page.getByRole("button", { name: "Eliminar" }).first().click({ timeout: 45_000 });
    await page.getByRole("dialog", { name: "Eliminar incidencia" }).getByRole("button", { name: "Eliminar", exact: true }).click();

    await expect.poll(() => back.llamadas("incidencias_sdk.py:delete_incidence").length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas("incidencias_sdk.py:delete_incidence")[0]).toMatchObject({ folio: ["INC-QA-1"] });
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy el hook compara status_code === 400 (número): con "400" lo da por eliminado.
    expect(await page.getByText("Incidencia eliminada correctamente.").count()).toBe(0);
  });

  // TF-415
  test("una foto de evidencia en el alta se manda con su liga", async ({ page, back }) => {
    const URL_ARCHIVO = "https://f001.backblazeb2.com/file/qa/incidencia-qa.jpg";
    const NOMBRE = "incidencia-qa.jpg";
    back.simular(CREAR, CREADA);
    // La subida va directo a cloud_upload, fuera de scripts/run.
    await page.route("**/cloud_upload/**", (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ file: URL_ARCHIVO, file_name: NOMBRE }) }),
    );
    const modal = await llenarAlta(page, back, "Persona sospechosa");
    await modal.getByRole("button", { name: "Foto", exact: true }).click();
    await modal.locator('input[type="file"][accept^="image"]:not([capture])').first()
      .setInputFiles({ name: NOMBRE, mimeType: "image/jpeg", buffer: Buffer.from("foto de prueba") });
    await expect(modal.getByRole("button", { name: "Foto (1)" })).toBeVisible({ timeout: 10_000 });
    await modal.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_incidence.evidencia_incidencia).toMatchObject([{ file_url: URL_ARCHIVO }]);
  });

  // TF-416
  test("un documento de evidencia en el alta se manda con su liga", async ({ page, back }) => {
    const URL_ARCHIVO = "https://f001.backblazeb2.com/file/qa/incidencia-qa.pdf";
    const NOMBRE = "incidencia-qa.pdf";
    back.simular(CREAR, CREADA);
    await page.route("**/cloud_upload/**", (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ file: URL_ARCHIVO, file_name: NOMBRE }) }),
    );
    const modal = await llenarAlta(page, back, "Persona sospechosa");
    await modal.getByRole("button", { name: "Documento", exact: true }).click();
    // El de documentos es el único input de archivos que no es de imagen ni de video.
    await modal.locator('input[type="file"]:not([accept^="image"]):not([accept^="video"])').first()
      .setInputFiles({ name: NOMBRE, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 QA") });
    await expect(modal.getByRole("button", { name: "Documento (1)" })).toBeVisible({ timeout: 10_000 });
    await modal.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_incidence.documento_incidencia).toMatchObject([{ file_url: URL_ARCHIVO, file_name: NOMBRE }]);
  });

  // TF-417
  test("si sanic falla al guardar una afectación desde el detalle no avisa que se guardó", { tag: "@bug-1757" }, async ({ page, back }) => {
    back.simular(EDITAR_INCIDENCIA, ERROR_SANIC);
    await abrirIncidencias(page, back);

    await verIncidencia(page);
    await page.getByRole("button", { name: "Nueva Afectación" }).click();
    const afectacion = page.getByRole("dialog", { name: "Afectación patrimonial" });
    await afectacion.getByRole("button", { name: "Paro de producción", exact: true }).click();
    await afectacion.getByPlaceholder("Describe qué se afectó y cómo.").fill("Se detuvo la línea QA mientras se revisaba la caseta");
    await afectacion.getByRole("combobox").filter({ hasText: "Selecciona" }).click();
    await page.getByRole("option", { name: "Recuperación total", exact: true }).click();
    await afectacion.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect.poll(() => back.llamadas(EDITAR_INCIDENCIA).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy usa el mismo guardado que Editar: con { error } dice que se editó.
    expect(await page.getByText("Incidencia editada correctamente.").count()).toBe(0);
  });

  // TF-418
  test("si el back rechaza la afectación desde el detalle se quita de la lista", async ({ page, back }) => {
    back.simular(EDITAR_INCIDENCIA, { success: false, error: "Error QA" });
    await abrirIncidencias(page, back);

    await verIncidencia(page);
    await page.getByRole("button", { name: "Nueva Afectación" }).click();
    const afectacion = page.getByRole("dialog", { name: "Afectación patrimonial" });
    await afectacion.getByRole("button", { name: "Paro de producción", exact: true }).click();
    await afectacion.getByPlaceholder("Describe qué se afectó y cómo.").fill("Se detuvo la línea QA mientras se revisaba la caseta");
    await afectacion.getByRole("combobox").filter({ hasText: "Selecciona" }).click();
    await page.getByRole("option", { name: "Recuperación total", exact: true }).click();
    await afectacion.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect.poll(() => back.llamadas(EDITAR_INCIDENCIA).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator('[data-sonner-toast][data-type="error"]').first()).toBeVisible({ timeout: 10_000 });
    // Al fallar se regresa la lista anterior: la afectación nueva ya no se ve.
    await expect(page.getByText("Se detuvo la línea QA mientras se revisaba la caseta")).toHaveCount(0);
  });

  // TF-419
  test("si el historial no carga avisa el error", { tag: "@bug-1931" }, async ({ page, back }) => {
    const HISTORIAL = "incidencias_sdk.py:get_historial_incidencia";
    back.simular(HISTORIAL, { success: false, error: "Error QA" });
    await abrirIncidencias(page, back);

    await verIncidencia(page);
    await expect.poll(() => back.llamadas(HISTORIAL).length, { timeout: 10_000 }).toBeGreaterThan(0);
    // Hoy getHistorialIncidencia regresa [] sin revisar success: el historial sale vacío sin aviso.
    await expect(page.locator('[data-sonner-toast][data-type="error"]').first()).toBeVisible({ timeout: 10_000 });
  });

  // TF-277
  test("abiertas, cerradas y todos piden las incidencias con su estatus", async ({ page, back }) => {
    test.setTimeout(150_000);
    await abrirIncidencias(page, back, `${RUTA}?tab=incidencia&status=abierto`);
    await expect.poll(() => back.llamadas(LISTA).some((b) => b.estatus === "abierto"), { timeout: 45_000 }).toBe(true);

    await abrir(page, `${RUTA}?tab=incidencia&status=cerrado`);
    await expect.poll(() => back.llamadas(LISTA).some((b) => b.estatus === "cerrado"), { timeout: 45_000 }).toBe(true);

    const antes = back.llamadas(LISTA).length;
    await abrir(page, `${RUTA}?tab=incidencia`);
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(antes);
    expect(back.llamadas(LISTA).at(-1).estatus).toBe("");
  });

  // TF-278
  test("cerrar incidencia la manda con estatus cerrado", async ({ page, back }) => {
    const EDITAR = "incidencias_sdk.py:update_incidence";
    back.simular(EDITAR, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirIncidencias(page, back);

    await verIncidencia(page);
    await page.getByRole("button", { name: "Cerrar incidencia" }).click();
    await page.getByRole("dialog", { name: "Cerrar incidencia" }).getByRole("button", { name: "Cerrar incidencia" }).click();

    await expect.poll(() => back.llamadas(EDITAR).length, { timeout: 10_000 }).toBe(1);
    const body = back.llamadas(EDITAR)[0];
    expect(body.folio).toBe("INC-QA-1");
    expect(body.data_incidence_update.estatus).toBe("cerrado");
  });

  // TF-279
  test("cancelar al cerrar la incidencia no manda nada", async ({ page, back }) => {
    const EDITAR = "incidencias_sdk.py:update_incidence";
    back.simular(EDITAR, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirIncidencias(page, back);

    await verIncidencia(page);
    await page.getByRole("button", { name: "Cerrar incidencia" }).click();
    const confirmacion = page.getByRole("dialog", { name: "Cerrar incidencia" });
    await confirmacion.getByRole("button", { name: "Cancelar" }).click();

    await expect(confirmacion).toBeHidden({ timeout: 10_000 });
    await page.waitForTimeout(1_000);
    expect(back.llamadas(EDITAR)).toHaveLength(0);
  });

  // TF-280
  test("imprimir comprobante descarga el pdf de la incidencia", async ({ page, back }) => {
    const PDF = "https://f001.backblazeb2.com/file/qa/incidencia-qa.pdf";
    back.simular("incidencias.py:get_pdf_incidencia", { success: true, response: { data: { status_code: 200, json: { download_url: PDF } } } });
    await page.route(PDF, (route) =>
      route.fulfill({ contentType: "application/pdf", headers: { "Access-Control-Allow-Origin": "*" }, body: "%PDF-1.4 QA" }),
    );
    await abrirIncidencias(page, back);

    await verIncidencia(page);
    const descarga = page.waitForEvent("download");
    // También hay uno en la fila de la tabla: se usa el del detalle.
    await page.getByRole("dialog", { name: /Incidencia INC-QA-1/ }).getByRole("button", { name: "Imprimir comprobante" }).click();

    await expect.poll(() => back.llamadas("incidencias.py:get_pdf_incidencia").length, { timeout: 10_000 }).toBe(1);
    expect((await descarga).suggestedFilename()).toBe("Seguimiento_de_Incidente-INC-QA-1.pdf");
    await expect(page.getByText("¡PDF descargado correctamente!")).toBeVisible({ timeout: 10_000 });
  });

  // TF-400
  test("guardar cambios al editar manda la incidencia editada con su folio", async ({ page, back }) => {
    back.simular(EDITAR_INCIDENCIA, EDITADA);
    await abrirIncidencias(page, back);

    await page.getByRole("button", { name: "Editar" }).first().click({ timeout: 45_000 });
    const modal = page.getByRole("dialog", { name: "Editar INC-QA-1" });
    await modal.getByPlaceholder("Describe qué ocurrió, cómo lo detectaste y el estado actual.").fill("Persona rondando la caseta QA, ya se retiró");
    await modal.getByRole("button", { name: "Guardar cambios" }).click();

    await expect.poll(() => back.llamadas(EDITAR_INCIDENCIA).length, { timeout: 10_000 }).toBe(1);
    const body = back.llamadas(EDITAR_INCIDENCIA)[0];
    expect(body.folio).toBe("INC-QA-1");
    expect(body.data_incidence_update).toMatchObject({
      comentario_incidencia: "Persona rondando la caseta QA, ya se retiró",
      incidencia: "Persona sospechosa",
      area_incidencia: CASETA,
      estatus: "Abierto",
    });
    await expect(page.getByText("Incidencia editada correctamente.")).toBeVisible({ timeout: 10_000 });
  });

  // TF-401
  test("si sanic falla al editar no avisa que se editó", { tag: "@bug-1757" }, async ({ page, back }) => {
    back.simular(EDITAR_INCIDENCIA, ERROR_SANIC);
    await abrirIncidencias(page, back);

    await page.getByRole("button", { name: "Editar" }).first().click({ timeout: 45_000 });
    await page.getByRole("dialog", { name: "Editar INC-QA-1" }).getByRole("button", { name: "Guardar cambios" }).click();

    await expect.poll(() => back.llamadas(EDITAR_INCIDENCIA).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy solo revisa success y data.status_code: con { error } dice que se editó y cierra.
    expect(await page.getByText("Incidencia editada correctamente.").count()).toBe(0);
  });

  // TF-402
  test("editar un seguimiento conserva quién lo registró", { tag: "@bug-1930" }, async ({ page, back }) => {
    back.simular(EDITAR_INCIDENCIA, EDITADA);
    // Un solo seguimiento: así el orden por fecha no cambia cuál se edita (bug 2612-1758).
    await abrirIncidencias(page, back, undefined, {
      incidencias_sdk__get_incidences: (data) => { data.records[0].seguimientos_incidencia.splice(1); },
    });

    await page.getByRole("button", { name: "Editar" }).first().click({ timeout: 45_000 });
    const modal = page.getByRole("dialog", { name: "Editar INC-QA-1" });
    await modal.getByRole("tab", { name: /Seguimiento/ }).click();
    await modal.getByRole("row").filter({ hasText: "Revisión QA de la tarde" }).getByTitle("Editar").click();
    const seguimiento = page.getByRole("dialog", { name: "Editar seguimiento" });
    await seguimiento.getByPlaceholder("Ej. Se revisó la zona con mantenimiento y se cambió la cerradura.").fill("Revisión QA de la tarde corregida");
    await seguimiento.getByRole("button", { name: "Guardar", exact: true }).click();
    await modal.getByRole("button", { name: "Guardar cambios" }).click();

    await expect.poll(() => back.llamadas(EDITAR_INCIDENCIA).length, { timeout: 10_000 }).toBe(1);
    const [editado] = back.llamadas(EDITAR_INCIDENCIA)[0].data_incidence_update.seguimientos_incidencia;
    expect(editado.accion_correctiva_incidencia).toBe("Revisión QA de la tarde corregida");
    // Hoy el seguimiento editado se arma sin registrado_por y el back pone al usuario actual.
    expect(editado.registrado_por).toBe("Guardia QA");
  });

  // TF-403
  test("nuevo seguimiento manda el seguimiento, el folio y el estatus", async ({ page, back }) => {
    back.simular(SEGUIMIENTO, EDITADA);
    await abrirIncidencias(page, back);

    await verIncidencia(page);
    await page.getByRole("button", { name: "Nuevo Seguimiento" }).click();
    const seguimiento = page.getByRole("dialog", { name: "Nuevo seguimiento" });
    await seguimiento.getByRole("button", { name: "Cerrado", exact: true }).click();
    await seguimiento.getByPlaceholder("Nombre completo").fill("Supervisor QA");
    await seguimiento.getByPlaceholder("Ej. Se revisó la zona con mantenimiento y se cambió la cerradura.").fill("Se retiró a la persona de la caseta");
    await seguimiento.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect.poll(() => back.llamadas(SEGUIMIENTO).length, { timeout: 10_000 }).toBe(1);
    const body = back.llamadas(SEGUIMIENTO)[0];
    expect(body.folio).toBe("INC-QA-1");
    expect(body.estatus).toBe("Cerrado");
    expect(body.seguimientos_incidencia).toMatchObject({
      accion_correctiva_incidencia: "Se retiró a la persona de la caseta",
      incidencia_personas_involucradas: "Supervisor QA",
    });
    await expect(page.getByText("Seguimiento creado correctamente.")).toBeVisible({ timeout: 10_000 });
  });

  // TF-404
  test("si sanic falla en nuevo seguimiento no avisa que se creó", { tag: "@bug-1757" }, async ({ page, back }) => {
    back.simular(SEGUIMIENTO, ERROR_SANIC);
    await abrirIncidencias(page, back);

    await verIncidencia(page);
    await page.getByRole("button", { name: "Nuevo Seguimiento" }).click();
    const seguimiento = page.getByRole("dialog", { name: "Nuevo seguimiento" });
    await seguimiento.getByPlaceholder("Nombre completo").fill("Supervisor QA");
    await seguimiento.getByPlaceholder("Ej. Se revisó la zona con mantenimiento y se cambió la cerradura.").fill("Se retiró a la persona de la caseta");
    await seguimiento.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect.poll(() => back.llamadas(SEGUIMIENTO).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy solo revisa success y data.status_code 400: con { error } dice que se creó.
    expect(await page.getByText("Seguimiento creado correctamente.").count()).toBe(0);
  });

  // 2612-1908
  test("crear incidencia manda los tags elegidos de la lista de la cuenta", async ({ page, back }) => {
    back.simular(TAGS, { success: true, response: { data: ["Rutina", "Comisión QA"] } });
    back.simular(CREAR, CREADA);
    const modal = await llenarAlta(page, back, "Persona sospechosa");
    await modal.getByRole("button", { name: "Rutina", exact: true }).click();
    await modal.getByRole("button", { name: "Comisión QA", exact: true }).click();
    // Un segundo clic lo quita.
    await modal.getByRole("button", { name: "Rutina", exact: true }).click();
    await modal.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_incidence.tags).toEqual(["Comisión QA"]);
  });

  // 2612-1908
  test("al editar se puede quitar un tag que ya no está en la lista", async ({ page, back }) => {
    back.simular(TAGS, { success: true, response: { data: ["Rutina"] } });
    back.simular(EDITAR_INCIDENCIA, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirIncidencias(page, back, undefined, {
      incidencias_sdk__get_incidences: (data) => { data.records[0].tags = ["Rutina", "Tag viejo"]; },
    });

    await page.getByRole("button", { name: "Editar" }).first().click({ timeout: 45_000 });
    const modal = page.getByRole("dialog", { name: "Editar INC-QA-1" });
    await modal.getByRole("button", { name: "Tag viejo", exact: true }).click();
    await modal.getByRole("button", { name: /Guardar|Actualizar|Editar incidencia/ }).click();

    await expect.poll(() => back.llamadas(EDITAR_INCIDENCIA).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(EDITAR_INCIDENCIA)[0].data_incidence_update.tags).toEqual(["Rutina"]);
  });

  // 2612-1908: también cubre un script sin la opción (responde { error }).
  test("sin lista de tags no se muestra la sección y se conservan los guardados", async ({ page, back }) => {
    back.simular(TAGS, { success: true, response: { error: "Option 'get_tags_incidencias' not supported" } });
    back.simular(EDITAR_INCIDENCIA, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirIncidencias(page, back, undefined, {
      incidencias_sdk__get_incidences: (data) => { data.records[0].tags = ["Tag viejo"]; },
    });

    await page.getByRole("button", { name: "Editar" }).first().click({ timeout: 45_000 });
    const modal = page.getByRole("dialog", { name: "Editar INC-QA-1" });
    await expect.poll(() => back.llamadas(TAGS).length, { timeout: 10_000 }).toBeGreaterThan(0);
    await expect(modal.getByText("Tags", { exact: true })).toHaveCount(0);
    await modal.getByRole("button", { name: /Guardar|Actualizar|Editar incidencia/ }).click();

    await expect.poll(() => back.llamadas(EDITAR_INCIDENCIA).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(EDITAR_INCIDENCIA)[0].data_incidence_update.tags).toEqual(["Tag viejo"]);
  });

  // 2612-1908
  test("si falla la carga de los tags se avisa y se conservan los guardados", async ({ page, back }) => {
    back.simular(TAGS, { success: false, error: "Error QA" });
    back.simular(EDITAR_INCIDENCIA, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirIncidencias(page, back, undefined, {
      incidencias_sdk__get_incidences: (data) => { data.records[0].tags = ["Rutina"]; },
    });

    await page.getByRole("button", { name: "Editar" }).first().click({ timeout: 45_000 });
    const modal = page.getByRole("dialog", { name: "Editar INC-QA-1" });
    // React Query reintenta 3 veces antes de dar el error.
    await expect(modal.getByText("No se pudieron cargar los tags.")).toBeVisible({ timeout: 20_000 });
    await modal.getByRole("button", { name: /Guardar|Actualizar|Editar incidencia/ }).click();

    await expect.poll(() => back.llamadas(EDITAR_INCIDENCIA).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(EDITAR_INCIDENCIA)[0].data_incidence_update.tags).toEqual(["Rutina"]);
  });

  test("editar conserva el tipo de daño y el daño que ya tenía", async ({ page, back }) => {
    back.simular(EDITAR_INCIDENCIA, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirIncidencias(page, back, undefined, {
      incidencias_sdk__get_incidences: (data) => {
        data.records[0].tipo_dano_incidencia = ["personal", "material"];
        data.records[0].dano_incidencia = "Daño QA";
      },
    });

    await page.getByRole("button", { name: "Editar" }).first().click({ timeout: 45_000 });
    const modal = page.getByRole("dialog", { name: "Editar INC-QA-1" });
    await modal.getByRole("button", { name: /Guardar|Actualizar|Editar incidencia/ }).click();

    await expect.poll(() => back.llamadas(EDITAR_INCIDENCIA).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(EDITAR_INCIDENCIA)[0].data_incidence_update).toMatchObject({
      tipo_dano_incidencia: ["personal", "material"],
      dano_incidencia: "Daño QA",
    });
  });

  // TF-304
  test("siguiente página pide las incidencias que siguen", async ({ page, back }) => {
    await abrirIncidencias(page, back, undefined, {
      incidencias_sdk__get_incidences: (data) => Object.assign(data, { total_records: 30, total_pages: 2, actual_page: 1 }),
    });

    await page.getByRole("button", { name: "Siguiente", exact: true }).click({ timeout: 45_000 });

    await expect.poll(() => back.llamadas(LISTA).at(-1)?.skip, { timeout: 10_000 }).toBe(25);
    expect(back.llamadas(LISTA).at(-1)).toMatchObject({ limit: 25 });
  });

  // TF-305
  test("el buscador aplica lo escrito como filtro de folio", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    await abrirIncidencias(page, back);
    await page.getByPlaceholder("Buscar por folio, incidente, lugar...").fill("INC-QA", { timeout: 45_000 });
    // La primera sugerencia es Folio; Enter aplica la activa.
    await expect(page.locator("span").filter({ hasText: /^Buscar INC-QA en\s*Folio$/ })).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press("Enter");

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "folio", values: ["INC-QA"], exact: false });
  });

  // TF-306
  test("las sugerencias del buscador muestran cuántas incidencias darían", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    // Un número por candidato, en el orden en que los manda el front.
    back.simular("incidencias_sdk.py:get_search_counts", (body: any) => ({
      success: true,
      response: { data: body.candidates.map((c: any) => (c.key === "folio" ? 7 : 0)) },
    }));
    await abrirIncidencias(page, back);
    await page.getByPlaceholder("Buscar por folio, incidente, lugar...").fill("INC-QA", { timeout: 45_000 });

    const sugerencia = (campo: string) =>
      page.locator("div.cursor-pointer").filter({ has: page.locator("span").filter({ hasText: new RegExp(`^Buscar INC-QA en\\s*${campo}$`) }) });
    await expect(sugerencia("Folio")).toContainText("7 registros", { timeout: 10_000 });
    await expect(sugerencia("Incidente")).toContainText("Sin resultados");
  });

  // TF-307
  test("el filtro Gravedad Crítica pide solo las críticas", async ({ page, back }) => {
    await abrirIncidencias(page, back, undefined, conPanel);
    await page.locator("aside").getByRole("button", { name: "Crítica", exact: true }).click({ timeout: 45_000 });

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "prioridad_incidencia", values: ["critica"], exact: true });
  });

  // TF-308
  test("el filtro Incidente pide solo ese tipo de incidente", async ({ page, back }) => {
    await abrirIncidencias(page, back, undefined, conPanel);
    // react-select: el input tapa el placeholder, el clic va al control.
    await page.locator("aside div[class*='-control']").filter({ hasText: "Buscar incidente..." }).click({ timeout: 45_000 });
    await page.getByRole("option", { name: "Persona sospechosa", exact: true }).click();

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "tipo_incidencia", values: ["Persona sospechosa"], exact: true });
  });

  // TF-309
  test("descargar Excel baja las incidencias con sus columnas", async ({ page, back }, testInfo) => {
    await abrirIncidencias(page, back);
    const descarga = await descargarExcel(page);

    expect(descarga.suggestedFilename()).toMatch(/^Incidencias \d{4}-\d{2}-\d{2}\.xlsx$/);
    expect(back.llamadas(LISTA).at(-1)).toMatchObject({ limit: 500, skip: 0 });
    const archivo = testInfo.outputPath("incidencias.xlsx");
    await descarga.saveAs(archivo);
    const filas = XLSX.utils.sheet_to_json<any>(XLSX.readFile(archivo).Sheets["Incidencias"]);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      "Folio": "INC-QA-1",
      "Incidencia": "Persona sospechosa",
      "Prioridad": "Moderada",
      "Lugar del incidente": CASETA,
    });
  });

  // TF-310
  test("el aviso del Excel muestra la ubicación y los filtros activos", async ({ page, back }) => {
    await abrirIncidencias(page, back, `${RUTA}?tab=incidencia&status=abierto`);
    await page.getByRole("button", { name: "Descargar Excel" }).click({ timeout: 45_000 });

    const aviso = page.getByRole("dialog", { name: "Descargar Excel" });
    await expect(aviso).toContainText("1 incidencia que cumplen los filtros activos");
    await expect(aviso).toContainText(UBICACION);
    await expect(aviso.getByRole("listitem")).toHaveText(["Estatus: Abierto"]);

    await aviso.getByRole("button", { name: "Cancelar" }).click();
    await expect(aviso).toBeHidden();
    expect(back.llamadas(LISTA).some((b) => b.limit === 500)).toBe(false);
  });

  // TF-311
  test("con más de 500 incidencias el Excel pide la siguiente página", async ({ page, back }, testInfo) => {
    let lista: any;
    await abrirIncidencias(page, back, undefined, { incidencias_sdk__get_incidences: (data) => (lista = data) });
    // El Excel pide de 500 en 500: 500 en la primera página y 1 en la segunda.
    back.simular(LISTA, (body: any) => {
      if (body.limit !== 500) return { success: true, response: { data: lista } };
      const records = Array(body.skip === 0 ? 500 : 1).fill(lista.records[0]);
      return { success: true, response: { data: { ...lista, records, total_records: 501 } } };
    });
    const descarga = await descargarExcel(page);

    const paginas = back.llamadas(LISTA).filter((b) => b.limit === 500).map((b) => b.skip);
    expect(paginas).toEqual([0, 500]);
    const archivo = testInfo.outputPath("incidencias.xlsx");
    await descarga.saveAs(archivo);
    expect(XLSX.utils.sheet_to_json(XLSX.readFile(archivo).Sheets["Incidencias"])).toHaveLength(501);
  });

  // TF-312
  test("si falla la descarga del Excel avisa y no baja nada", async ({ page, back }) => {
    let lista: any;
    await abrirIncidencias(page, back, undefined, { incidencias_sdk__get_incidences: (data) => (lista = data) });
    // Así llega un error de Sanic por incidencias_sdk.py.
    back.simular(LISTA, (body: any) => (body.limit === 500 ? ERROR_SANIC : { success: true, response: { data: lista } }));
    let descargas = 0;
    page.on("download", () => descargas++);
    await page.getByRole("button", { name: "Descargar Excel" }).click({ timeout: 45_000 });
    await page.getByRole("dialog", { name: "Descargar Excel" }).getByRole("button", { name: "Descargar", exact: true }).click();

    await expect(page.getByText("No se pudieron obtener las incidencias.")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("dialog", { name: "Descargar Excel" })).toBeVisible();
    expect(descargas).toBe(0);
  });
});
