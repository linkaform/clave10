import * as XLSX from "xlsx";
import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * users · formulario: /dashboard/users (Usuarios de Administración). El acceso
 * (llave admin_users), las opciones de zona e idioma, la lista y el detalle se
 * simulan con la usuaria "Ana QA" activada. Todas las escrituras se simulan.
 * users_sdk.py corre en Sanic; sus errores llegan como el 400 del runner con
 * error.exception (por ejemplo "Linkaform no respondio a tiempo").
 */
const LISTA = "users_sdk.py:list_users";
const DETALLE = "users_sdk.py:get_user_detail";
const CREAR = "users_sdk.py:create_user";
const ACTUALIZAR = "users_sdk.py:update_user";
const CREAR_VARIOS = "users_sdk.py:create_users";
const ID = "0000000000000000000000e5";

const ANA = {
  id: ID,
  folio: "U-QA-1",
  user_id: 9901,
  name: "Ana QA",
  username: "ana.qa",
  email: "ana.qa@example.com",
  phone: "8112345678",
  role: "Guardia",
  status: "activado",
  timezone: "America/Mexico_City",
  language: "es_MX",
  language_label: "Español",
  created_at: "2026-12-01T16:00:00Z",
};

const pagina = (records: unknown[]) => ({
  success: true,
  response: { data: { records, total_records: records.length, total_pages: 1, actual_page: 1, records_on_page: records.length } },
});

/** Así contesta el runner cuando el script lanza una excepción (HTTP 400). */
const errorDelRunner = (msg: string) => ({ success: false, response: {}, error: { exception: { title: "Error", msg: [msg], status_code: 400 } } });

/** Simula acceso, opciones, lista y detalle; abre la pantalla. */
async function abrirUsuarios(page: Page, back: Back, lista: unknown = pagina([ANA])) {
  back.simular("menus_admin.py:get_user_menu_items", { success: true, response: { data: { user_id: 9901, item_keys: ["admin_users"] } } });
  back.simular("users_sdk.py:get_user_options", {
    success: true,
    response: {
      data: {
        timezones: ["America/Mexico_City", "America/Tijuana"],
        languages: [{ value: "es_MX", label: "Español" }, { value: "en_US", label: "English" }],
        defaults: { timezone: "America/Mexico_City", language: "es_MX" },
        roles: ["Guardia", "Supervisor"],
      },
    },
  });
  back.simular(LISTA, lista as any);
  back.simular(DETALLE, { success: true, response: { data: { user: ANA, employees: [], roles: [], roles_editable: false } } });
  await abrir(page, "users");
}

