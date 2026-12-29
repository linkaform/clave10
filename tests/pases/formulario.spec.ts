import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * pases · formulario: las acciones del modal "Pase De Entrada" que se abre con
 * el ojo de la lista (/dashboard/pases). La lista y los filtros salen de
 * respuestas guardadas (pase PASE-QA-1, activo, con correo y teléfono) y todas
 * las escrituras se simulan.
 */
const RUTA = "pases";
const LISTA = "pase_de_acceso__get_my_pases";
const ENVIAR = "pase_de_acceso_use_api.py:enviar_correo";
const ACTUALIZAR = "pase_de_acceso_use_api.py:update_pass";
const ID = "0000000000000000000000a1";
const OK = { success: true, response: { data: { status_code: 200, msg: "OK" } } };

const MIS_PASES = "pase_de_acceso.py:get_my_pases";
/** Campos del buscador como los arma el back (pases_search_fields). */
const CAMPOS_BUSCADOR = {
  success: true,
  response: {
    data: [
      { key: "folio", label: "Folio", type: "text" },
      { key: "nombre", label: "Visitante", type: "text" },
      { key: "empresa", label: "Empresa", type: "text" },
      { key: "email", label: "Email", type: "text" },
      { key: "perfil_visita", label: "Perfil", type: "text" },
      { key: "visita_a", label: "Visita a", type: "text" },
    ],
  },
};

/** Sugerencia del buscador cuyo texto es exactamente `texto`. */
const sugerencia = (page: Page, texto: RegExp) =>
  page.locator("div.cursor-pointer.h-9").filter({ has: page.locator("span").filter({ hasText: texto }) });

/** Abre la lista de pases (vista de tabla) con el pase guardado. */
async function abrirPases(page: Page, back: Back) {
  back.simularDesde(RUTA, [LISTA, "filters__pases"]);
  await abrir(page, "pases");
  await expect(page.getByRole("row").filter({ hasText: "Visitante QA Pase" })).toBeVisible({ timeout: 45_000 });
}

/** Abre el modal del pase; `cambios` modifica el pase guardado antes de responder. */
async function verPase(page: Page, back: Back, cambios?: (pase: any) => void) {
  back.simularDesde(RUTA, [LISTA, "filters__pases"], cambios ? { [LISTA]: (data) => cambios(data.records[0]) } : {});
  await abrir(page, "pases");
  const fila = page.getByRole("row").filter({ hasText: "Visitante QA Pase" });
  await expect(fila).toBeVisible({ timeout: 45_000 });
  await fila.locator("svg.lucide-eye").click();
  await expect(page.getByRole("button", { name: "Enviar Correo" })).toBeVisible();
}

