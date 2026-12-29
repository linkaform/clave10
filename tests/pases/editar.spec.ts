import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * pases · editar: lo que manda "Editar pase de entrada" (lápiz de la lista) al
 * guardar. La lista sale de las respuestas guardadas de tests/pases (pase
 * PASE-QA-1, activo, en Planta QA), la ubicación y su configuración de las de
 * tests/pase-entrada, y el guardado (update_full_pass) se simula.
 */
const LISTA = "pase_de_acceso__get_my_pases";
const GUARDAR = "pase_de_acceso.py:update_full_pass";
const ID = "0000000000000000000000a1";
const OK = { success: true, response: { data: { status_code: 200, msg: "OK" } } };

/** Abre la edición del pase; `cambios` modifica el pase guardado antes de responder. */
async function editarPase(page: Page, back: Back, cambios?: (pase: any) => void) {
  back.simularDesde("pases", [LISTA, "filters__pases"], cambios ? { [LISTA]: (data) => cambios(data.records[0]) } : {});
  // Config que solo pide correo: el teléfono no es obligatorio.
  back.simularDesde(
    "pase-entrada",
    ["pase_de_acceso__catalogos_pase_location", "pase_de_acceso_use_api__get_config_modulo_seguridad"],
    { pase_de_acceso_use_api__get_config_modulo_seguridad: (data) => (data.requerimientos = ["correo"]) },
  );
  back.simular("pase_de_acceso.py:catalogos_pase_area", {
    success: true,
    response: { data: { areas_by_location: ["Recepción QA"] } },
  });
  await abrir(page, "pases");
  const fila = page.getByRole("row").filter({ hasText: "Visitante QA Pase" });
  await expect(fila).toBeVisible({ timeout: 45_000 });
  await fila.getByTitle("Editar Pase").click();
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toBeVisible();
}

/** Pase de rango de fechas a futuro (los días y el límite solo se editan con rango). */
const conRango = (pase: any) =>
  Object.assign(pase, {
    tipo_fechas_pase: "rango_de_fechas",
    fecha_desde_visita: "2027-01-05 00:00:00",
    fecha_desde_hasta: "2027-01-31 23:59:00",
  });

/** Guardar cambios → Editar pase, y regresa el body de update_full_pass. */
async function guardar(page: Page, back: Back) {
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await page.getByRole("button", { name: "Editar pase", exact: true }).click();
  await expect.poll(() => back.llamadas(GUARDAR).length, { timeout: 10_000 }).toBe(1);
  return back.llamadas(GUARDAR)[0];
}

