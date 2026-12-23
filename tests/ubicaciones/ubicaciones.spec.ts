import fs from "node:fs";
import path from "node:path";
import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * ubicaciones: /dashboard/ubicaciones. El listado, el detalle, las áreas y el
 * catálogo de contactos salen de respuestas guardadas (ubicación "Planta QA"
 * con el contacto "Contacto QA"; áreas "Recepción QA" activa y "Bodega QA"
 * sin estado). catalog_direcciones, filters_areas y filters_sdk.py se simulan
 * porque el candado los bloquea por nombre. Todas las escrituras se simulan.
 */
const RUTA = "ubicaciones";
const CREAR = "location_sdk.py:create_ubicacion";
const CATALOGO = "location_sdk.py:get_catalog_ubicaciones_formatted";
const CREAR_AREA = "update_area_sdk.py:create_area";
const ESTADO_AREA = "rondines_sdk.py:update_area_estado";
const OK = { success: true, response: { data: { status_code: 202, json: {} } } };
const CREAR_CONTACTO = "location_sdk.py:create_contacto";
const EDITAR = "location_sdk.py:update_ubicacion";
const CONTACTOS = "rondines_sdk.py:catalog_direcciones";
const GUARDAR_AVANZADAS = "location_sdk.py:update_config_seguridad_ubicacion";

const CAMPOS = "location_sdk.py:get_search_fields_ubicaciones";
/** Campos del buscador como los arma Sanic (ubicaciones_search_fields). */
const CAMPOS_BUSCADOR = {
  success: true,
  response: {
    data: [
      { key: "folio", label: "Folio", type: "text" },
      { key: "location", label: "Nombre", type: "text" },
      { key: "address", label: "Dirección", type: "text" },
      { key: "estado", label: "Estado", type: "enum", options: [{ value: "Nuevo León", label: "Nuevo León" }] },
      { key: "ciudad", label: "Ciudad", type: "enum", options: [{ value: "Monterrey", label: "Monterrey" }] },
      { key: "pais", label: "País", type: "text" },
      { key: "area", label: "Área", type: "enum", options: [{ value: "Recepción QA", label: "Recepción QA" }] },
      { key: "areas", label: "¿Contiene áreas?", type: "enum", options: [{ value: "con", label: "Con áreas" }, { value: "sin", label: "Sin áreas" }] },
    ],
  },
};

/** Panel de filtros como lo arma Sanic (get_filters_ubicaciones). */
const FILTROS_PANEL = [
  { defaultDisplayOpen: true, key: "estado", label: "Estado", type: "multiselect", options: [{ label: "Nuevo León", value: "Nuevo León" }] },
  { defaultDisplayOpen: false, key: "ciudad", label: "Ciudad", type: "multiselect", options: [{ label: "Monterrey", value: "Monterrey" }] },
  { defaultDisplayOpen: false, key: "area", label: "Área", type: "multiselect", options: [{ label: "Recepción QA", value: "Recepción QA" }] },
  { defaultDisplayOpen: false, key: "areas", label: "¿Contiene áreas?", type: "multiple", options: [{ label: "Con áreas", value: "con" }, { label: "Sin áreas", value: "sin" }] },
];
const conPanel = { filters_sdk__ubicaciones: (data: any[]) => data.push(...FILTROS_PANEL) };

/** Abre el panel de filtros (en la vista de tabla es un cajón lateral). */
async function abrirFiltros(page: Page) {
  await page.locator("div.fixed > button:has(svg.lucide-sliders-horizontal)").click();
  return page.locator("aside.translate-x-0");
}

/** Sugerencia del buscador cuyo texto es exactamente `texto`. */
const sugerencia = (page: Page, texto: RegExp) =>
  page.locator("div.cursor-pointer").filter({ has: page.locator("span").filter({ hasText: texto }) });

/** Un contacto más del catálogo, con la misma forma que "Contacto QA". */
const contacto = (nombre: string) => ({
  nombre_direccion: nombre,
  tipo: "Direccion",
  direccion: "Calle Norte 200",
  colonia: "Industrial",
  ciudad: "Monterrey",
  estado: "Nuevo León",
  pais: "México",
  codigo_postal: "64100",
  telefono: "",
  email: "",
  geolocalizacion: null,
});

