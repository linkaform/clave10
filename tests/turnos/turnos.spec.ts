import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * turnos: /dashboard/turnos (Inicio/Cierre). No hay preproducción: el turno
 * sale de respuestas guardadas y nunca se abre ni se cierra uno real. La
 * caseta es "Caseta QA" de "Planta QA" (también en booth-storage), con los
 * guardias "Apoyo QA Uno" y "Apoyo QA Dos" y los roles Guardia y Rondinero
 * del usuario. Sin cámara en el navegador, la foto se salta con "Continuar
 * sin foto". Todas las escrituras se simulan.
 */
const RUTA = "turnos";
const CASETA = "Caseta QA";
const UBICACION = "Planta QA";
const INICIAR = "script_turnos.py:checkin";
const CERRAR = "script_turnos.py:checkout";
const OK = { success: true, response: { data: { status_code: 201, json: { id: "ci-qa-1" }, registro_de_asistencia: "Correcto" } } };

/** Deja el turno abierto en la caseta, con su checkin_id. */
const turnoAbierto = (data: any) => {
  data.guard.status_turn = "Turno Abierto";
  data.guard.checkin_date = "2026-12-02 08:00:00";
  data.booth_status = { ...data.booth_status, status: "Abierta", checkin_id: "ci-qa-1" };
};

/**
 * Simula las lecturas y abre la pantalla. `turno` cambia la copia de load_shift
 * (p. ej. para dejar el turno abierto).
 */
async function abrirTurnos(page: Page, back: Back, turno?: (data: any) => void) {
  back.simularDesde(RUTA, ["script_turnos__load_shift", "script_turnos__guardias_de_apoyo", "pase_de_acceso__catalogos_pase_location"], {
    script_turnos__load_shift: turno ?? (() => {}),
  });
  await page.addInitScript(
    ({ area, location }) => {
      localStorage.setItem("booth-storage", JSON.stringify({ state: { area, location, extra_locations: [] }, version: 0 }));
      localStorage.setItem("selected-locations-storage", JSON.stringify({ state: { selectedLocations: [location] }, version: 0 }));
    },
    { area: CASETA, location: UBICACION },
  );
  await abrir(page, RUTA);
}

const TURNO = "script_turnos.py:load_shift";
/** Casetas del usuario como las regresa get_user_booths (la actual y otra). */
const CASETAS = {
  success: true,
  response: {
    data: [
      { area: CASETA, location: UBICACION, status: "Disponible", extra_locations: [] },
      { area: "Caseta Norte QA", location: "Planta Norte QA", status: "Disponible", extra_locations: ["Planta Sur QA"] },
    ],
  },
};

/**
 * Abre Turnos con las casetas del usuario. load_shift contesta con la caseta
 * que se le pide, como el back: la pantalla guarda la caseta que regresa.
 */
async function abrirConCasetas(page: Page, back: Back) {
  let turno: any;
  await abrirTurnos(page, back, (data) => (turno = data));
  back.simular("script_turnos.py:get_user_booths", CASETAS);
  back.simular(TURNO, (body: any) => {
    const caseta = CASETAS.response.data.find((c) => c.area === body.area) ?? CASETAS.response.data[0];
    const copia = structuredClone(turno);
    Object.assign(copia.location, { name: caseta.location, area: caseta.area, extra_locations: caseta.extra_locations });
    Object.assign(copia.guard, { area: caseta.area, location: caseta.location });
    return { success: true, response: { data: copia } };
  });
}

/** Así contesta el runner cuando el script lanza una excepción (HTTP 400). */
async function fallarCon(page: Page, option: string, mensaje: string) {
  await page.route("**/scripts/run/", async (route) => {
    if (route.request().postDataJSON()?.option !== option) return route.fallback();
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { title: "Advertencia", msg: [mensaje] } } }),
    });
  });
}

/** Iniciar Turno → elige el rol Guardia → salta la foto → regresa el modal de confirmación. */
async function iniciarTurno(page: Page) {
  await page.getByRole("button", { name: "Iniciar Turno" }).click();
  const foto = page.getByRole("dialog", { name: "Tomar Fotografía" });
  await foto.getByRole("combobox").fill("Guardia");
  await page.keyboard.press("Enter");
  await foto.getByRole("button", { name: "Continuar sin foto" }).click();
  const confirmacion = page.getByRole("dialog", { name: "Confirmación" });
  await expect(confirmacion.getByText(/Desea iniciar el turno/)).toBeVisible();
  return confirmacion;
}

