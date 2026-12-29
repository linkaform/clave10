import { test, expect, abrir } from "../support/fixtures";

/**
 * turnos · foto de inicio: la foto de Iniciar Turno solo se toma con la webcam,
 * así que este archivo lanza Chromium con una cámara falsa. El turno sale de
 * las respuestas guardadas de tests/turnos (caseta "Caseta QA" de "Planta QA")
 * y la subida a cloud_upload se intercepta.
 */
test.use({
  permissions: ["camera"],
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] },
});

const CASETA = "Caseta QA";
const UBICACION = "Planta QA";

test.describe("turnos · foto de inicio", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-216
  test("si falla la subida de la foto de inicio de turno avisa el error", { tag: "@bug-1661" }, async ({ page, back }) => {
    await page.route("**/cloud_upload/**", (route) =>
      route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "No se pudo guardar el archivo." }) }),
    );
    back.simularDesde("turnos", ["script_turnos__load_shift", "script_turnos__guardias_de_apoyo", "pase_de_acceso__catalogos_pase_location"]);
    await page.addInitScript(
      ({ area, location }) => {
        localStorage.setItem("booth-storage", JSON.stringify({ state: { area, location, extra_locations: [] }, version: 0 }));
        localStorage.setItem("selected-locations-storage", JSON.stringify({ state: { selectedLocations: [location] }, version: 0 }));
      },
      { area: CASETA, location: UBICACION },
    );
    await abrir(page, "turnos");

    await page.getByRole("button", { name: "Iniciar Turno" }).click({ timeout: 45_000 });
    const foto = page.getByRole("dialog", { name: "Tomar Fotografía" });
    await foto.getByRole("combobox").fill("Guardia");
    await page.keyboard.press("Enter");
    const subida = page.waitForResponse("**/cloud_upload/**");
    await foto.getByRole("button", { name: "Tomar fotografía" }).click({ timeout: 20_000 });
    await subida;

    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Antes useUploadImage no revisaba la respuesta y decía "Archivo cargado con éxito". Corregido en deb14ae4.
    expect(await page.getByText("Archivo cargado con éxito").count()).toBe(0);
  });
});
