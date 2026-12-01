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

test.describe("configuracion · menús", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-069
  test("resincronizar avisa cuando el back no lo hizo", async ({ page, back }) => {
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
  test("reaplicar un rol en modo agregar no deja a los usuarios sin sus menús", async ({ page, back }) => {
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
});