/** Opciones avanzadas ya guardadas de "Planta QA" (forma de get_config_seguridad_ubicacion). */
const AVANZADAS = {
  datos_requeridos: ["identificacion"],
  envio_por: ["correo"],
  configuracion_de_accesos: [],
  tolerancia_de_entrada_previa: 15,
  tolerancia_de_entrada_posterior: 15,
  prefijo_telefonico: 52,
  opcion_condiciones_servicio: [],
  desc_condiciones_servicio: "",
  doc_condiciones_servicio: [],
  url_condiciones_servicio: "",
  auto_activacion: "no",
  acompanantes_requeridos: "no",
  logo_por_ubicacion: [],
};

/**
 * Simula las lecturas de la sección: listado, detalle, contactos y áreas.
 * `cambios` modifica las respuestas guardadas (p. ej. el panel de filtros).
 */
function simularLecturas(back: Back, cambios: Record<string, (data: any) => void> = {}) {
  back.simularDesde(RUTA, [
    "location_sdk__get_catalog_ubicaciones_formatted",
    "location_sdk__get_ubicacion_by_id",
    "location_sdk__get_config_seguridad_ubicacion",
    "filters_sdk__ubicaciones",
    "rondines_sdk__catalog_direcciones",
    "rondines_sdk__get_catalog_areas_formatted",
    "rondines_sdk__filters_areas",
  ], cambios);
}

/** Abre el listado. */
async function abrirUbicaciones(page: Page, back: Back, cambios: Record<string, (data: any) => void> = {}) {
  simularLecturas(back, cambios);
  await abrir(page, RUTA);
  await expect(page.getByRole("button", { name: "Nueva ubicación" })).toBeVisible({ timeout: 45_000 });
}

/**
 * Abre directo el panel de "Planta QA" (?id=), en Generales. `ajustar` cambia
 * respuestas después de cargar las guardadas y antes de abrir la página.
 */
async function abrirPanel(page: Page, back: Back, ajustar?: () => void) {
  simularLecturas(back);
  ajustar?.();
  await abrir(page, `${RUTA}?id=rec-ubicacion-qa-1`);
  // El panel es modal: el resto de la página (botón "Nueva ubicación" incluido) queda oculto.
  const panel = page.getByRole("dialog", { name: "Detalle de la ubicación" });
  await expect(panel.getByRole("heading", { name: "Planta QA" })).toBeVisible({ timeout: 45_000 });
  return panel;
}

/** Abre directo el panel de "Planta QA" (?id=) en la pestaña Áreas. */
async function abrirAreas(page: Page, back: Back) {
  const panel = await abrirPanel(page, back);
  await panel.getByRole("button", { name: "Áreas", exact: true }).click();
  await expect(panel.getByText("Bodega QA")).toBeVisible();
  return panel;
}

/** Así contesta el runner cuando el script lanza una excepción (HTTP 400). */
async function fallarCon(page: Page, option: string, title: string, mensaje: string) {
  await page.route("**/scripts/run/", async (route) => {
    if (route.request().postDataJSON()?.option !== option) return route.fallback();
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { title, msg: [mensaje] } } }),
    });
  });
}

