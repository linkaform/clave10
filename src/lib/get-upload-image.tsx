import { API_BASE_URL } from "@/config/api";

export const uploadImage = async (img: File|null) => {
    const formData = new FormData();

        formData.append('File',img? img:"");
        formData.append('field_id', '660459dde2b2d414bce9cf8f');
        formData.append('is_image', "");
        formData.append('form_id', "116852");
        const response = await fetch(`${API_BASE_URL}/clave10/cloud_upload/`, {
            method: "POST",
            body:formData,
        });
      
        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.file) throw new Error("Hubo un error al subir el archivo.");
        return data;
  };