test.describe("pases · formulario", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-033
  test("con un pase cancelado Enviar Correo no manda nada", { tag: "@bug-1680" }, async ({ page, back }) => {
    back.simular(ENVIAR, OK);
    await verPase(page, back, (pase) => {
      pase.estatus = "cancelado";
      pase.status_pase = "cancelado";
    });

    await page.getByRole("button", { name: "Enviar Correo" }).click();

    // Hoy manda envio:[""] y el back le recalcula el estatus: el pase se reactiva.
    await page.waitForTimeout(2_000);
    expect(back.llamadas(ENVIAR)).toEqual([]);
  });

  // TF-034 · bug 2611-1681 corregido
  test("Agregar Teléfono guarda el teléfono del pase", async ({ page, back }) => {
    back.simular(ACTUALIZAR, OK);
    await verPase(page, back, (pase) => (pase.telefono = ""));

    // Sin teléfono, Enviar SMS abre "Agregar Teléfono" en vez de enviar.
    await page.getByRole("button", { name: "Enviar SMS" }).click();
    const modal = page.getByRole("dialog", { name: "Agregar Teléfono" });
    await modal.getByPlaceholder("Teléfono").fill("8112345678");
    await modal.getByRole("button", { name: "Actualizar" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(ACTUALIZAR);
    expect(body.folio).toBe(ID);
    expect(body.access_pass).toEqual({ telefono_pase: "+528112345678" });
  });

  // TF-035
  test("Cancelar pase manda el estatus cancelado", async ({ page, back }) => {
    back.simular(ACTUALIZAR, OK);
    await verPase(page, back);

    await page.getByRole("button", { name: "Cancelar pase" }).click();
    await page.getByRole("button", { name: "Sí, cancelar" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(ACTUALIZAR);
    expect(body.folio).toBe(ID);
    expect(body.access_pass).toEqual({ status_pase: "cancelado" });
  });

  // TF-578
  test("con un pase cancelado no se ofrece cancelarlo otra vez", { tag: "@bug-1680" }, async ({ page, back }) => {
    await verPase(page, back, (pase) => {
      pase.estatus = "cancelado";
      pase.status_pase = "cancelado";
    });

    // Hoy el botón Cancelar pase no revisa el estatus del pase.
    await expect(page.getByRole("button", { name: "Cancelar pase" })).toHaveCount(0);
  });

  // TF-036
  test("Enviar Correo de un pase activo manda el envío del pase", async ({ page, back }) => {
    back.simular(ENVIAR, OK);
    await verPase(page, back);

    await page.getByRole("button", { name: "Enviar Correo" }).click();

    await expect.poll(() => back.llamadas(ENVIAR).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(ENVIAR);
    expect(body.folio).toBe(ID);
    expect(body.envio).toEqual(["enviar_correo"]);
    await expect(page.getByText("Correo enviado correctamente.")).toBeVisible();
  });

  // TF-134
  test("siguiente pide la segunda página de pases", async ({ page, back }) => {
    back.simularDesde(RUTA, [LISTA, "filters__pases"], {
      [LISTA]: (data: any) => {
        data.total_records = 30;
        data.total_pages = 2;
      },
    });
    await abrir(page, RUTA);

    await page.getByRole("button", { name: "Siguiente" }).click();

    const lista = "pase_de_acceso.py:get_my_pases";
    await expect.poll(() => back.llamadas(lista).at(-1)?.skip, { timeout: 15_000 }).toBeGreaterThan(0);
    const { skip, limit } = back.llamadas(lista).at(-1);
    expect(skip).toBe(limit);
  });

  // TF-135
  test("activos pide solo los pases activos", async ({ page, back }) => {
    back.simularDesde(RUTA, [LISTA, "filters__pases"]);
    await abrir(page, `${RUTA}?status=activos`);

    const lista = "pase_de_acceso.py:get_my_pases";
    await expect.poll(() => back.llamadas(lista).length, { timeout: 30_000 }).toBeGreaterThan(0);
    expect(back.llamadas(lista).at(-1).tab_status).toBe("activos");
  });

  // TF-211
  test("con un pase cancelado Enviar SMS no manda nada", { tag: "@bug-1680" }, async ({ page, back }) => {
    back.simular(ENVIAR, OK);
    await verPase(page, back, (pase) => {
      pase.estatus = "cancelado";
      pase.status_pase = "cancelado";
    });

    // El pase guardado ya trae teléfono: Enviar SMS manda directo, sin pedirlo.
    await page.getByRole("button", { name: "Enviar SMS" }).click();

    // Hoy manda envio:[""] igual que Enviar Correo y el back reactiva el pase.
    await page.waitForTimeout(2_000);
    expect(back.llamadas(ENVIAR)).toEqual([]);
  });

  // TF-257
  test("activos, por autorizar, en proceso y todos piden los pases con su estatus", async ({ page, back }) => {
    test.setTimeout(150_000);
    const MIS_PASES = "pase_de_acceso.py:get_my_pases";
    back.simularDesde(RUTA, [LISTA, "filters__pases"]);
    const pidio = (estatus: string) => back.llamadas(MIS_PASES).some((b) => b.tab_status === estatus);

    for (const estatus of ["activos", "por_autorizar", "en_proceso"]) {
      await abrir(page, `pases?status=${estatus}`);
      await expect.poll(() => pidio(estatus), { timeout: 45_000 }).toBe(true);
    }
    const antes = back.llamadas(MIS_PASES).length;
    await abrir(page, "pases");
    await expect.poll(() => back.llamadas(MIS_PASES).length, { timeout: 45_000 }).toBeGreaterThan(antes);
    expect(back.llamadas(MIS_PASES).at(-1).tab_status).toBe("");
  });

  // TF-258
  test("descargar pase como pdf pide el pdf del pase y lo descarga", async ({ page, back }) => {
    const PDF = "https://f001.backblazeb2.com/file/qa/pase-entrada-qa.pdf";
    back.simular("pase_de_acceso_use_api.py:get_pdf", { success: true, response: { data: { status_code: 200, data: { download_url: PDF } } } });
    await page.route(PDF, (route) =>
      route.fulfill({ contentType: "application/pdf", headers: { "Access-Control-Allow-Origin": "*" }, body: "%PDF-1.4 QA" }),
    );
    await verPase(page, back);

    const descarga = page.waitForEvent("download");
    await page.getByRole("button", { name: "Descargar Pase" }).click();
    await page.getByText("Descargar como PDF").click();

    await expect.poll(() => back.llamadas("pase_de_acceso_use_api.py:get_pdf").length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas("pase_de_acceso_use_api.py:get_pdf")[0]).toMatchObject({ qr_code: ID });
    await descarga;
    await expect(page.getByText("¡PDF descargado correctamente!")).toBeVisible({ timeout: 10_000 });
  });

  // TF-259
  test("agregar correo guarda el correo del pase", async ({ page, back }) => {
    back.simular(ACTUALIZAR, OK);
    await verPase(page, back, (pase) => (pase.email = ""));
    // Sin correo, Enviar Correo abre "Agregar Correo" en vez de enviar.
    await page.getByRole("button", { name: "Enviar Correo" }).click();
    const modal = page.getByRole("dialog", { name: "Agregar Correo" });
    await modal.getByPlaceholder("Correo").fill("visitante@qa.test");
    await modal.getByRole("button", { name: "Actualizar" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(ACTUALIZAR);
    expect(body.folio).toBe(ID);
    expect(body.access_pass).toEqual({ email_pase: "visitante@qa.test" });
  });

  // TF-380
  test("elegir Visitante en el buscador filtra los pases por el nombre", async ({ page, back }) => {
    back.simular("pase_de_acceso.py:get_search_fields", CAMPOS_BUSCADOR);
    await abrirPases(page, back);
    await page.getByPlaceholder("Buscar por visitante, empresa, folio...").fill("Visitante");
    await sugerencia(page, /^Buscar Visitante en\s*Visitante$/).click({ timeout: 10_000 });

    await expect
      .poll(() => back.llamadas(MIS_PASES).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "nombre", values: ["Visitante"], exact: false });
  });

  // TF-381
  test("el filtro Estatus Cancelado del panel pide solo los pases cancelados", async ({ page, back }) => {
    await abrirPases(page, back);
    // En la vista de tabla el panel es un cajón lateral.
    await page.locator("div.fixed > button:has(svg.lucide-sliders-horizontal)").click();
    await page.locator("aside.translate-x-0").getByRole("button", { name: "Cancelado", exact: true }).click();

    await expect
      .poll(() => back.llamadas(MIS_PASES).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "status", values: ["cancelado"], exact: true });
  });

  // TF-382
  test("copiar link copia el link del pase", async ({ page, back, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await verPase(page, back);

    await page.getByRole("button", { name: "Copiar link" }).click();

    await expect(page.getByText("Link copiado al portapapeles")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "https://app.clave10.com/dashboard/pase-update?id=0000000000000000000000a1&user=1&docs=",
    );
  });

  // TF-383
  test("descargar pase como imagen pide la imagen del pase y la descarga", async ({ page, back }) => {
    const PNG = "https://f001.backblazeb2.com/file/qa/pase-entrada-qa.png";
    back.simular("pase_de_acceso_use_api.py:get_pass_img", { success: true, response: { data: PNG } });
    await page.route(PNG, (route) =>
      route.fulfill({ contentType: "image/png", headers: { "Access-Control-Allow-Origin": "*" }, body: "PNG QA" }),
    );
    // Sin imagen guardada (pdf_to_img vacío): la pide al back.
    await verPase(page, back);

    const descarga = page.waitForEvent("download");
    await page.getByRole("button", { name: "Descargar Pase" }).click();
    await page.getByText("Descargar como imagen").click();

    await expect.poll(() => back.llamadas("pase_de_acceso_use_api.py:get_pass_img").length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas("pase_de_acceso_use_api.py:get_pass_img")[0]).toMatchObject({ qr_code: ID });
    expect((await descarga).suggestedFilename()).toBe("pase.png");
  });
});
