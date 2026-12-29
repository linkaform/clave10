import type { Page } from "@playwright/test";
import { test, expect, abrir } from "../support/fixtures";
import type { Back } from "../support/mock-back";

/**
 * pase-entrada · opciones: tipo de visita, acompañantes, "Activar pase por
 * defecto" y comentarios del alta. La creación se simula: nunca se crea un
 * pase de verdad.
 */
const CREAR = "pase_de_acceso.py:create_access_pass";
const CREADO = { response: { data: { status_code: 201, json: { id: "000000000000000000000000" } } } };
const UBICACION = "Planta Monterrey";

/**
 * Abre el alta con la config que solo pide correo. Con `autoActivacion`, el
 * grupo de requisitos de la ubicación (menu-store, viene de get_user_menu)
 * trae "Auto Activacion" en sí y el alta ofrece "Activar pase por defecto".
 */
async function abrirAlta(page: Page, back: Back, autoActivacion = false) {
  back.simularDesde(
    "pase-entrada",
    [
      "pase_de_acceso__catalogos_pase_location",
      "script_turnos__assets_access_pass",
      "pase_de_acceso_use_api__get_config_modulo_seguridad",
    ],
    { pase_de_acceso_use_api__get_config_modulo_seguridad: (data) => (data.requerimientos = ["correo"]) },
  );
  back.simular(CREAR, CREADO);
  if (autoActivacion) {
    await page.addInitScript((ubicacion) => {
      const guardado = JSON.parse(localStorage.getItem("menu-store") || '{"state":{},"version":0}');
      guardado.state.grupoRequisitos = [
        {
          ubicacion: [ubicacion],
          datos_requeridos: [],
          envio_por: ["correo"],
          prefijo_telefonico: 52,
          tolerancia_de_entrada_previa: 15,
          tolerancia_de_entrada_posterior: 0,
          auto_activacion: "sí",
        },
      ];
      localStorage.setItem("menu-store", JSON.stringify(guardado));
    }, UBICACION);
  }
  await abrir(page, "pase-entrada");
  await expect(page.getByRole("button", { name: "Siguiente →" })).toBeEnabled({ timeout: 20_000 });
  await page.getByPlaceholder("Nombre Completo").fill("Visitante Prueba");
  await page.getByPlaceholder("example@example.com").fill("visitante@ejemplo.com");
  await page.getByRole("button", { name: "Un solo día" }).click();
}

/** Confirma y crea el pase; regresa el body de create_access_pass. */
async function crearPase(page: Page, back: Back) {
  await page.getByRole("button", { name: "Siguiente →" }).click();
  await expect(page.getByText("Confirma los detalles del pase")).toBeVisible();
  await page.getByRole("button", { name: "Crear pase" }).click();
  await expect(page.getByText("El pase de entrada se ha generado correctamente.")).toBeVisible();
  const [body] = back.llamadas(CREAR);
  return body;
}

test.describe("pase-entrada · opciones", () => {
  // TF-395
  test("elegir el tipo de visita manda el perfil del pase", async ({ page, back }) => {
    await abrirAlta(page, back);
    await page.getByText("Tipo de visita", { exact: true }).locator("xpath=following::button[@role='combobox'][1]").click();
    // Consultor es uno de los Perfiles de assets_access_pass; la opción lleva la ubicación.
    await page.getByRole("option", { name: "Consultor - Planta Monterrey", exact: true }).click();

    const body = await crearPase(page, back);
    expect(body.access_pass.perfil_pase).toBe("Consultor");
  });

  // TF-396
  test("acompañantes manda el número y los datos de cada acompañante", async ({ page, back }) => {
    await abrirAlta(page, back);
    await page.locator("input[name='acompanantes']").fill("2");
    // El número abre una fila por acompañante en la pestaña Acompañantes.
    await page.getByRole("tab", { name: "Acompañantes" }).click();
    const nombres = page.getByPlaceholder("Nombre", { exact: true });
    const correos = page.getByPlaceholder("Email", { exact: true });
    await nombres.nth(0).fill("Acompañante Uno");
    await correos.nth(0).fill("uno@ejemplo.com");
    await nombres.nth(1).fill("Acompañante Dos");
    await correos.nth(1).fill("dos@ejemplo.com");

    const body = await crearPase(page, back);
    expect(body.access_pass.acompanantes).toBe(2);
    expect(body.access_pass.acompanantes_grupo).toMatchObject([
      { nombre: "Acompañante Uno", email: "uno@ejemplo.com" },
      { nombre: "Acompañante Dos", email: "dos@ejemplo.com" },
    ]);
  });

  // TF-397
  test("Activar pase por defecto encendido manda la auto activación", async ({ page, back }) => {
    await abrirAlta(page, back, true);
    // Cuando la ubicación lo ofrece, viene encendido.
    await expect(
      page.getByText("Activar pase por defecto", { exact: true }).locator("xpath=following::button[@role='switch'][1]"),
    ).toBeChecked();

    const body = await crearPase(page, back);
    expect(body.access_pass.auto_activacion).toBe("sí");
  });

  // TF-398
  test("apagar Activar pase por defecto manda el pase sin auto activación", async ({ page, back }) => {
    await abrirAlta(page, back, true);
    const activar = page.getByText("Activar pase por defecto", { exact: true }).locator("xpath=following::button[@role='switch'][1]");
    await expect(activar).toBeChecked();
    await activar.click();

    const body = await crearPase(page, back);
    expect(body.access_pass.auto_activacion).toBe("no");
  });

  // TF-399
  test("comentarios manda la descripción y la instrucción del pase", async ({ page, back }) => {
    await abrirAlta(page, back);
    await page.getByPlaceholder("Escribe un comentario").fill("Traer casco y chaleco");

    const body = await crearPase(page, back);
    expect(body.access_pass.descripcion).toBe("Traer casco y chaleco");
    expect(body.access_pass.comentarios).toEqual([{ tipo_comentario: "pase", comentario_pase: "Traer casco y chaleco" }]);
  });

  // TF-579
  test("sin comentario el pase no lleva un comentario vacío", { tag: "@bug-1980" }, async ({ page, back }) => {
    await abrirAlta(page, back);

    const body = await crearPase(page, back);
    // Hoy arma comentarios con comentario_pase "" aunque no se escribió nada.
    expect(body.access_pass.comentarios ?? []).not.toContainEqual(expect.objectContaining({ comentario_pase: "" }));
  });

  // TF-466
  test("agregar otra ubicación de la visita manda las dos ubicaciones", async ({ page, back }) => {
    await abrirAlta(page, back);
    // Planta Monterrey viene por omisión; Planta Guadalajara es otra ubicación con escritura.
    await page.locator(".searchWrapper").first().click();
    await page.locator(".optionContainer li").filter({ hasText: /^Planta Guadalajara$/ }).click();
    await page.getByText("Ubicaciones de la visita").click();

    const body = await crearPase(page, back);
    expect(body.access_pass.ubicaciones).toEqual(["Planta Monterrey", "Planta Guadalajara"]);
  });
});