test.describe("turnos", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-094
  test("iniciar turno manda la caseta, la ubicación, los guardias y los roles", async ({ page, back }) => {
    back.simular(INICIAR, OK);
    await abrirTurnos(page, back);

    await page.getByRole("row").filter({ hasText: "Apoyo QA Uno" }).getByRole("checkbox", { name: "Select row" }).click();
    const confirmacion = await iniciarTurno(page);
    await confirmacion.getByRole("button", { name: "Confirmar" }).click();

    await expect.poll(() => back.llamadas(INICIAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(INICIAR)[0]).toMatchObject({
      area: CASETA,
      location: UBICACION,
      employee_list: [{ user_id: 990011, name: "Apoyo QA Uno" }],
      fotografia: [],
      roles: ["Guardia"],
      option: "checkin",
      script_name: "script_turnos.py",
    });
    await expect(page.getByText("Turno iniciado correctamente.")).toBeVisible();
  });

  // TF-095
  test("si el back rechaza el inicio de turno muestra su mensaje", async ({ page, back }) => {
    await abrirTurnos(page, back);
    await fallarCon(page, "checkin", "El usuario no puede hacer check-in en la caseta: Caseta QA - Planta QA.");

    const confirmacion = await iniciarTurno(page);
    await confirmacion.getByRole("button", { name: "Confirmar" }).click();

    await expect(page.getByText(/no puede hacer check-in en la caseta/)).toBeVisible({ timeout: 10_000 });
    // Se queda abierto para reintentar.
    await expect(confirmacion).toBeVisible();
  });

  // TF-096
  test("un usuario sin casetas configuradas ve el aviso en lugar de una pantalla en blanco", { tag: "@bug-1733" }, async ({ page, back }) => {
    // Si la página truena, la app reporta el error con log_client_error.
    back.simular("pase_de_acceso_use_api.py:log_client_error", { success: true, response: { data: {} } });
    // Así contesta load_shift cuando el usuario no tiene casetas: solo context, sin guard ni location.
    await abrirTurnos(page, back, (data) => {
      for (const llave of Object.keys(data)) delete data[llave];
      data.context = { information: "Este usuario no esta configurado con Turnos" };
    });

    // Hoy turn-status lee shift.guard.status_turn sin revisar y la página truena.
    await expect(page.getByText(/no esta configurado con Turnos|Configuraci.n Incompleta/)).toBeVisible({ timeout: 45_000 });
  });

  // TF-097
  test("si el back rechaza al guardia de apoyo muestra su mensaje", { tag: "@bug-1734" }, async ({ page, back }) => {
    await abrirTurnos(page, back, turnoAbierto);
    await fallarCon(page, "update_guards", "El usuario con id [990013]. Se encuentra actualmente registrado en una caseta.");

    await page.getByRole("button", { name: "Guardia Apoyo" }).click();
    const modal = page.getByRole("dialog", { name: "Guardias" });
    await modal.getByText("Apoyo QA Tres").click();
    await modal.getByRole("button", { name: "Agregar" }).click();

    // Hoy el hook lee error.msg.msg y muestra "Hubo un error al agregar el guardia.".
    await expect(page.getByText(/Se encuentra actualmente registrado en una caseta/)).toBeVisible({ timeout: 10_000 });
  });

  // TF-098
  test("seleccionar todos los guardias los manda al iniciar turno", { tag: "@bug-1735" }, async ({ page, back }) => {
    back.simular(INICIAR, OK);
    await abrirTurnos(page, back);

    await page.getByRole("checkbox", { name: "Select all" }).click();
    const confirmacion = await iniciarTurno(page);
    await confirmacion.getByRole("button", { name: "Confirmar" }).click();

    await expect.poll(() => back.llamadas(INICIAR).length, { timeout: 10_000 }).toBe(1);
    // Hoy "Select all" marca las filas pero no las agrega: employee_list va vacío.
    expect(back.llamadas(INICIAR)[0].employee_list).toEqual([
      { user_id: 990011, name: "Apoyo QA Uno" },
      { user_id: 990012, name: "Apoyo QA Dos" },
    ]);
  });

  // TF-099
  test("cerrar turno manda la caseta, la ubicación y el checkin_id", async ({ page, back }) => {
    back.simular(CERRAR, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirTurnos(page, back, turnoAbierto);

    await page.getByRole("button", { name: "Cerrar Turno" }).click();
    await page.getByRole("dialog", { name: "Tomar Fotografía" }).getByRole("button", { name: "Continuar sin foto" }).click();
    const confirmacion = page.getByRole("dialog", { name: "Confirmación" });
    await expect(confirmacion.getByText(/Est.s a punto de cerrar el turno/)).toBeVisible();
    await confirmacion.getByRole("button", { name: "Confirmar" }).click();

    await expect.poll(() => back.llamadas(CERRAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CERRAR)[0]).toMatchObject({
      area: CASETA,
      location: UBICACION,
      checkin_id: "ci-qa-1",
      fotografia: [],
      option: "checkout",
      script_name: "script_turnos.py",
    });
    await expect(page.getByText("Turno cerrado correctamente.")).toBeVisible();
  });

  // TF-101
  test("editar el suplente manda el nombre nuevo al iniciar turno", async ({ page, back }) => {
    back.simular(INICIAR, OK);
    back.simular("script_turnos.py:update_delete_suplente", { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirTurnos(page, back, (data) => {
      data.guard.nombre_suplente = "Suplente QA";
    });

    const suplente = page.locator("div").filter({ has: page.getByText("Suplente QA", { exact: true }) }).filter({ has: page.locator("svg.lucide-pencil") }).last();
    await suplente.locator("button:has(svg.lucide-pencil)").click();
    const editar = page.getByRole("dialog", { name: "Editar Suplente" });
    await editar.getByPlaceholder("Nombre del suplente").fill("Suplente QA Nuevo");
    await editar.getByRole("button", { name: "Confirmar" }).click();
    await expect(page.getByText("Suplente QA Nuevo", { exact: true })).toBeVisible();

    const confirmacion = await iniciarTurno(page);
    await confirmacion.getByRole("button", { name: "Confirmar" }).click();

    await expect.poll(() => back.llamadas(INICIAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(INICIAR)[0].nombre_suplente).toBe("Suplente QA Nuevo");
  });

  // TF-102
  test("si el inicio de turno regresa un error que no es 400 no avisa que se inició", { tag: "@bug-1739" }, async ({ page, back }) => {
    // Así regresa do_checkin la respuesta de LKF cuando no es 201 (p. ej. sin permisos).
    back.simular(INICIAR, { success: true, response: { data: { status_code: 401, json: { error: "El guardia no tiene permisos sobre el formulario" } } } });
    await abrirTurnos(page, back);

    const confirmacion = await iniciarTurno(page);
    await confirmacion.getByRole("button", { name: "Confirmar" }).click();

    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Se revisa en cuanto sale el aviso (los avisos se borran solos a los segundos).
    // Hoy solo el status_code 400 cuenta como error: con 401 dice que el turno se inició.
    expect(await page.getByText("Turno iniciado correctamente.").count()).toBe(0);
  });

  // TF-103
  test("confirmar la salida de un guardia la manda una sola vez", async ({ page, back }) => {
    await abrirTurnos(page, back, turnoAbierto);
    // El back tarda en responder, como en producción: da tiempo a un segundo clic.
    let salidas = 0;
    await page.route("**/scripts/run/", async (route) => {
      if (route.request().postDataJSON()?.option !== "checkout") return route.fallback();
      salidas += 1;
      await new Promise((r) => setTimeout(r, 1_500));
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, response: { data: [{ status_code: 202 }] } }) });
    });

    await page.getByRole("row").filter({ hasText: "Apoyo QA Uno" }).locator("div.cursor-pointer").click();
    const confirmacion = page.getByRole("dialog", { name: "Confirmación" });
    await expect(confirmacion.getByText(/registrar la salida del guardia/)).toBeVisible();
    const confirmar = confirmacion.getByRole("button", { name: "Confirmar" });
    await confirmar.click();
    await confirmar.click({ force: true, timeout: 3_000 }).catch(() => {});

    await expect(page.getByText("Checkout de guardias realizado correctamente.").first()).toBeVisible({ timeout: 10_000 });
    expect(salidas).toBe(1);
  });

  // TF-270
  test("la pantalla pide el turno de la caseta guardada", async ({ page, back }) => {
    await abrirTurnos(page, back);

    await expect.poll(() => back.llamadas("script_turnos.py:load_shift").length, { timeout: 45_000 }).toBeGreaterThan(0);
    expect(back.llamadas("script_turnos.py:load_shift")[0]).toMatchObject({ area: CASETA, location: UBICACION });
  });

  // TF-271
  test("la barra lateral muestra la ubicación y la caseta", async ({ page, back }) => {
    await abrirTurnos(page, back);

    // Cada dato es una etiqueta seguida de su valor (location de la respuesta guardada de load_shift).
    const valor = (etiqueta: string) => page.getByText(etiqueta, { exact: true }).locator("xpath=following::p[1]");
    await expect(valor("Ubicación:")).toHaveText(UBICACION, { timeout: 45_000 });
    await expect(valor("Ciudad:")).toHaveText("Monterrey");
    await expect(valor("Estado:")).toHaveText("Nuevo León");
    await expect(valor("Dirección:")).toHaveText("Av. Prueba 100");
    await expect(valor("Caseta:")).toHaveText(CASETA);
  });

  // TF-449
  test("cambiar imagen sube la foto y la deja como foto de perfil", async ({ page, back }) => {
    const FOTO = "https://f001.backblazeb2.com/file/qa/perfil-qa.jpg";
    // La foto va directo a user_admin de LinkaForm, fuera de scripts/run: se intercepta para no tocar el usuario real.
    const llamadas: { metodo: string; url: string; body: string | null }[] = [];
    await page.route("**/user_admin/**", (route) => {
      const req = route.request();
      llamadas.push({ metodo: req.method(), url: req.url(), body: req.method() === "PATCH" ? req.postData() : null });
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(req.method() === "POST" ? { thumb: FOTO } : {}) });
    });
    await abrirTurnos(page, back);
    await expect(page.getByRole("button", { name: "Cambiar Imagen" })).toBeVisible({ timeout: 45_000 });

    await page.locator('input[type="file"][accept="image/*"]').setInputFiles({ name: "perfil-qa.jpg", mimeType: "image/jpeg", buffer: Buffer.from("foto de prueba") });

    await expect(page.getByText("Foto de perfil cambiada correctamente")).toBeVisible({ timeout: 10_000 });
    expect(llamadas.map((l) => l.metodo)).toEqual(["POST", "PATCH"]);
    expect(llamadas[0].url).toMatch(/profile_picture/);
    // El thumb que regresa la subida queda como foto del usuario.
    expect(JSON.parse(llamadas[1].body ?? "{}")).toEqual({ thumb: FOTO });
  });

  // TF-450
  test("si la foto de perfil no se sube avisa el error", { tag: "@bug-1935" }, async ({ page, back }) => {
    const metodos: string[] = [];
    await page.route("**/user_admin/**", (route) => {
      metodos.push(route.request().method());
      return route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ detail: "Error QA" }) });
    });
    await abrirTurnos(page, back);
    await expect(page.getByRole("button", { name: "Cambiar Imagen" })).toBeVisible({ timeout: 45_000 });

    await page.locator('input[type="file"][accept="image/*"]').setInputFiles({ name: "perfil-qa.jpg", mimeType: "image/jpeg", buffer: Buffer.from("foto de prueba") });

    await expect.poll(() => metodos.length, { timeout: 10_000 }).toBeGreaterThan(0);
    // Sin thumb no se guarda nada.
    expect(metodos).not.toContain("PATCH");
    // Hoy handleFileChange solo actúa si llega thumb: no avisa que falló.
    await expect(page.locator('[data-sonner-toast][data-type="error"]').first()).toBeVisible({ timeout: 10_000 });
  });

  // TF-272
  test("iniciar turno con dos roles manda los dos", async ({ page, back }) => {
    back.simular(INICIAR, OK);
    await abrirTurnos(page, back);

    await page.getByRole("button", { name: "Iniciar Turno" }).click({ timeout: 45_000 });
    const foto = page.getByRole("dialog", { name: "Tomar Fotografía" });
    for (const rol of ["Guardia", "Rondinero"]) {
      await foto.getByRole("combobox").fill(rol);
      await page.keyboard.press("Enter");
    }
    await foto.getByRole("button", { name: "Continuar sin foto" }).click();
    await page.getByRole("dialog", { name: "Confirmación" }).getByRole("button", { name: "Confirmar" }).click();

    await expect.poll(() => back.llamadas(INICIAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(INICIAR)[0].roles).toEqual(["Guardia", "Rondinero"]);
  });

  // TF-273
  test("las tarjetas del resumen ligan a su pantalla", async ({ page, back }) => {
    await abrirTurnos(page, back);

    const tarjetas: [string, string][] = [
      ["Visitas Dentro", "/dashboard/bitacoras"],
      ["Incidencias Pendientes", "/dashboard/incidencias"],
      ["Fallas Pendientes", "/dashboard/incidencias"],
      ["Articulos Concesionados", "/dashboard/articulos"],
      ["Vehículos Dentro", "/dashboard/bitacoras"],
      ["Equipos Dentro", "/dashboard/bitacoras"],
    ];
    for (const [titulo, liga] of tarjetas) {
      await expect(page.getByRole("link").filter({ hasText: titulo })).toHaveAttribute("href", liga, { timeout: 45_000 });
    }
  });

  // TF-572
  test("si las casetas no cargan cambiar caseta avisa el error", { tag: "@bug-1971" }, async ({ page, back }) => {
    await fallarCon(page, "get_user_booths", "Casetas QA no disponibles");
    await abrirTurnos(page, back);

    await page.getByRole("button", { name: "Cambiar Caseta" }).click({ timeout: 45_000 });

    // Hoy useHandleBooth regresa [] sin revisar el error: la lista sale vacía sin aviso.
    const aviso = page.locator('[data-sonner-toast][data-type="error"]').or(page.getByText(/Casetas QA no disponibles/));
    await expect(aviso.first()).toBeVisible({ timeout: 20_000 });
  });

  // TF-349
  test("cambiar caseta pide el turno de la caseta elegida y la guarda", async ({ page, back }) => {
    await abrirConCasetas(page, back);
    await page.getByRole("button", { name: "Cambiar Caseta" }).click({ timeout: 45_000 });
    await page.getByRole("dialog", { name: "Cambiar caseta" }).getByText("Caseta Norte QA", { exact: true }).click();

    await expect
      .poll(() => back.llamadas(TURNO).at(-1), { timeout: 10_000 })
      .toMatchObject({ area: "Caseta Norte QA", location: "Planta Norte QA" });
    // La caseta queda guardada en el navegador, con sus ubicaciones extra.
    await expect
      .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("booth-storage") ?? "{}").state), { timeout: 10_000 })
      .toMatchObject({ area: "Caseta Norte QA", location: "Planta Norte QA", extra_locations: ["Planta Sur QA"] });
  });

  // TF-350
  test("el buscador de cambiar caseta filtra por área o ubicación", async ({ page, back }) => {
    await abrirConCasetas(page, back);
    await page.getByRole("button", { name: "Cambiar Caseta" }).click({ timeout: 45_000 });
    const modal = page.getByRole("dialog", { name: "Cambiar caseta" });
    await expect(modal.getByText(CASETA, { exact: true })).toBeVisible({ timeout: 10_000 });

    await modal.getByPlaceholder("Buscar por área o ubicación...").fill("norte");
    await expect(modal.getByText("Caseta Norte QA", { exact: true })).toBeVisible();
    await expect(modal.getByText(CASETA, { exact: true })).toHaveCount(0);

    await modal.getByPlaceholder("Buscar por área o ubicación...").fill("Planta Sin QA");
    await expect(modal.getByText("No se encontraron resultados.")).toBeVisible();
  });

  // TF-351
  test("con el turno abierto no deja cambiar de caseta", async ({ page, back }) => {
    await abrirTurnos(page, back, turnoAbierto);

    await expect(page.getByRole("button", { name: "Cerrar Turno" })).toBeVisible({ timeout: 45_000 });
    await expect(page.getByRole("button", { name: "Cambiar Caseta" })).toBeDisabled();
  });
});
