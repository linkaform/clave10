import { API_BASE_URL } from "@/config/api";

// Espera antes de cada reintento (datos móviles, cortes cortos del servidor).
const ESPERAS_REINTENTO_MS = [1000, 3000];

// Solo se reintenta cuando fetch lanza (el navegador dice "Failed to fetch"):
// no hubo respuesta o no se pudo leer (el 503 del gateway llega sin CORS). Un
// error que sí contesta el servidor no se reintenta.
const enviarConReintentos = async (formData: FormData) => {
    for (let intento = 0; ; intento++) {
        try {
            return await fetch(`${API_BASE_URL}/clave10/cloud_upload/`, {
                method: "POST",
                body: formData,
            });
        } catch (error) {
            console.error("Error de red al subir el archivo:", error);
            if (intento >= ESPERAS_REINTENTO_MS.length) {
                throw new Error("No se pudo subir el archivo. Espera unos minutos e inténtalo de nuevo. Si sigue igual, revisa tu conexión a internet.");
            }
            await new Promise((resolve) => setTimeout(resolve, ESPERAS_REINTENTO_MS[intento]));
        }
    }
};

export const uploadImage = async (img: File|null) => {
    const formData = new FormData();

        formData.append('File',img? img:"");
        formData.append('field_id', '660459dde2b2d414bce9cf8f');
        formData.append('is_image', "");
        formData.append('form_id', "116852");
        const response = await enviarConReintentos(formData);
      
        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.file) throw new Error("Hubo un error al subir el archivo.");
        return data;
  };