test.describe("pases · editar", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-040
  test("editar un pase sin teléfono no le guarda la lada sola", { tag: "@bug-1693" }, async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await editarPase(page, back, (pase) => (pase.telefono = ""));

    const body = await guardar(page, back);
    // Hoy manda "+52": después Enviar SMS ya no pide el teléfono.
    expect(body.access_pass.telefono_pase).toBe("");
  });

  // TF-041
  test("agregar un área manda solo el nombre del área", { tag: "@bug-1694" }, async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await editarPase(page, back);

    await page.getByRole("button", { name: "Áreas de acceso" }).click();
    await page.getByRole("combobox").filter({ hasText: "Selecciona una área" }).click();
    await page.getByRole("option", { name: /^Recepción QA/ }).click();
    await page.getByRole("button", { name: "Agregar Área" }).click();

    const body = await guardar(page, back);
    // Hoy manda "Recepción QA — Planta QA", que no existe en el catálogo de áreas.
    expect(body.access_pass.grupo_areas_acceso.map((a: any) => a.nombre_area)).toEqual(["Recepción QA"]);
  });

  // TF-042
  test("guardar sin cambios manda el pase completo", async ({ page, back }) => {
    const foto = [{ file_name: "auto-qa.jpg", file_url: "https://ejemplo.com/auto-qa.jpg" }];
    back.simular(GUARDAR, OK);
    await editarPase(page, back, (pase) => {
      pase.grupo_vehiculos = [
        { tipo: "Automóvil", marca: "Nissan", modelo: "Versa", placas: "QA-123", color: "Blanco", estado: "Nuevo León", foto_vehiculo: foto },
      ];
    });

    const body = await guardar(page, back);
    expect(body.folio).toBe("PASE-QA-1");
    expect(body.qr_code).toBe(ID);
    expect(body.access_pass).toMatchObject({
      nombre_pase: "Visitante QA Pase",
      email_pase: "visitante.qa@ejemplo.com",
      empresa_pase: "Empresa QA",
      ubicacion: ["Planta QA"],
      visita_a: ["Usuario QA"],
      link: { qr_code: ID },
    });
    // El front manda la foto del vehículo; conservarla le toca al back.
    expect(body.access_pass.grupo_vehiculos[0]).toMatchObject({ placas: "QA-123", foto_vehiculo: foto });
  });
  // TF-175
  test("si el back rechaza la edición del pase muestra su mensaje", { tag: "@bug-1791" }, async ({ page, back }) => {
    const motivo = "No se pudo actualizar el pase QA.";
    await editarPase(page, back);
    // Así contesta el runner cuando update_full_pass lanza LKFException.
    await page.route("**/scripts/run/", async (route) => {
      if (route.request().postDataJSON()?.option !== "update_full_pass") return route.fallback();
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { msg: [motivo] } } }),
      });
    });

    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await page.getByRole("button", { name: "Editar pase", exact: true }).click();

    // Hoy el aviso dice "Cannot read properties of undefined (reading 'status_code')".
    await expect(page.getByText(motivo)).toBeVisible({ timeout: 10_000 });
  });

  // TF-384
  test("corregir motivo, nombre y empresa manda los datos nuevos", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await editarPase(page, back);
    // Motivo no tiene placeholder: el campo que sigue a su etiqueta.
    await page.getByText("Motivo de visita", { exact: true }).locator("xpath=following::input[1]").fill("Auditoría QA");
    await page.getByPlaceholder("Nombre Completo", { exact: true }).fill("Visitante QA Corregido");
    await page.getByPlaceholder("Empresa", { exact: true }).fill("Empresa QA Nueva");

    const body = await guardar(page, back);
    expect(body.access_pass).toMatchObject({
      tema_cita: "Auditoría QA",
      nombre_pase: "Visitante QA Corregido",
      empresa_pase: "Empresa QA Nueva",
    });
  });

  // TF-390
  test("limitar días en la edición manda solo los días elegidos", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await editarPase(page, back, conRango);
    await page.getByRole("button", { name: "Limitar días", exact: true }).click();
    await page.getByRole("button", { name: "Martes", exact: true }).click();

    const body = await guardar(page, back);
    expect(body.access_pass.config_dia_de_acceso).toBe("limitar_días_de_acceso");
    expect(body.access_pass.config_dias_acceso).toEqual(["martes"]);
  });

  // TF-391
  test("volver a Cualquier día en la edición quita los días que tenía", { tag: "@bug-1929" }, async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await editarPase(page, back, (pase) => {
      conRango(pase);
      Object.assign(pase, { config_dia_de_acceso: "limitar_días_de_acceso", limitado_a_dias: ["lunes", "miércoles"] });
    });
    await page.getByRole("button", { name: "Cualquier día", exact: true }).click();

    const body = await guardar(page, back);
    expect(body.access_pass.config_dia_de_acceso).toBe("cualquier_día");
    // Hoy los días anteriores se siguen mandando.
    expect(body.access_pass.config_dias_acceso).toEqual([]);
  });

  // TF-392
  test("cambiar el número máximo de accesos en la edición lo manda", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await editarPase(page, back, conRango);
    // Con un límite guardado, abre en "Limitar accesos".
    await page.getByText("Número máximo de accesos", { exact: true }).locator("xpath=following::input[1]").fill("4");

    const body = await guardar(page, back);
    expect(body.access_pass.config_limitar_acceso).toBe(4);
  });

  // TF-393
  test("encender Todas las áreas en la edición manda todas las áreas de la ubicación", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await editarPase(page, back);
    const todas = page.getByText("Todas las áreas:", { exact: true }).locator("xpath=following::button[@role='switch'][1]");
    // El pase guardado no tiene "Todas las áreas".
    await expect(todas).not.toBeChecked();
    await todas.click();

    const body = await guardar(page, back);
    // Recepción QA es el área de Planta QA en catalogos_pase_area.
    expect(body.access_pass.grupo_areas_acceso).toContainEqual({ nombre_area: "Recepción QA", commentario_area: "" });
  });

  // TF-394
  test("encender Vehículo en la edición manda el pase con acceso con vehículo", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    // El pase guardado no permite vehículo (habilitar_vehiculo "no").
    await editarPase(page, back);
    const vehiculo = page.getByText("Permitir acceso con vehículo", { exact: true }).locator("xpath=following::button[@role='switch'][1]");
    await expect(vehiculo).not.toBeChecked();
    await vehiculo.click();

    const body = await guardar(page, back);
    expect(body.access_pass.habilitar_vehiculo).toBe("sí");
  });

  // TF-527
  test("mover la visita de un pase de un solo día a otro día recalcula su vigencia", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    // Visita el 5 de enero a las 09:00 con vigencia hasta las 09:15.
    await editarPase(page, back, (pase) =>
      Object.assign(pase, {
        tipo_fechas_pase: "fecha_fija",
        fecha_desde_visita: "2027-01-05 09:00:00",
        fecha_desde_hasta: "2027-01-05 09:15:00",
      }),
    );

    // Al cerrar el selector se queda el día elegido con la misma hora.
    await page.getByRole("button", { name: /05 \/ 01 \/ 2027/ }).click();
    // El calendario abre en el mes de hoy, no en el de la fecha guardada: se avanza a enero de 2027.
    const enero = page.getByRole("grid", { name: "enero 2027" });
    await expect(async () => {
      if (!(await enero.isVisible())) await page.getByRole("button", { name: "Go to next month" }).click();
      await expect(enero).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 15_000 });
    await enero.getByRole("gridcell", { name: "6", exact: true }).click();
    await page.keyboard.press("Escape");

    const body = await guardar(page, back);
    expect(body.access_pass.fecha_desde_visita).toBe("2027-01-06 09:00:00");
    // La vigencia se recalcula desde la nueva visita (hora + tolerancia de la ubicación), ya no es la del día 5.
    expect(body.access_pass.fecha_desde_hasta).toMatch(/^2027-01-06 09:/);
    expect(body.access_pass.fecha_desde_hasta >= body.access_pass.fecha_desde_visita).toBe(true);
  });

  // TF-528
  test("acortar el rango de un pase manda el nuevo último día hasta las 23:59", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    // Rango del 5 al 31 de enero de 2027.
    await editarPase(page, back, conRango);

    // Sin hora: elegir el día cierra el selector.
    await page.getByRole("button", { name: /31 \/ 01 \/ 2027/ }).click();
    // El calendario abre en el mes de hoy, no en el de la fecha guardada: se avanza a enero de 2027.
    const enero = page.getByRole("grid", { name: "enero 2027" });
    await expect(async () => {
      if (!(await enero.isVisible())) await page.getByRole("button", { name: "Go to next month" }).click();
      await expect(enero).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 15_000 });
    await enero.getByRole("gridcell", { name: "20", exact: true }).click();

    const body = await guardar(page, back);
    expect(body.access_pass.tipo_visita_pase).toBe("rango_de_fechas");
    expect(body.access_pass.fecha_desde_hasta).toBe("2027-01-20 23:59:59");
  });

  // TF-463
  test("editar un pase de un solo día sin mover la visita conserva su vigencia", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    // Visita a las 09:00 con 15 min de tolerancia: vence 09:15.
    await editarPase(page, back, (pase) =>
      Object.assign(pase, {
        tipo_fechas_pase: "fecha_fija",
        fecha_desde_visita: "2027-01-05 09:00:00",
        fecha_desde_hasta: "2027-01-05 09:15:00",
      }),
    );
    await page.getByPlaceholder("Empresa", { exact: true }).fill("Empresa QA Editada");

    const body = await guardar(page, back);
    expect(body.access_pass.tipo_visita_pase).toBe("fecha_fija");
    // Editar otro dato no debe alargar el pase hasta las 23:59.
    expect(body.access_pass.fecha_desde_hasta).toBe("2027-01-05 09:15:00");
  });

  // TF-464
  test("cambiar los comentarios en la edición manda la descripción nueva", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await editarPase(page, back);
    await page.getByPlaceholder("Escribe un comentario").fill("Llega con dos acompañantes QA");

    const body = await guardar(page, back);
    expect(body.access_pass.descripcion).toBe("Llega con dos acompañantes QA");
  });

  // TF-465
  test("agregar una instrucción en la edición la manda con las del pase", async ({ page, back }) => {
    back.simular(GUARDAR, OK);
    await editarPase(page, back, (pase) => {
      pase.comentarios = [{ tipo_comentario: "pase", comentario_pase: "Traer identificación QA" }];
    });
    await page.getByPlaceholder("Comentario", { exact: true }).fill("Usar casco en planta QA");
    await page.getByRole("button", { name: "Agregar Comentario" }).click();

    const body = await guardar(page, back);
    expect(body.access_pass.grupo_instrucciones_pase).toEqual([
      { tipo_comentario: "pase", comentario_pase: "Traer identificación QA" },
      { tipo_comentario: "pase", comentario_pase: "Usar casco en planta QA" },
    ]);
  });
});
