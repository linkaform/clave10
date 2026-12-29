import * as XLSX from "xlsx";
import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * configuracion · menús: la pestaña Menús de Configuración (antes
 * /dashboard/admin/menus). El usuario tiene la key admin_menus y el catálogo,
 * los roles y los usuarios salen de respuestas guardadas (un módulo "Accesos
 * QA" con los menús "Entradas QA" y "Salidas QA"; el rol "Guardia QA" con el
 * usuario 101). Todas las escrituras se simulan.
 */
const RUTA = "configuracion";
const RESPUESTAS = [
  "menus_admin__get_user_menu_items",
  "menus_admin__list_menu_items",
  "menus_admin__list_menu_roles",
  "menus_admin__list_users_menu_items",
  "menus_admin__list_users",
];

/** Abre Configuración en la pestaña Menús; `ajustar` corre después de cargar las respuestas guardadas. */
async function abrirMenus(page: Page, back: Back, ajustar: () => void = () => {}) {
  back.simularDesde(RUTA, RESPUESTAS);
  ajustar();
  await abrir(page, "configuracion?tab=menus");
  await expect(page.getByRole("tablist", { name: "Vista de menús" })).toBeVisible({ timeout: 45_000 });
}

const BORRAR = "menus_admin.py:delete_menu_item";
const GUARDAR_CATALOGO = "menus_admin.py:save_menu_items_batch";

const PLAN = "menus_admin.py:plan_mass_share";
const TRABAJO = "menus_admin.py:get_mass_share";
const MANDAR = "menus_admin.py:run_mass_share";

/** Trabajo de compartir masivo job-qa-1 como lo regresa el back: plan listo con 3 shares en 2 ítems. */
const trabajo = (cambios: Record<string, unknown> = {}) => ({
  job_id: "job-qa-1",
  estado: "listo",
  usuarios: 2,
  revisados: 2,
  por_revisar: 0,
  sin_lectura: [],
  items: 2,
  pendientes: 3,
  enviados: 0,
  saltados: 0,
  llamadas: 0,
  llamadas_fallidas: 0,
  seg_por_llamada: null,
  ok: 0,
  faltan: 0,
  estimado_min: 1,
  llamadas_estimadas: 2,
  items_pendientes: 2,
  items_grandes: [],
  ultimo_envio_at: null,
  created_at: Math.floor(Date.now() / 1000) - 60,
  detalle: [],
  ...cambios,
});

const enData = (data: unknown) => ({ success: true, response: { data } });

/** Abre la pestaña Diagnóstico; `abiertos` son los trabajos de compartir masivo que regresa list_mass_share. */
async function abrirDiagnostico(page: Page, back: Back, abiertos: unknown[] = []) {
  await abrirMenus(page, back, () => {
    back.simular("menus_admin.py:list_users_missing_menu_config", enData([]));
    back.simular("menus_admin.py:list_users_only_in_legacy_accesos", enData([]));
    back.simular("menus_admin.py:list_mass_share", enData(abiertos));
  });
  await page.getByRole("tab", { name: "Diagnóstico" }).click();
}