test.describe("ubicaciones", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-079
  test("crear ubicación manda nombre y contacto y abre su panel", async ({ page, back }) => {
    back.simular(CREAR, { success: true, response: { data: { status_code: 201, json: { id: "rec-ubicacion-qa-2" } } } });
    await abrirUbicaciones(page, back);

    await page.getByRole("button", { name: "Nueva ubicación" }).click();
    const modal = page.getByRole("dialog", { name: "Nueva ubicación" });
    await modal.getByPlaceholder("Ej. Planta Monterrey").fill("  Planta QA Norte  ");
    await modal.getByRole("combobox").click();
    await page.getByRole("option", { name: /Contacto QA/ }).click();
    await expect(modal.getByText("Av. Prueba 100, Centro")).toBeVisible();
    await modal.getByRole("button", { name: "Crear ubicación" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0]).toEqual({
      nombre: "Planta QA Norte",
      contacto: "Contacto QA",
      option: "create_ubicacion",
      script_name: "location_sdk.py",
    });
    await expect(modal).toBeHidden();
    await expect(page).toHaveURL(/id=rec-ubicacion-qa-2/);
  });

  // TF-080
  test("si la ubicación ya existe muestra el mensaje del back", async ({ page, back }) => {
    const mensaje = 'Ya existe una ubicación llamada "Planta QA".';
    await abrirUbicaciones(page, back);
    await fallarCon(page, "create_ubicacion", "Ubicación duplicada", mensaje);

    await page.getByRole("button", { name: "Nueva ubicación" }).click();
    const modal = page.getByRole("dialog", { name: "Nueva ubicación" });
    await modal.getByPlaceholder("Ej. Planta Monterrey").fill("Planta QA");
    await modal.getByRole("combobox").click();
    await page.getByRole("option", { name: /Contacto QA/ }).click();
    await modal.getByRole("button", { name: "Crear ubicación" }).click();

    await expect(page.getByText(/llamada "Planta QA"/)).toBeVisible({ timeout: 10_000 });
    // Se queda abierto para corregir el nombre.
    await expect(modal).toBeVisible();
  });

  // TF-081
  test("quitar un área sin estado la marca inactiva", { tag: "@bug-1723" }, async ({ page, back }) => {
    back.simular(ESTADO_AREA, OK);
    const panel = await abrirAreas(page, back);

    const bodega = panel.locator("div.py-2\\.5").filter({ hasText: "Bodega QA" });
    await bodega.getByTitle("Quitar área (marca como inactiva)").click();

    await expect.poll(() => back.llamadas(ESTADO_AREA).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(ESTADO_AREA)[0]).toMatchObject({ record_id: "rec-area-qa-2", estado: "inactiva" });
  });

  // TF-082
  test("si quitar un área falla muestra el mensaje del back", { tag: "@bug-1724" }, async ({ page, back }) => {
    const mensaje = "No se pudo actualizar el área en este momento.";
    const panel = await abrirAreas(page, back);
    await fallarCon(page, "update_area_estado", "Error", mensaje);

    const recepcion = panel.locator("div.py-2\\.5").filter({ hasText: "Recepción QA" });
    await recepcion.getByTitle("Quitar área (marca como inactiva)").click();

    // Hoy el hook lee response.data de la respuesta vacía y dice "error desconocido".
    await expect(page.getByText(/No se pudo actualizar el área/)).toBeVisible({ timeout: 10_000 });
  });

  // TF-083
  test("crear un área actualiza el contador de áreas del listado", { tag: "@bug-1725" }, async ({ page, back }) => {
    let creada = false;
    back.simular(CREAR_AREA, () => {
      creada = true;
      return OK;
    });
    // Mismo registro del listado; después de crear el área ya cuenta 1.
    back.simular(CATALOGO, () => {
      const archivo = path.resolve(process.cwd(), "tests", RUTA, "respuestas", "location_sdk__get_catalog_ubicaciones_formatted.json");
      const copia = JSON.parse(fs.readFileSync(archivo, "utf8"));
      copia.response.data.records[0].areas_count = creada ? 1 : 0;
      return copia;
    });
    const panel = await abrirAreas(page, back);
    const fila = page.getByRole("row", { includeHidden: true }).filter({ hasText: "Planta QA" });
    await expect(fila.getByRole("cell", { includeHidden: true }).last()).toHaveText("0");

    await panel.getByRole("button", { name: "Agregar área" }).click();
    const modal = page.getByRole("dialog", { name: "Nueva área" });
    await modal.getByPlaceholder("Ej. Bodega Norte").fill("Andén QA");
    await modal.getByRole("combobox").click();
    await page.getByRole("option", { name: "Bodega", exact: true }).click();
    await modal.getByRole("button", { name: "Crear área" }).click();

    await expect.poll(() => back.llamadas(CREAR_AREA).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR_AREA)[0]).toMatchObject({ nombre: "Andén QA", ubicacion: "Planta QA", tipo_de_area: "bodega" });
    // Hoy solo se refresca la lista de áreas del panel; el listado se queda en 0.
    await expect(fila.getByRole("cell", { includeHidden: true }).last()).toHaveText("1", { timeout: 10_000 });
  });

  // TF-114
  test("nuevo contacto manda la dirección y queda elegido en la ubicación", async ({ page, back }) => {
    back.simular(CREAR_CONTACTO, { success: true, response: { data: { nombre_direccion: "Contacto QA Nuevo" } } });
    await abrirUbicaciones(page, back);
    // Después de crearlo, el catálogo ya lo trae.
    back.simular(CONTACTOS, () => ({
      success: true,
      response: { data: back.llamadas(CREAR_CONTACTO).length ? [contacto("Contacto QA"), contacto("Contacto QA Nuevo")] : [contacto("Contacto QA")] },
    }));

    await page.getByRole("button", { name: "Nueva ubicación" }).click();
    const ubicacion = page.getByRole("dialog", { name: "Nueva ubicación" });
    await ubicacion.getByTitle("Dar de alta un contacto nuevo").click();
    const nuevo = page.getByRole("dialog", { name: "Nuevo contacto" });
    await nuevo.locator("#contacto-nombre").fill("Contacto QA Nuevo");
    await nuevo.locator("#contacto-direccion").fill("Calle Norte 200");
    await nuevo.locator("#contacto-colonia").fill("Industrial");
    await nuevo.locator("#contacto-ciudad").fill("Monterrey");
    await nuevo.locator("#contacto-cp").fill("64100");
    await nuevo.locator("#contacto-email").fill("contacto.qa@example.com");
    await nuevo.getByRole("button", { name: "Crear contacto" }).click();

    await expect.poll(() => back.llamadas(CREAR_CONTACTO).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR_CONTACTO)[0]).toMatchObject({
      nombre: "Contacto QA Nuevo",
      direccion: "Calle Norte 200",
      colonia: "Industrial",
      ciudad: "Monterrey",
      codigo_postal: "64100",
      email: "contacto.qa@example.com",
      tipo: "Direccion",
      option: "create_contacto",
      script_name: "location_sdk.py",
    });
    await expect(nuevo).toBeHidden();
    await expect(ubicacion.getByRole("combobox")).toContainText("Contacto QA Nuevo");
  });

  // TF-115
  test("cambiar el contacto en configuración manda la ubicación y el contacto nuevo", async ({ page, back }) => {
    back.simular(EDITAR, OK);
    const panel = await abrirPanel(page, back, () =>
      back.simular(CONTACTOS, { success: true, response: { data: [contacto("Contacto QA"), contacto("Contacto QA Dos")] } }),
    );

    await panel.getByRole("button", { name: "Configuración", exact: true }).click();
    await panel.getByRole("combobox").click();
    await page.getByRole("option", { name: /Contacto QA Dos/ }).click();
    await panel.getByRole("button", { name: "Guardar cambios" }).click();

    await expect.poll(() => back.llamadas(EDITAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(EDITAR)[0]).toMatchObject({
      record_id: "rec-ubicacion-qa-1",
      contacto: "Contacto QA Dos",
      option: "update_ubicacion",
      script_name: "location_sdk.py",
    });
  });

  // TF-116
  test("opciones avanzadas manda solo lo que cambió", async ({ page, back }) => {
    back.simular(GUARDAR_AVANZADAS, { success: true, response: { data: { status_code: 202 } } });
    const panel = await abrirPanel(page, back, () =>
      back.simular("location_sdk.py:get_config_seguridad_ubicacion", { success: true, response: { data: AVANZADAS } }),
    );

    await panel.getByRole("button", { name: "Opciones avanzadas", exact: true }).click();
    await expect(panel.locator("fieldset")).toBeEnabled({ timeout: 10_000 });
    await panel.locator("#avanzadas-auto_activacion").click();
    await panel.locator("#avanzadas-tolerancia_de_entrada_previa").fill("20");
    await panel.getByRole("button", { name: "Guardar cambios" }).click();

    await expect.poll(() => back.llamadas(GUARDAR_AVANZADAS).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(GUARDAR_AVANZADAS)[0]).toEqual({
      ubicacion: "Planta QA",
      config: { auto_activacion: "sí", tolerancia_de_entrada_previa: 20 },
      option: "update_config_seguridad_ubicacion",
      script_name: "location_sdk.py",
    });
  });

  // TF-117
  test("si guardar las opciones avanzadas falla muestra el mensaje del back", async ({ page, back }) => {
    const panel = await abrirPanel(page, back, () =>
      back.simular("location_sdk.py:get_config_seguridad_ubicacion", { success: true, response: { data: AVANZADAS } }),
    );
    // location_sdk.py convierte el error de Sanic en excepción: el runner responde HTTP 400.
    await fallarCon(page, "update_config_seguridad_ubicacion", "Error", "La tolerancia de entrada previa debe ser un entero positivo.");

    await panel.getByRole("button", { name: "Opciones avanzadas", exact: true }).click();
    await expect(panel.locator("fieldset")).toBeEnabled({ timeout: 10_000 });
    await panel.locator("#avanzadas-auto_activacion").click();
    await panel.getByRole("button", { name: "Guardar cambios" }).click();

    await expect(page.getByText(/La tolerancia de entrada previa debe ser un entero positivo/)).toBeVisible({ timeout: 10_000 });
  });

  // TF-420
  test("descartar cambios en configuración regresa al contacto original sin guardar", async ({ page, back }) => {
    back.simular(EDITAR, OK);
    const panel = await abrirPanel(page, back, () =>
      back.simular(CONTACTOS, { success: true, response: { data: [contacto("Contacto QA"), contacto("Contacto QA Dos")] } }),
    );

    await panel.getByRole("button", { name: "Configuración", exact: true }).click();
    await panel.getByRole("combobox").click();
    await page.getByRole("option", { name: /Contacto QA Dos/ }).click();
    await panel.getByRole("button", { name: "Descartar cambios" }).click();

    await expect(panel.getByRole("combobox")).not.toContainText("Contacto QA Dos");
    await expect(panel.getByRole("combobox")).toContainText("Contacto QA");
    // Sin cambios, Guardar se apaga y no se manda nada.
    await expect(panel.getByRole("button", { name: "Guardar cambios" })).toBeDisabled();
    expect(back.llamadas(EDITAR)).toHaveLength(0);
  });

  // TF-421
  test("descartar cambios en opciones avanzadas regresa a lo guardado sin guardar", async ({ page, back }) => {
    back.simular(GUARDAR_AVANZADAS, { success: true, response: { data: { status_code: 202 } } });
    const panel = await abrirPanel(page, back, () =>
      back.simular("location_sdk.py:get_config_seguridad_ubicacion", { success: true, response: { data: AVANZADAS } }),
    );

    await panel.getByRole("button", { name: "Opciones avanzadas", exact: true }).click();
    await expect(panel.locator("fieldset")).toBeEnabled({ timeout: 10_000 });
    await panel.locator("#avanzadas-tolerancia_de_entrada_previa").fill("20");
    await panel.getByRole("button", { name: "Descartar cambios" }).click();

    // Regresa a los 15 minutos guardados.
    await expect(panel.locator("#avanzadas-tolerancia_de_entrada_previa")).toHaveValue("15");
    await expect(panel.getByRole("button", { name: "Guardar cambios" })).toBeDisabled();
    expect(back.llamadas(GUARDAR_AVANZADAS)).toHaveLength(0);
  });

  // TF-422
  test("tolerancia posterior y prefijo telefónico se mandan en las opciones avanzadas", async ({ page, back }) => {
    back.simular(GUARDAR_AVANZADAS, { success: true, response: { data: { status_code: 202 } } });
    const panel = await abrirPanel(page, back, () =>
      back.simular("location_sdk.py:get_config_seguridad_ubicacion", { success: true, response: { data: AVANZADAS } }),
    );

    await panel.getByRole("button", { name: "Opciones avanzadas", exact: true }).click();
    await expect(panel.locator("fieldset")).toBeEnabled({ timeout: 10_000 });
    await panel.locator("#avanzadas-tolerancia_de_entrada_posterior").fill("30");
    await panel.locator("#avanzadas-prefijo_telefonico").fill("1");
    await panel.getByRole("button", { name: "Guardar cambios" }).click();

    await expect.poll(() => back.llamadas(GUARDAR_AVANZADAS).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(GUARDAR_AVANZADAS)[0]).toEqual({
      ubicacion: "Planta QA",
      config: { tolerancia_de_entrada_posterior: 30, prefijo_telefonico: 1 },
      option: "update_config_seguridad_ubicacion",
      script_name: "location_sdk.py",
    });
  });

  // TF-423
  test("áreas de la ubicación no muestra las inactivas y el buscador filtra", async ({ page, back }) => {
    const panel = await abrirPanel(page, back, () => {
      const archivo = path.resolve(process.cwd(), "tests", RUTA, "respuestas", "rondines_sdk__get_catalog_areas_formatted.json");
      const copia = JSON.parse(fs.readFileSync(archivo, "utf8"));
      copia.response.data.records.push({
        record_id: "rec-area-qa-3",
        folio: "910-3",
        rondin_area: "Almacén QA viejo",
        ubicacion: "Planta QA",
        tipo_de_area: ["bodega"],
        area_state: ["inactiva"],
        area_status: ["disponible"],
      });
      back.simular("rondines_sdk.py:get_catalog_areas_formatted", copia);
    });

    await panel.getByRole("button", { name: "Áreas", exact: true }).click();
    await expect(panel.getByText("Recepción QA")).toBeVisible();
    await expect(panel.getByText("Bodega QA")).toBeVisible();
    await expect(panel.getByText("Almacén QA viejo")).toHaveCount(0);

    await panel.getByPlaceholder("Buscar área...").fill("recep");
    await expect(panel.getByText("Recepción QA")).toBeVisible();
    await expect(panel.getByText("Bodega QA")).toHaveCount(0);
  });

  // TF-424
  test("empleados de la ubicación muestra a quien tiene acceso y el buscador filtra", async ({ page, back }) => {
    const EMPLEADOS = "location_sdk.py:get_empleados_by_ubicacion";
    const panel = await abrirPanel(page, back, () =>
      back.simular(EMPLEADOS, {
        success: true,
        response: {
          data: [
            { nombre: "Guardia QA", puesto: "Guardia", departamento: "Seguridad" },
            { nombre: "Supervisor QA", puesto: "Supervisor", departamento: "Operaciones" },
          ],
        },
      }),
    );

    await panel.getByRole("button", { name: "Empleados", exact: true }).click();
    await expect(panel.getByText("Guardia QA")).toBeVisible({ timeout: 10_000 });
    await expect(panel.getByText("Supervisor QA")).toBeVisible();
    expect(back.llamadas(EMPLEADOS)[0].ubicacion).toBe("Planta QA");

    await panel.getByPlaceholder("Buscar empleado...").fill("super");
    await expect(panel.getByText("Supervisor QA")).toBeVisible();
    await expect(panel.getByText("Guardia QA")).toHaveCount(0);
  });

  // TF-425
  test("condiciones de servicio con descripción mandan la opción y el texto", async ({ page, back }) => {
    back.simular(GUARDAR_AVANZADAS, { success: true, response: { data: { status_code: 202 } } });
    const panel = await abrirPanel(page, back, () =>
      back.simular("location_sdk.py:get_config_seguridad_ubicacion", { success: true, response: { data: AVANZADAS } }),
    );

    await panel.getByRole("button", { name: "Opciones avanzadas", exact: true }).click();
    await expect(panel.locator("fieldset")).toBeEnabled({ timeout: 10_000 });
    await panel.getByRole("checkbox", { name: "Descripción", exact: true }).click();
    await panel.locator("#avanzadas-desc-condiciones").fill("El visitante debe usar casco en planta QA.");
    await panel.getByRole("button", { name: "Guardar cambios" }).click();

    await expect.poll(() => back.llamadas(GUARDAR_AVANZADAS).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(GUARDAR_AVANZADAS)[0].config).toEqual({
      opcion_condiciones_servicio: ["descripción"],
      desc_condiciones_servicio: "El visitante debe usar casco en planta QA.",
    });
  });

  // TF-426
  test("condiciones de servicio con vídeo mandan la opción y la liga", async ({ page, back }) => {
    back.simular(GUARDAR_AVANZADAS, { success: true, response: { data: { status_code: 202 } } });
    const panel = await abrirPanel(page, back, () =>
      back.simular("location_sdk.py:get_config_seguridad_ubicacion", { success: true, response: { data: AVANZADAS } }),
    );

    await panel.getByRole("button", { name: "Opciones avanzadas", exact: true }).click();
    await expect(panel.locator("fieldset")).toBeEnabled({ timeout: 10_000 });
    await panel.getByRole("checkbox", { name: "Vídeo", exact: true }).click();
    await panel.locator("#avanzadas-url-condiciones").fill("https://example.com/condiciones-qa.mp4");
    await panel.getByRole("button", { name: "Guardar cambios" }).click();

    await expect.poll(() => back.llamadas(GUARDAR_AVANZADAS).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(GUARDAR_AVANZADAS)[0].config).toEqual({
      opcion_condiciones_servicio: ["vídeo"],
      url_condiciones_servicio: "https://example.com/condiciones-qa.mp4",
    });
  });

  // TF-427
  test("subir el logo de la ubicación lo manda en las opciones avanzadas", async ({ page, back }) => {
    const LOGO = "https://f001.backblazeb2.com/file/qa/logo-qa.png";
    back.simular(GUARDAR_AVANZADAS, { success: true, response: { data: { status_code: 202 } } });
    // La subida va directo a cloud_upload, fuera de scripts/run.
    await page.route("**/cloud_upload/**", (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ file: LOGO, file_name: "logo-qa.png" }) }),
    );
    const panel = await abrirPanel(page, back, () =>
      back.simular("location_sdk.py:get_config_seguridad_ubicacion", { success: true, response: { data: AVANZADAS } }),
    );

    await panel.getByRole("button", { name: "Opciones avanzadas", exact: true }).click();
    await expect(panel.locator("fieldset")).toBeEnabled({ timeout: 10_000 });
    // El logo es el único cargador de imágenes de la pestaña.
    await panel.locator('input[type="file"][accept^="image"]:not([capture])').first()
      .setInputFiles({ name: "logo-qa.png", mimeType: "image/png", buffer: Buffer.from("logo de prueba") });
    await expect(panel.getByRole("button", { name: "Guardar cambios" })).toBeEnabled({ timeout: 10_000 });
    await panel.getByRole("button", { name: "Guardar cambios" }).click();

    await expect.poll(() => back.llamadas(GUARDAR_AVANZADAS).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(GUARDAR_AVANZADAS)[0].config).toMatchObject({
      logo_por_ubicacion: [{ file_url: LOGO }],
    });
  });

  // TF-428
  test("mientras sube el documento de condiciones no se puede guardar", { tag: "@bug-1932" }, async ({ page, back }) => {
    back.simular(GUARDAR_AVANZADAS, { success: true, response: { data: { status_code: 202 } } });
    // La subida tarda: el documento sigue subiendo mientras se revisa el botón.
    await page.route("**/cloud_upload/**", async (route) => {
      await new Promise((r) => setTimeout(r, 8_000));
      await route.fulfill({ contentType: "application/json", body: JSON.stringify({ file: "https://f001.backblazeb2.com/file/qa/condiciones-qa.pdf", file_name: "condiciones-qa.pdf" }) });
    });
    const panel = await abrirPanel(page, back, () =>
      back.simular("location_sdk.py:get_config_seguridad_ubicacion", { success: true, response: { data: AVANZADAS } }),
    );

    await panel.getByRole("button", { name: "Opciones avanzadas", exact: true }).click();
    await expect(panel.locator("fieldset")).toBeEnabled({ timeout: 10_000 });
    await panel.getByRole("checkbox", { name: "Documento", exact: true }).click();
    await panel.locator('input[type="file"]:not([accept^="image"])').first()
      .setInputFiles({ name: "condiciones-qa.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 QA") });

    // Hoy solo el logo avisa que está subiendo: con el documento a medias Guardar sigue activo.
    await expect(panel.getByRole("button", { name: "Guardar cambios" })).toBeDisabled({ timeout: 2_000 });
  });

  // TF-429
  test("generales muestra la dirección y el contacto de la ubicación", async ({ page, back }) => {
    const panel = await abrirPanel(page, back);

    // El panel abre en Generales con los datos de get_ubicacion_by_id.
    expect(back.llamadas("location_sdk.py:get_ubicacion_by_id")[0]).toMatchObject({ record_id: "rec-ubicacion-qa-1" });
    await expect(panel.getByText("Av. Prueba 100, Centro")).toBeVisible();
    await expect(panel.getByText("8110000000")).toBeVisible();
    await expect(panel.getByText("planta.qa@example.com")).toBeVisible();
  });

  // TF-118
  test("si el listado no carga avisa el error", { tag: "@bug-1743" }, async ({ page, back }) => {
    simularLecturas(back);
    // location_sdk.py convierte el error de Sanic en excepción: el runner responde HTTP 400.
    await fallarCon(page, "get_catalog_ubicaciones_formatted", "Error", "No se pudieron consultar las ubicaciones.");
    await abrir(page, RUTA);

    // Hoy solo dice "No se encontraron ubicaciones. Selecciona una ubicación en el menú superior.".
    await expect(page.getByText(/No se pudieron consultar las ubicaciones/)).toBeVisible({ timeout: 45_000 });
  });

  // TF-289
  test("entrar con action nueva_ubicacion abre el alta", async ({ page, back }) => {
    simularLecturas(back);
    await abrir(page, `${RUTA}?action=nueva_ubicacion`);

    await expect(page.getByRole("dialog", { name: "Nueva ubicación" })).toBeVisible({ timeout: 45_000 });
  });

  // TF-290
  test("siguiente página pide las ubicaciones que siguen", async ({ page, back }) => {
    simularLecturas(back);
    back.simularDesde(RUTA, ["location_sdk__get_catalog_ubicaciones_formatted"], {
      location_sdk__get_catalog_ubicaciones_formatted: (data) => Object.assign(data, { total_records: 30, total_pages: 2, actual_page: 1 }),
    });
    await abrir(page, RUTA);

    await page.getByRole("button", { name: "Siguiente", exact: true }).click({ timeout: 45_000 });
    await expect.poll(() => back.llamadas(CATALOGO).at(-1)?.offset, { timeout: 10_000 }).toBe(25);
    expect(back.llamadas(CATALOGO).at(-1)).toMatchObject({ limit: 25 });
  });

  // TF-291
  test("editar ubicación abre el panel en configuración", async ({ page, back }) => {
    await abrirUbicaciones(page, back);

    await page.getByTitle("Editar ubicación").first().click();
    const panel = page.getByRole("dialog", { name: "Detalle de la ubicación" });
    await expect(panel.getByRole("heading", { name: "Planta QA" })).toBeVisible({ timeout: 10_000 });
    await expect(panel.getByRole("button", { name: "Guardar cambios" })).toBeVisible();
  });

  // TF-292
  test("cancelar el alta cierra el modal y quita action", async ({ page, back }) => {
    simularLecturas(back);
    await abrir(page, `${RUTA}?action=nueva_ubicacion`);
    const modal = page.getByRole("dialog", { name: "Nueva ubicación" });

    await modal.getByRole("button", { name: "Cancelar" }).click({ timeout: 45_000 });

    await expect(modal).toBeHidden({ timeout: 10_000 });
    await expect(page).not.toHaveURL(/action=nueva_ubicacion/);
    expect(back.llamadas(CREAR)).toHaveLength(0);
  });

  // TF-336
  test("elegir Nombre en el buscador filtra por el nombre de la ubicación", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    await abrirUbicaciones(page, back);
    await page.getByPlaceholder("Buscar por nombre, dirección, ciudad...").fill("Planta");
    await sugerencia(page, /^Buscar Planta en\s*Nombre$/).click({ timeout: 10_000 });

    await expect
      .poll(() => back.llamadas(CATALOGO).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "location", values: ["Planta"], exact: false });
  });

  // TF-337
  test("las sugerencias del buscador muestran cuántas ubicaciones darían", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    // Un número por candidato, en el orden en que los manda el front.
    back.simular("location_sdk.py:get_search_counts_ubicaciones", (body: any) => ({
      success: true,
      response: { data: body.candidates.map((c: any) => (c.key === "location" ? 1 : 0)) },
    }));
    await abrirUbicaciones(page, back);
    await page.getByPlaceholder("Buscar por nombre, dirección, ciudad...").fill("Planta");

    await expect(sugerencia(page, /^Buscar Planta en\s*Nombre$/)).toContainText("1 registro", { timeout: 10_000 });
    await expect(sugerencia(page, /^Buscar Planta en\s*Dirección$/)).toContainText("Sin resultados");
  });

  // TF-338
  test("el filtro ¿Contiene áreas? Sin áreas del panel pide solo las ubicaciones sin áreas", async ({ page, back }) => {
    await abrirUbicaciones(page, back, conPanel);
    const panel = await abrirFiltros(page);
    // ¿Contiene áreas? arranca cerrado.
    await panel.getByRole("button", { name: "¿Contiene áreas?" }).click();
    await panel.getByRole("button", { name: "Sin áreas", exact: true }).click();

    await expect
      .poll(() => back.llamadas(CATALOGO).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "areas", values: ["sin"], exact: true });
  });

  // TF-339
  test("el filtro Estado del panel pide solo las ubicaciones de ese estado", async ({ page, back }) => {
    await abrirUbicaciones(page, back, conPanel);
    const panel = await abrirFiltros(page);
    // react-select: el input tapa el placeholder, el clic va al control.
    await panel.locator("div[class*='-control']").filter({ hasText: "Buscar estado..." }).click();
    await page.getByRole("option", { name: "Nuevo León", exact: true }).click();

    await expect
      .poll(() => back.llamadas(CATALOGO).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "estado", values: ["Nuevo León"], exact: true });
  });
});
