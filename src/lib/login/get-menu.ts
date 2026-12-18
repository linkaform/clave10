import { API_ENDPOINTS } from "@/config/api";
import { authHeaders } from "./get-valid-token";

  export const getMenu = async () => {
    const payload = {
      option: "get_user_menu",
      script_name: "script_turnos.py",
    };
    // authHeaders omite Authorization si no hay token; antes mandaba
    // "Bearer null" y el script tronaba con "Not enough segments".
    const response = await fetch(API_ENDPOINTS.runScript, {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify(payload),
    });
  
    const data = await response.json();
    return data;
  };
  