/** En Catálogo, marca "Salidas QA" para borrar y presiona Guardar cambios. */
async function borrarSalidasYGuardar(page: Page) {
  const fila = page.locator("div").filter({ hasText: "Salidas QA" }).filter({ has: page.getByRole("button", { name: "Eliminar menú" }) }).last();
  await fila.hover();
  await fila.getByRole("button", { name: "Eliminar menú" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Eliminar", exact: true }).click();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
}

const ANALIZAR = "menus_admin.py:get_menu_permission_gaps";
const REAPLICAR = "menus_admin.py:reapply_menu_permissions";

/** Usuario QA (101) con una forma de sus menús sin compartir; se revisaron 3 usuarios. */
const PERMISOS_INCOMPLETOS = {
  success: true,
  response: {
    data: {
      usuarios: [{ user_id: 101, username: "usuario.qa", faltan: { form: [{ id: 5001, nombre: "Bitácora QA" }] }, sobran: {}, total: 1, total_sobran: 0 }],
      revisados: 3,
      borrados: 0,
      errores: [],
    },
  },
};

/** Abre la pestaña Diagnóstico con los demás bloques vacíos y presiona Analizar. */
async function analizarPermisos(page: Page, back: Back) {
  back.simular(ANALIZAR, PERMISOS_INCOMPLETOS);
  await abrirMenus(page, back, () => {
    back.simular("menus_admin.py:list_users_missing_menu_config", { success: true, response: { data: [] } });
    back.simular("menus_admin.py:list_users_only_in_legacy_accesos", { success: true, response: { data: [] } });
    back.simular("menus_admin.py:list_mass_share", { success: true, response: { data: [] } });
  });
  await page.getByRole("tab", { name: "Diagnóstico" }).click();
  await page.getByRole("button", { name: "Analizar", exact: true }).click();
}

test.describe("configuracion · menús", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-069
  test("resincronizar avisa cuando el back no lo hizo", { tag: "@bug-1713" }, async ({ page, back }) => {
    const RESINCRONIZAR = "menus_admin.py:resync_all_permissions";
    // La opción está comentada en el dispatcher de menus_admin.py.
    back.simular(RESINCRONIZAR, { success: true, response: { data: { error: "Opción no válida" } } });
    await abrirMenus(page, back);

    await page.getByRole("button", { name: "Resincronizar permisos" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Resincronizar" }).click();

    await expect.poll(() => back.llamadas(RESINCRONIZAR).length, { timeout: 10_000 }).toBe(1);
    await expect(page.getByText("Opción no válida")).toBeVisible();
    await expect(page.getByText(/Permisos resincronizados/)).toBeHidden();
  });

  // TF-070
  test("reaplicar un rol en modo agregar no deja a los usuarios sin sus menús", { tag: "@bug-1714" }, async ({ page, back }) => {
    const GUARDAR_USUARIO = "menus_admin.py:save_user_menu_items";
    back.simular(GUARDAR_USUARIO, { success: true, response: { data: { status_code: 202 } } });
    await abrirMenus(page, back, () => {
      // Los menús actuales de cada usuario no cargan: "Agregar" no sabe qué conservar.
      back.simular("menus_admin.py:list_users_menu_items", {
        success: false,
        response: {},
        error: { exception: { msg: ["Error al leer CONFIGURACION_MENUS"] } },
      });
    });

    await page.getByRole("tab", { name: "Roles" }).click();
    const reaplicar = page.getByRole("button", { name: "Reaplicar" });
    await expect(page.getByText("Guardia QA")).toBeVisible();
    if (await reaplicar.isEnabled()) {
      await reaplicar.click();
      const agregar = page.getByRole("button", { name: /^Agregar a \d+$/ });
      if (await agregar.isEnabled()) await agregar.click();
    }

    // El usuario 101 ya tiene qa_salidas: guardar solo los del rol se lo quita.
    await page.waitForTimeout(2_000);
    for (const body of back.llamadas(GUARDAR_USUARIO)) {
      expect(body.item_keys).toContain("qa_salidas");
    }
  });

  // TF-071
  test("guardar el catálogo avisa cuando el back rechaza un menú", { tag: "@bug-1716" }, async ({ page, back }) => {
    back.simular(BORRAR, { success: true, response: { data: { status_code: 202 } } });
    // save_menu_items_batch regresa una respuesta por menú, no un status_code general.
    back.simular(GUARDAR_CATALOGO, {
      success: true,
      response: { data: [{ status_code: 400, error: "No se pudo guardar Entradas QA" }] },
    });
    await abrirMenus(page, back);

    await borrarSalidasYGuardar(page);

    await expect.poll(() => back.llamadas(GUARDAR_CATALOGO).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(BORRAR).map((b) => b.record_id)).toEqual(["0000000000000000000000b2"]);
    expect(back.llamadas(GUARDAR_CATALOGO)[0].items.map((i: any) => i.key)).toEqual(["qa_entradas"]);
    await expect(page.getByText("No se pudo guardar Entradas QA")).toBeVisible();
    await expect(page.getByText("Cambios guardados correctamente.")).toBeHidden();
  });

  // TF-072
  test("si guardar el catálogo falla se conservan los cambios pendientes", { tag: "@bug-1715" }, async ({ page, back }) => {
    back.simular(BORRAR, { success: true, response: { data: { status_code: 202 } } });
    await abrirMenus(page, back);
    // Así contesta el runner cuando el script lanza una excepción (HTTP 400).
    await page.route("**/scripts/run/", async (route) => {
      if (route.request().postDataJSON()?.option !== "save_menu_items_batch") return route.fallback();
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { msg: ["Timeout al guardar"] } } }),
      });
    });

    await borrarSalidasYGuardar(page);

    await expect.poll(() => back.llamadas(BORRAR).length, { timeout: 10_000 }).toBe(1);
    // Si se limpia el estado antes de la respuesta, el borrado pendiente se pierde.
    await expect(page.getByText("Tienes cambios sin guardar")).toBeVisible({ timeout: 10_000 });
  });

  // TF-073
  test("dos menús nuevos no pueden quedar con la misma key", { tag: "@bug-1717" }, async ({ page, back }) => {
    back.simular(GUARDAR_CATALOGO, { success: true, response: { data: [{ status_code: 202 }] } });
    await abrirMenus(page, back);

    for (const nombre of ["Nuevo QA 1", "Nuevo QA 2"]) {
      await page.getByRole("button", { name: "Menú", exact: true }).first().click();
      const dialogo = page.getByRole("dialog", { name: "Nuevo item" });
      await dialogo.getByLabel("Nombre").fill(nombre);
      await dialogo.getByLabel("Key").fill("qa_nuevo");
      await dialogo.getByRole("button", { name: "Aplicar" }).click();
      // Si el front rechaza la key repetida, el diálogo se queda abierto: se cierra y se sigue.
      try {
        await expect(dialogo).toBeHidden({ timeout: 3_000 });
      } catch {
        await dialogo.getByRole("button", { name: "Cancelar" }).click();
      }
    }
    await page.getByRole("button", { name: "Guardar cambios" }).click();

    await expect.poll(() => back.llamadas(GUARDAR_CATALOGO).length, { timeout: 10_000 }).toBe(1);
    const keys = back.llamadas(GUARDAR_CATALOGO)[0].items.map((i: any) => i.key);
    expect(keys.filter((k: string) => k === "qa_nuevo")).toHaveLength(1);
  });

  // TF-124
  test("guardar los menús de un rol manda el rol y sus menús", async ({ page, back }) => {
    back.simular("menus_admin.py:save_rol_menu_items", { success: true, response: { data: { status_code: 200 } } });
    await abrirMenus(page, back);

    await page.getByRole("tab", { name: "Roles" }).click();
    await page.locator("div").filter({ hasText: "Guardia QA" }).getByRole("button", { name: "Menús" }).last().click();
    const editor = page.getByRole("dialog", { name: "Menús del rol" });
    await editor.getByRole("checkbox", { name: "Asignar o quitar Salidas QA" }).click();
    await editor.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect.poll(() => back.llamadas("menus_admin.py:save_rol_menu_items").length, { timeout: 10_000 }).toBe(1);
    const body = back.llamadas("menus_admin.py:save_rol_menu_items")[0];
    expect(body.rol).toBe("Guardia QA");
    expect([...body.item_keys].sort()).toEqual(["qa_entradas", "qa_salidas"]);
  });

  // TF-125
  test("migrar todos manda los usuarios con configuración anterior", async ({ page, back }) => {
    back.simular("migrate_legacy_menus.py:migrate", { success: true, response: { data: { migrated: 1, results: [] } } });
    await abrirMenus(page, back, () => {
      back.simular("menus_admin.py:list_users_missing_menu_config", { success: true, response: { data: [] } });
      back.simular("menus_admin.py:list_users_only_in_legacy_accesos", {
        success: true,
        response: { data: [{ user_id: 102, nombre: "Legacy QA", username: "legacy.qa", email: "legacy.qa@ejemplo.com" }] },
      });
      back.simular("menus_admin.py:list_mass_share", { success: true, response: { data: [] } });
    });

    await page.getByRole("tab", { name: "Diagnóstico" }).click();
    await page.getByRole("button", { name: "Migrar Todos (1)" }).click();
    const dialogo = page.getByRole("dialog", { name: "Migrar usuarios legacy" });
    await dialogo.getByRole("button", { name: "Migrar", exact: true }).click();

    await expect.poll(() => back.llamadas("migrate_legacy_menus.py:migrate").length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas("migrate_legacy_menus.py:migrate")[0]).toMatchObject({ user_ids: [102], dry_run: false });
  });

  // TF-126
  test("si actualizar el diagnóstico falla no avisa que se actualizó", { tag: "@bug-1749" }, async ({ page, back }) => {
    let consultas = 0;
    await abrirMenus(page, back, () => {
      // La primera carga trae un usuario; al darle Actualizar la consulta falla.
      back.simular("menus_admin.py:list_users_missing_menu_config", () =>
        ++consultas === 1
          ? { success: true, response: { data: [{ user_id: 103, nombre: "Sin Menus QA", username: "sinmenus.qa", email: "" }] } }
          : { success: false, response: {}, error: { exception: { msg: ["No se pudo consultar."] } } },
      );
      back.simular("menus_admin.py:list_users_only_in_legacy_accesos", { success: true, response: { data: [] } });
      back.simular("menus_admin.py:list_mass_share", { success: true, response: { data: [] } });
    });

    await page.getByRole("tab", { name: "Diagnóstico" }).click();
    await expect(page.getByText("Sin Menus QA")).toBeVisible({ timeout: 10_000 });
    await page.locator("div").filter({ hasText: "Usuarios sin menús" }).getByRole("button", { name: "Actualizar" }).first().click();

    // La consulta reintenta antes de fallar; se revisa en cuanto sale el aviso.
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 30_000 });
    // Hoy handleRefetch no revisa el error: dice "Actualizado: 1 usuario(s) encontrados." con los datos viejos.
    expect(await page.getByText(/^Actualizado:/).count()).toBe(0);
  });

  // TF-127
  test("importar el catálogo no dice que se importó si el back reporta errores", { tag: "@bug-1750" }, async ({ page, back }, testInfo) => {
    // Así responde replace_menu_catalog cuando algún menú no se pudo crear: éxito con la lista de errores.
    back.simular("menus_admin.py:replace_menu_catalog", {
      success: true,
      response: { data: { deleted: 2, created: 0, errors: [{ key: "qa_nuevo", error: "status_code 400" }], duplicates_removed: 0, cleaned_keys: 2 } },
    });
    await abrirMenus(page, back);

    const hoja = XLSX.utils.json_to_sheet([
      { "Menu Key": "accesos_qa", Menu: "Accesos QA", "Seccion Key": "bitacoras_qa", Seccion: "Bitácoras QA", Elemento: "Nuevo QA", Key: "qa_nuevo", Type: "option", Platforms: "web" },
    ]);
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, "Menu Items");
    const archivo = testInfo.outputPath("menus-qa.xlsx");
    XLSX.writeFile(libro, archivo);

    await page.getByTitle("Importar menús desde Excel").click();
    const dialogo = page.getByRole("dialog", { name: "Importar catálogo" });
    await dialogo.locator('input[type="file"]').setInputFiles(archivo);
    await dialogo.getByRole("checkbox").click();
    await dialogo.getByRole("button", { name: "Reemplazar catálogo" }).click();

    await expect.poll(() => back.llamadas("menus_admin.py:replace_menu_catalog").length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy solo revisa status_code 400/401: con errores avisa "Catálogo importado correctamente.".
    expect(await page.getByText("Catálogo importado correctamente.").count()).toBe(0);
  });

  // TF-486
  test("analizar muestra los usuarios con permisos incompletos", async ({ page, back }) => {
    await analizarPermisos(page, back);

    await expect.poll(() => back.llamadas(ANALIZAR).length, { timeout: 10_000 }).toBe(1);
    await expect(page.getByText("Análisis listo: 1 de 3 usuario(s) con permisos incompletos.")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("row").filter({ hasText: "usuario.qa" })).toContainText("1 faltante(s)");
  });

  // TF-487
  test("reaplicar a un usuario manda su id y vuelve a analizar", async ({ page, back }) => {
    back.simular(REAPLICAR, { success: true, response: { data: [{ user_id: 101, ok: true, error: null }] } });
    await analizarPermisos(page, back);

    await page.getByRole("row").filter({ hasText: "usuario.qa" }).getByRole("button", { name: "Reaplicar" }).click({ timeout: 10_000 });
    await page.getByRole("dialog").getByRole("button", { name: "Reaplicar", exact: true }).click();

    await expect.poll(() => back.llamadas(REAPLICAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(REAPLICAR)[0]).toMatchObject({ user_ids: [101] });
    await expect(page.getByText("Permisos enviados a 1 usuario(s).")).toBeVisible({ timeout: 10_000 });
    // Al terminar vuelve a pedir el análisis para mostrar lo que quedó.
    await expect.poll(() => back.llamadas(ANALIZAR).length, { timeout: 10_000 }).toBe(2);
  });

  // TF-488
  test("si reaplicar falla para el usuario avisa cuántos quedaron con error", async ({ page, back }) => {
    back.simular(REAPLICAR, { success: true, response: { data: [{ user_id: 101, ok: false, error: "No se pudo compartir Bitácora QA" }] } });
    await analizarPermisos(page, back);

    await page.getByRole("row").filter({ hasText: "usuario.qa" }).getByRole("button", { name: "Reaplicar" }).click({ timeout: 10_000 });
    await page.getByRole("dialog").getByRole("button", { name: "Reaplicar", exact: true }).click();

    await expect.poll(() => back.llamadas(REAPLICAR).length, { timeout: 10_000 }).toBe(1);
    await expect(page.getByText("Permisos enviados a 0 de 1 usuario(s); 1 con error.")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Usuario 101: No se pudo compartir Bitácora QA/)).toBeVisible();
  });

  // TF-489
  test("quitar un menú desde ver menús asignados y guardar manda los que quedan", async ({ page, back }) => {
    const GUARDAR_USUARIO = "menus_admin.py:save_user_menu_items";
    back.simular(GUARDAR_USUARIO, { success: true, response: { data: { status_code: 202 } } });
    await abrirMenus(page, back);

    await page.getByRole("tab", { name: "Asignación" }).click();
    await page.getByRole("button", { name: "Ver menús asignados de Usuario QA" }).click({ timeout: 10_000 });
    // Usuario QA solo tiene qa_salidas: quitarlo lo deja sin menús.
    await page.getByRole("dialog").getByRole("checkbox", { name: "Asignar o quitar Salidas QA" }).click();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Guardar cambios" }).click();

    await expect.poll(() => back.llamadas(GUARDAR_USUARIO).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(GUARDAR_USUARIO)[0]).toMatchObject({ user_id: 101, item_keys: [] });
  });

  // TF-490
  test("asignar un módulo a todos los visibles guarda los menús de cada usuario", async ({ page, back }) => {
    const GUARDAR_USUARIO = "menus_admin.py:save_user_menu_items";
    back.simular(GUARDAR_USUARIO, { success: true, response: { data: { status_code: 202 } } });
    await abrirMenus(page, back, () => {
      // Un segundo usuario sin menús.
      back.simular("menus_admin.py:list_users", {
        success: true,
        response: {
          data: [
            { user_id: 101, nombre: "Usuario QA", username: "usuario.qa", email: "usuario.qa@ejemplo.com" },
            { user_id: 102, nombre: "Otro QA", username: "otro.qa", email: "otro.qa@ejemplo.com" },
          ],
        },
      });
    });

    await page.getByRole("tab", { name: "Asignación" }).click();
    await page.getByRole("checkbox", { name: "Asignar o quitar Accesos QA a todos los visibles" }).click({ timeout: 10_000 });
    await page.getByRole("button", { name: "Guardar cambios" }).click();

    await expect.poll(() => back.llamadas(GUARDAR_USUARIO).length, { timeout: 10_000 }).toBe(2);
    const porUsuario = Object.fromEntries(back.llamadas(GUARDAR_USUARIO).map((b) => [b.user_id, [...b.item_keys].sort()]));
    expect(porUsuario).toEqual({ 101: ["qa_entradas", "qa_salidas"], 102: ["qa_entradas", "qa_salidas"] });
  });

  // TF-529
  test("si actualizar usuarios con configuración anterior falla no avisa que se actualizó", { tag: "@bug-1749" }, async ({ page, back }) => {
    let consultas = 0;
    await abrirMenus(page, back, () => {
      back.simular("menus_admin.py:list_users_missing_menu_config", { success: true, response: { data: [] } });
      // La primera carga trae un usuario; al darle Actualizar la consulta falla.
      back.simular("menus_admin.py:list_users_only_in_legacy_accesos", () =>
        ++consultas === 1
          ? { success: true, response: { data: [{ user_id: 102, nombre: "Legacy QA", username: "legacy.qa", email: "legacy.qa@ejemplo.com" }] } }
          : { success: false, response: {}, error: { exception: { msg: ["No se pudo consultar."] } } },
      );
      back.simular("menus_admin.py:list_mass_share", { success: true, response: { data: [] } });
    });

    await page.getByRole("tab", { name: "Diagnóstico" }).click();
    await expect(page.getByText("Legacy QA")).toBeVisible({ timeout: 10_000 });
    await page.locator("div").filter({ hasText: "Usuarios con configuración anterior" }).getByRole("button", { name: "Actualizar" }).last().click();

    // La consulta reintenta antes de fallar; se revisa en cuanto sale el aviso.
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 30_000 });
    // Hoy handleRefetch no revisa el error: dice "Actualizado: 1 usuario(s) encontrados." con los datos viejos.
    expect(await page.getByText(/^Actualizado:/).count()).toBe(0);
  });

  // TF-300
  test("admin menus lleva a configuración en la pestaña menús", async ({ page, back }) => {
    back.simularDesde(RUTA, RESPUESTAS);
    await abrir(page, "admin/menus");

    await expect(page).toHaveURL(/\/dashboard\/configuracion\?tab=menus/, { timeout: 45_000 });
    await expect(page.getByRole("tablist", { name: "Vista de menús" })).toBeVisible({ timeout: 45_000 });
  });

  // TF-301
  test("asignar un módulo a un usuario y guardar manda sus menús", async ({ page, back }) => {
    const GUARDAR_USUARIO = "menus_admin.py:save_user_menu_items";
    back.simular(GUARDAR_USUARIO, { success: true, response: { data: { status_code: 202 } } });
    await abrirMenus(page, back);

    await page.getByRole("tab", { name: "Asignación" }).click();
    // Usuario QA solo tiene qa_salidas: marcar el módulo le asigna también qa_entradas.
    await page.getByRole("checkbox", { name: "Asignar o quitar Accesos QA a Usuario QA" }).click({ timeout: 10_000 });
    await page.getByRole("button", { name: "Guardar cambios" }).click();

    await expect.poll(() => back.llamadas(GUARDAR_USUARIO).length, { timeout: 10_000 }).toBe(1);
    const body = back.llamadas(GUARDAR_USUARIO)[0];
    expect(body.user_id).toBe(101);
    expect([...body.item_keys].sort()).toEqual(["qa_entradas", "qa_salidas"]);
  });

  // TF-497
  test("armar plan pide el plan hasta que queda listo y avisa cuánto falta compartir", async ({ page, back }) => {
    // La primera llamada arranca el plan; las siguientes, con su job_id, lo terminan.
    back.simular(PLAN, (body: any) => enData(trabajo({ estado: body.job_id ? "listo" : "planeando" })));
    back.simular(TRABAJO, enData(trabajo()));
    await abrirDiagnostico(page, back);

    await page.getByRole("button", { name: "Armar plan" }).click({ timeout: 10_000 });

    await expect(page.getByText("Plan listo: 3 shares en 2 ítem(s).")).toBeVisible({ timeout: 10_000 });
    const planes = back.llamadas(PLAN);
    expect(planes[0].job_id).toBeUndefined();
    expect(planes.at(-1)).toMatchObject({ job_id: "job-qa-1" });
    expect(back.llamadas(TRABAJO).at(-1)).toMatchObject({ job_id: "job-qa-1" });
  });

  // TF-498
  test("al abrir diagnóstico retoma el trabajo de compartir sin terminar", async ({ page, back }) => {
    back.simular(TRABAJO, enData(trabajo({ estado: "pausado", enviados: 1, llamadas: 1, pendientes: 2 })));
    await abrirDiagnostico(page, back, [trabajo({ estado: "pausado", enviados: 1, llamadas: 1, pendientes: 2 })]);

    await expect.poll(() => back.llamadas(TRABAJO).length, { timeout: 10_000 }).toBeGreaterThan(0);
    expect(back.llamadas(TRABAJO)[0]).toMatchObject({ job_id: "job-qa-1" });
    await expect(page.getByText("Pausado", { exact: true })).toBeVisible({ timeout: 10_000 });
    // Ya mandó algo: el botón ofrece reanudar en lugar de iniciar.
    await expect(page.getByRole("button", { name: "Reanudar" })).toBeVisible();
  });

  // TF-499
  test("iniciar manda el trabajo con el intervalo y avisa cuando todo se envió", async ({ page, back }) => {
    let lecturas = 0;
    // Al abrir se lee el plan listo; después de mandar, el trabajo ya está enviado.
    back.simular(TRABAJO, () =>
      enData(++lecturas === 1 ? trabajo() : trabajo({ estado: "enviado", enviados: 3, llamadas: 2, pendientes: 0, items_pendientes: 0 })),
    );
    back.simular(MANDAR, enData({ ...trabajo({ estado: "corriendo", enviados: 3, llamadas: 2 }), espera_seg: 0 }));
    await abrirDiagnostico(page, back, [trabajo()]);

    await page.getByRole("button", { name: "Iniciar" }).click({ timeout: 10_000 });

    await expect.poll(() => back.llamadas(MANDAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(MANDAR)[0]).toMatchObject({ job_id: "job-qa-1", intervalo: 30, confirmar: false });
    await expect(page.getByText("Todo enviado. Verifica en 10 minutos.")).toBeVisible({ timeout: 10_000 });
  });

  // TF-500
  test("si el back pide confirmar un ítem grande lo manda solo al confirmar", async ({ page, back }) => {
    let lecturas = 0;
    back.simular(TRABAJO, () =>
      enData(++lecturas === 1 ? trabajo() : trabajo({ estado: "enviado", enviados: 3, llamadas: 1, pendientes: 0, items_pendientes: 0 })),
    );
    // Primero pide confirmar la forma grande; ya confirmada, la manda.
    back.simular(MANDAR, (body: any) =>
      enData(
        body.confirmar
          ? { ...trabajo({ estado: "corriendo", enviados: 3, llamadas: 1 }), espera_seg: 0 }
          : { ...trabajo(), requiere_confirmar: "form-5001", msg: "Bitácora QA tiene 40 catálogos: puede tardar ~3 min." },
      ),
    );
    await abrirDiagnostico(page, back, [trabajo()]);

    await page.getByRole("button", { name: "Iniciar" }).click({ timeout: 10_000 });
    await expect(page.getByText("Bitácora QA tiene 40 catálogos: puede tardar ~3 min.")).toBeVisible({ timeout: 10_000 });
    expect(back.llamadas(MANDAR)).toHaveLength(1);
    await page.getByRole("button", { name: "Confirmar y seguir" }).click();

    await expect.poll(() => back.llamadas(MANDAR).length, { timeout: 10_000 }).toBe(2);
    expect(back.llamadas(MANDAR)[1]).toMatchObject({ job_id: "job-qa-1", confirmar: true });
  });

  // TF-501
  test("reenviar faltantes los regresa a pendientes", async ({ page, back }) => {
    const REENVIAR = "menus_admin.py:resend_mass_share";
    // Se mandaron 3 shares y la verificación encontró 2 sin aplicar; queda uno sin verificar,
    // así que el trabajo sigue abierto al entrar.
    const verificado = trabajo({ estado: "enviado", enviados: 3, llamadas: 2, pendientes: 0, items_pendientes: 0, ok: 0, faltan: 2 });
    back.simular(TRABAJO, enData(verificado));
    back.simular(REENVIAR, enData(trabajo({ pendientes: 2, items_pendientes: 1 })));
    await abrirDiagnostico(page, back, [verificado]);

    await page.getByRole("button", { name: "Reenviar faltantes (2)" }).click({ timeout: 10_000 });

    await expect.poll(() => back.llamadas(REENVIAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(REENVIAR)[0]).toMatchObject({ job_id: "job-qa-1" });
    await expect(page.getByText("Faltantes regresados a pendientes. Inicia de nuevo para mandarlos.")).toBeVisible({ timeout: 10_000 });
  });

  // TF-302
  test("exportar menús descarga el excel", async ({ page, back }) => {
    await abrirMenus(page, back);

    const descarga = page.waitForEvent("download");
    await page.getByRole("button", { name: /Exportar Men/ }).click();

    expect((await descarga).suggestedFilename()).toBe("Default Menus.xlsx");
  });

  // TF-303
  test("descartar en el catálogo regresa a lo guardado sin mandar nada", async ({ page, back }) => {
    back.simular(BORRAR, { success: true, response: { data: { status_code: 202 } } });
    back.simular(GUARDAR_CATALOGO, { success: true, response: { data: { status_code: 202 } } });
    await abrirMenus(page, back);

    const fila = page.locator("div").filter({ hasText: "Salidas QA" }).filter({ has: page.getByRole("button", { name: "Eliminar menú" }) }).last();
    await fila.hover();
    await fila.getByRole("button", { name: "Eliminar menú" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Eliminar", exact: true }).click();
    await expect(page.getByText("Tienes cambios sin guardar")).toBeVisible();

    await page.getByRole("button", { name: "Descartar", exact: true }).click();

    await expect(page.getByText("Tienes cambios sin guardar")).toHaveCount(0, { timeout: 10_000 });
    await expect(page.getByText("Salidas QA").first()).toBeVisible();
    expect(back.llamadas(BORRAR)).toHaveLength(0);
    expect(back.llamadas(GUARDAR_CATALOGO)).toHaveLength(0);
  });
});
