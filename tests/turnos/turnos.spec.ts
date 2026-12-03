import fs from "node:fs";
import path from "node:path";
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
const FOTO_CIERRE = [{ file_name: "cierre-qa.jpg", file_url: "https://f001.backblazeb2.com/file/qa/cierre-qa.jpg" }];

/** Deja el turno abierto en la caseta, con su checkin_id. */
const turnoAbierto = (data: any) => {
  data.guard.status_turn = "Turno Abierto";
  data.guard.checkin_date = "2026-12-02 08:00:00";
  data.booth_status = { ...data.booth_status, status: "Abierta", checkin_id: "ci-qa-1" };
};

/** Id del usuario de la sesión de pruebas (userId_soter), para que el turno sea suyo. */
function idDelUsuario(): number {
  const sesion = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "tests", ".auth", "user.json"), "utf8"));
  const guardado = sesion.origins.flatMap((o: any) => o.localStorage).find((i: any) => i.name === "userId_soter");
  return Number(guardado?.value);
}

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

  // TF-100
  test("con la foto de cierre ya tomada cerrar turno la manda", { tag: "@bug-1738" }, async ({ page, back }) => {
    back.simular(CERRAR, { success: true, response: { data: { status_code: 202, json: {} } } });
    // El turno es del usuario de la sesión y ya trae su foto de cierre.
    await abrirTurnos(page, back, (data) => {
      turnoAbierto(data);
      data.guard.user_id = idDelUsuario();
      data.guard.end_turn_image = FOTO_CIERRE;
    });

    await page.getByRole("button", { name: "Cerrar Turno" }).click();
    const confirmacion = page.getByRole("dialog", { name: "Confirmación" });
    await confirmacion.getByRole("button", { name: "Confirmar" }).click();

    await expect.poll(() => back.llamadas(CERRAR).length, { timeout: 10_000 }).toBe(1);
    // Hoy turn-status guarda end_turn_image.length (un número) y manda fotografia 1.
    expect(back.llamadas(CERRAR)[0].fotografia).toEqual(FOTO_CIERRE);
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
  test("si el inicio de turno regresa un error que no es 400 no avisa que se inició", async ({ page, back }) => {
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
    // Hoy "Confirmar" no se bloquea ni cierra el modal: el segundo clic manda otra salida.
    expect(salidas).toBe(1);
  });
});