test.describe("users · formulario", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-183
  test("si la lista de usuarios no carga avisa el error", { tag: "@bug-1813" }, async ({ page, back }) => {
    await abrirUsuarios(page, back, errorDelRunner("Linkaform no respondio a tiempo"));

    // Hoy la página no lee el error: tras los reintentos solo dice "No se encontraron registros".
    await expect(page.getByText(/Linkaform no respondio a tiempo/).first()).toBeVisible({ timeout: 30_000 });
  });

  // TF-184
  test("escribir un estatus en el buscador filtra por el estatus completo", { tag: "@bug-1814" }, async ({ page, back }) => {
    await abrirUsuarios(page, back, (body: any) => pagina((body.status ?? []).includes("activado") || !(body.status ?? []).length ? [ANA] : []));
    await expect(page.getByText("ana.qa").first()).toBeVisible({ timeout: 45_000 });

    const buscador = page.getByPlaceholder("Buscar por nombre, email, username o estatus...");
    await buscador.fill("activ");
    // El menú del buscador se arma un momento después de escribir: al aplicar, la caja pierde el placeholder.
    await expect(async () => {
      if (await buscador.count()) await buscador.press("Enter");
      await expect(buscador).toHaveCount(0, { timeout: 1_000 });
    }).toPass({ timeout: 10_000 });

    // Hoy se manda status ["activ"] y el back compara exacto: 0 registros.
    await expect.poll(() => back.llamadas(LISTA).at(-1)?.status, { timeout: 10_000 }).toEqual(["activado"]);
  });

  // TF-185
  test("guardar un usuario con avisos del back los muestra", { tag: "@bug-1815" }, async ({ page, back }) => {
    const aviso = "Empleado F-12: no se pudo actualizar el nombre";
    back.simular(ACTUALIZAR, { success: true, response: { data: { updated: ["name"], warnings: [aviso] } } });
    await abrirUsuarios(page, back);

    await page.getByTitle("Editar").first().click({ timeout: 45_000 });
    await page.getByLabel("* Nombre").fill("Ana María QA");
    await page.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(ACTUALIZAR)[0]).toMatchObject({ record_id: ID, name: "Ana María QA", email: "", phone: "", role: "" });
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy solo dice "Usuario actualizado" y descarta los warnings.
    expect(await page.getByText(aviso).count()).toBeGreaterThan(0);
  });

  // TF-577
  test("si las opciones llegan con el alta abierta no se borra lo escrito", { tag: "@bug-1979" }, async ({ page, back }) => {
    // Se retienen las opciones de Uso horario e Idioma hasta después de escribir.
    let liberar = () => {};
    const listas = new Promise<void>((resolver) => (liberar = resolver));
    await page.route("**/scripts/run/", async (route) => {
      if (route.request().postDataJSON()?.option !== "get_user_options") return route.fallback();
      await listas;
      await route.fallback();
    });
    await abrirUsuarios(page, back);

    await page.getByRole("button", { name: "Nuevo usuario" }).click({ timeout: 45_000 });
    const modal = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "Nuevo usuario" }) });
    await modal.getByLabel("* Nombre").fill("Luis QA");
    liberar();
    await page.waitForTimeout(2_000);

    // Hoy UserFormModal hace form.reset cada vez que cambian las opciones y borra lo capturado.
    await expect(modal.getByLabel("* Nombre")).toHaveValue("Luis QA");
  });

  // TF-186
  test("crear usuario manda sus datos y con error el modal se queda abierto", async ({ page, back }) => {
    back.simular(CREAR, errorDelRunner("El username luis.qa ya existe."));
    await abrirUsuarios(page, back);

    await page.getByRole("button", { name: "Nuevo usuario" }).click({ timeout: 45_000 });
    const modal = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "Nuevo usuario" }) });
    await modal.getByLabel("* Nombre").fill("Luis QA");
    await modal.getByLabel("* Username").fill("luis.qa");
    await modal.getByLabel("* Email").fill("luis.qa@example.com");
    await modal.getByLabel("* Teléfono").fill("8100001111");
    await modal.getByLabel("* Puesto").fill("Recepción");
    await modal.getByRole("button", { name: "Crear usuario" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0]).toMatchObject({
      name: "Luis QA",
      username: "luis.qa",
      email: "luis.qa@example.com",
      phone: "8100001111",
      role: "Recepción",
      empleado: "",
      timezone: "America/Mexico_City",
      language: "es_MX",
    });
    await expect(page.getByText(/luis\.qa ya existe/).first()).toBeVisible({ timeout: 10_000 });
    await expect(modal).toBeVisible();
  });

  // TF-476
  test("crear usuario ligado a un empleado existente manda el nombre del empleado", async ({ page, back }) => {
    back.simular(CREAR, { success: true, response: { data: { record_id: "0000000000000000000000e6" } } });
    await abrirUsuarios(page, back);

    await page.getByRole("button", { name: "Nuevo usuario" }).click({ timeout: 45_000 });
    const modal = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "Nuevo usuario" }) });
    await modal.getByLabel("* Nombre", { exact: true }).fill("Luis QA");
    await modal.getByLabel("* Username").fill("luis.qa");
    await modal.getByLabel("* Email").fill("luis.qa@example.com");
    await modal.getByLabel("* Teléfono").fill("8100001111");
    await modal.getByLabel("* Puesto").fill("Recepción");
    await modal.getByLabel("Empleado", { exact: true }).click();
    await page.getByRole("option", { name: "Ligar a empleado existente" }).click();
    await modal.getByLabel("* Nombre del empleado a ligar").fill("Luis Pérez QA");
    await modal.getByRole("button", { name: "Crear usuario" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0]).toMatchObject({ empleado: "ligar_empleado", empleado_nombre: "Luis Pérez QA" });
  });

  // TF-477
  test("crear usuario con contraseña la manda y avisa que queda activo", async ({ page, back }) => {
    back.simular(CREAR, { success: true, response: { data: { record_id: "0000000000000000000000e6" } } });
    await abrirUsuarios(page, back);

    await page.getByRole("button", { name: "Nuevo usuario" }).click({ timeout: 45_000 });
    const modal = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "Nuevo usuario" }) });
    await modal.getByLabel("* Nombre", { exact: true }).fill("Luis QA");
    await modal.getByLabel("* Username").fill("luis.qa");
    await modal.getByLabel("* Email").fill("luis.qa@example.com");
    await modal.getByLabel("* Teléfono").fill("8100001111");
    await modal.getByLabel("* Puesto").fill("Recepción");
    // Contraseña de prueba: el alta se simula.
    await modal.getByLabel("Contraseña").fill("ClaveQaPrueba1");
    await modal.getByRole("button", { name: "Crear usuario" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0]).toMatchObject({ username: "luis.qa", password: "ClaveQaPrueba1" });
    await expect(page.getByText("Usuario creado y activo con la contraseña capturada")).toBeVisible({ timeout: 10_000 });
    await expect(modal).toHaveCount(0);
  });

  // TF-478
  test("buscar por nombre pide los usuarios con ese nombre", async ({ page, back }) => {
    await abrirUsuarios(page, back);
    await expect(page.getByText("ana.qa").first()).toBeVisible({ timeout: 45_000 });

    await page.getByPlaceholder("Buscar por nombre, email, username o estatus...").fill("Ana");
    await page
      .locator("div.cursor-pointer")
      .filter({ has: page.locator("span").filter({ hasText: /^Buscar Ana en\s*Nombre$/ }) })
      .click();

    await expect.poll(() => back.llamadas(LISTA).at(-1)?.name, { timeout: 10_000 }).toEqual(["Ana"]);
  });

  // TF-479
  test("la página siguiente pide los usuarios que siguen", async ({ page, back }) => {
    // 45 usuarios en páginas de 20: el back solo regresa la fila de Ana.
    await abrirUsuarios(page, back, { success: true, response: { data: { records: [ANA], total_records: 45, total_pages: 3, actual_page: 1, records_on_page: 1 } } });
    await expect(page.getByText("ana.qa").first()).toBeVisible({ timeout: 45_000 });

    await page.getByRole("button", { name: "Go to next page" }).click();

    await expect.poll(() => back.llamadas(LISTA).at(-1)?.offset, { timeout: 10_000 }).toBe(20);
    expect(back.llamadas(LISTA).at(-1)?.limit).toBe(20);
  });

  // TF-480
  test("restaurar contraseña manda el registro y avisa a qué correo se envió", async ({ page, back }) => {
    const RESTAURAR = "users_sdk.py:reset_password";
    back.simular(RESTAURAR, { success: true, response: { data: { status: "restaurar" } } });
    await abrirUsuarios(page, back);

    await page.getByTitle("Ver detalle").first().click({ timeout: 45_000 });
    await page.getByRole("button", { name: "Restaurar contraseña" }).click();
    await page.getByRole("button", { name: "Enviar correo" }).click();

    await expect.poll(() => back.llamadas(RESTAURAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(RESTAURAR)[0]).toMatchObject({ record_id: ID });
    await expect(page.getByText("Se envió un correo para restaurar la contraseña a ana.qa@example.com")).toBeVisible({ timeout: 10_000 });
  });

  // TF-502
  test("ver detalle pide el usuario y muestra sus empleados ligados", async ({ page, back }) => {
    await abrirUsuarios(page, back);
    back.simular(DETALLE, {
      success: true,
      response: {
        data: {
          user: ANA,
          employees: [{ id: "0000000000000000000000e7", name: "Ana García QA", status: "activo", position: "Guardia", department: "Seguridad QA" }],
          roles: [],
          roles_editable: false,
        },
      },
    });

    await page.getByTitle("Ver detalle").first().click({ timeout: 45_000 });

    await expect.poll(() => back.llamadas(DETALLE).at(-1)?.record_id, { timeout: 10_000 }).toBe(ID);
    await expect(page.getByText("Empleados ligados (1)")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("Ana García QA")).toBeVisible();
  });

  // TF-503
  test("editar solo el email manda el email nuevo y vacío lo que no cambió", async ({ page, back }) => {
    back.simular(ACTUALIZAR, { success: true, response: { data: { updated: ["email"], warnings: [] } } });
    await abrirUsuarios(page, back);

    await page.getByTitle("Editar").first().click({ timeout: 45_000 });
    await page.getByLabel("* Email").fill("ana.nueva.qa@example.com");
    await page.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    // Vacío = sin cambio para el back.
    expect(back.llamadas(ACTUALIZAR)[0]).toMatchObject({
      record_id: ID,
      email: "ana.nueva.qa@example.com",
      name: "",
      phone: "",
      role: "",
      timezone: "",
      language: "",
    });
  });

  // TF-504
  test("guardar la edición sin cambios avisa y no manda nada", async ({ page, back }) => {
    await abrirUsuarios(page, back);

    await page.getByTitle("Editar").first().click({ timeout: 45_000 });
    await expect(page.getByLabel("* Email")).toHaveValue(ANA.email, { timeout: 10_000 });
    await page.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect(page.getByText("No hay cambios que guardar.")).toBeVisible({ timeout: 10_000 });
    expect(back.llamadas(ACTUALIZAR)).toHaveLength(0);
  });

  // TF-505
  test("crear usuario con crear empleado manda la opción de empleado", async ({ page, back }) => {
    back.simular(CREAR, { success: true, response: { data: { record_id: "0000000000000000000000e6" } } });
    await abrirUsuarios(page, back);

    await page.getByRole("button", { name: "Nuevo usuario" }).click({ timeout: 45_000 });
    const modal = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "Nuevo usuario" }) });
    await modal.getByLabel("* Nombre", { exact: true }).fill("Luis QA");
    await modal.getByLabel("* Username").fill("luis.qa");
    await modal.getByLabel("* Email").fill("luis.qa@example.com");
    await modal.getByLabel("* Teléfono").fill("8100001111");
    await modal.getByLabel("* Puesto").fill("Recepción");
    await modal.getByLabel("Empleado", { exact: true }).click();
    await page.getByRole("option", { name: "Crear empleado" }).click();
    await modal.getByRole("button", { name: "Crear usuario" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0]).toMatchObject({ empleado: "crear_empleado", empleado_nombre: "" });
  });

  // TF-506
  test("la alta masiva con crear empleado para todos lo manda en el lote", async ({ page, back }) => {
    back.simular(CREAR_VARIOS, { success: true, response: { data: { created: 1, rejected: [] } } });
    await abrirUsuarios(page, back);

    const hoja = XLSX.utils.aoa_to_sheet([
      ["Nombre", "Username", "Email", "Teléfono", "Rol"],
      ["Carla QA", "carla.qa", "carla.qa@example.com", "8100002222", "Guardia"],
    ]);
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, "Usuarios");
    const archivo = XLSX.write(libro, { type: "buffer", bookType: "xlsx" }) as Buffer;

    await page.getByRole("button", { name: "Importar" }).click({ timeout: 45_000 });
    await page.locator('input[type="file"][accept=".xlsx"]').setInputFiles({
      name: "usuarios-qa.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: archivo,
    });
    await page.getByRole("checkbox", { name: "Crear empleado para todos los usuarios" }).click();
    await page.getByRole("button", { name: /Crear 1 usuario\(s\)/ }).click();

    await expect.poll(() => back.llamadas(CREAR_VARIOS).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR_VARIOS)[0]).toMatchObject({ create_employee: true });
    expect(back.llamadas(CREAR_VARIOS)[0].rows.map((r: { username: string }) => r.username)).toEqual(["carla.qa"]);
  });

  // TF-187
  test("la alta masiva muestra la fila real del excel con filas vacías", { tag: "@bug-1816" }, async ({ page, back }) => {
    back.simular(CREAR_VARIOS, { success: true, response: { data: { created: 1, rejected: [{ row: 2, username: "beto.qa", msg: "El username beto.qa ya existe." }] } } });
    await abrirUsuarios(page, back);

    // Encabezado en la fila 1, un usuario en la 2, la 3 vacía y otro usuario en la 4.
    const hoja = XLSX.utils.aoa_to_sheet([
      ["Nombre", "Username", "Email", "Teléfono", "Rol"],
      ["Carla QA", "carla.qa", "carla.qa@example.com", "8100002222", "Guardia"],
      [],
      ["Beto QA", "beto.qa", "beto.qa@example.com", "8100003333", "Guardia"],
    ]);
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, "Usuarios");
    const archivo = XLSX.write(libro, { type: "buffer", bookType: "xlsx" }) as Buffer;

    await page.getByRole("button", { name: "Importar" }).click({ timeout: 45_000 });
    await page.locator('input[type="file"][accept=".xlsx"]').setInputFiles({
      name: "usuarios-qa.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: archivo,
    });
    await page.getByRole("button", { name: /Crear 2 usuario\(s\)/ }).click();

    await expect.poll(() => back.llamadas(CREAR_VARIOS).length, { timeout: 10_000 }).toBe(1);
    const rechazado = page.getByRole("row").filter({ hasText: "beto.qa" }).last();
    // Hoy la fila vacía se omite al leer la hoja y el número sale corrido: dice 3.
    await expect(rechazado.getByRole("cell").first()).toHaveText("4", { timeout: 10_000 });
  });

  test("la alta masiva va por lotes chicos y un lote sin respuesta no se da por rechazado", { tag: "@bug-1877" }, async ({ page, back }) => {
    back.simular(CREAR_VARIOS, { success: true, response: { data: { created: 1, rejected: [] } } });
    await abrirUsuarios(page, back);
    // Lote 1: la conexión se corta ("Failed to fetch"). Lote 2: el gateway vence y
    // contesta un 504 en HTML. Lote 3: sigue al mock del back.
    const lotes: string[][] = [];
    await page.route("**/scripts/run/", async (route) => {
      const body = route.request().postDataJSON() ?? {};
      if (body.option !== "create_users") return route.fallback();
      lotes.push(body.rows.map((r: { username: string }) => r.username));
      if (lotes.length === 1) return route.abort("failed");
      if (lotes.length === 2)
        return route.fulfill({ status: 504, contentType: "text/html", body: "<html><body>504 Gateway Time-out</body></html>" });
      return route.fallback();
    });

    const hoja = XLSX.utils.aoa_to_sheet([
      ["Nombre", "Username", "Email", "Teléfono", "Rol"],
      ["Carla QA", "carla.qa", "carla.qa@example.com", "8100002222", "Guardia"],
      ["Beto QA", "beto.qa", "beto.qa@example.com", "8100003333", "Guardia"],
      ["Eva QA", "eva.qa", "eva.qa@example.com", "8100005555", "Guardia"],
      ["Fer QA", "fer.qa", "fer.qa@example.com", "8100006666", "Guardia"],
      ["Dani QA", "dani.qa", "dani.qa@example.com", "8100004444", "Guardia"],
    ]);
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, "Usuarios");
    const archivo = XLSX.write(libro, { type: "buffer", bookType: "xlsx" }) as Buffer;

    await page.getByRole("button", { name: "Importar" }).click({ timeout: 45_000 });
    await page.locator('input[type="file"][accept=".xlsx"]').setInputFiles({
      name: "usuarios-qa.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: archivo,
    });
    await page.getByRole("button", { name: /Crear 5 usuario\(s\)/ }).click();

    await expect.poll(() => lotes.length, { timeout: 10_000 }).toBe(3);
    expect(lotes).toEqual([["carla.qa", "beto.qa"], ["eva.qa", "fer.qa"], ["dani.qa"]]);
    for (const username of ["carla.qa", "beto.qa", "eva.qa", "fer.qa"]) {
      const fila = page.getByRole("row").filter({ hasText: username }).last();
      await expect(fila).toContainText("Alta sin confirmar", { timeout: 10_000 });
    }
    await expect(page.getByRole("row").filter({ hasText: "dani.qa" })).toHaveCount(0);
  });
});
