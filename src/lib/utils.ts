import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  Equipo_bitacora,
  Vehiculo_bitacora,
} from "@/components/table/bitacoras/bitacoras-columns";
import { Equipo, Vehiculo } from "./update-pass";
import { toast } from "sonner";
import catalogo from "../app/catalogo.json";
import Swal from "sweetalert2";
import { Row } from "@tanstack/react-table";

export type ViewMode = "table" | "photos" | "list";

export const normalizeText = (text: any) =>
  String(text ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/_/g, " ").replace(/\s+/g, " ").trim();

/**
 * La `ubicacion` de un grupo de requisitos llega como lista de nombres (un
 * requisito puede aplicar a varias ubicaciones, o a ninguna). Las sesiones con
 * el menú viejo en localStorage todavía la traen como string o como `[]`,
 * porque el store se persiste con `staleTime: Infinity`. Normaliza cualquiera
 * de esas formas a una lista en minúsculas para comparar sin reventar con
 * `.toLowerCase`.
 */
  export const ubicacionesDeRequisito = (ubicacion: unknown): string[] =>
  (Array.isArray(ubicacion) ? ubicacion : [ubicacion])
    .flat(Infinity)
    .filter((u): u is string => typeof u === "string" && u.trim() !== "")
    .map((u) => u.trim().toLowerCase());

  /** True si el grupo de requisitos aplica a la ubicación dada. */
  export const requisitoAplicaA = (ubicacion: unknown, nombre?: unknown): boolean => {
    const target = String(nombre ?? "").trim().toLowerCase();
    if (!target) return false;
    return ubicacionesDeRequisito(ubicacion).includes(target);
  };
// Comparador de texto seguro para columnas ordenables: nunca truena sin
// importar el tipo de dato (undefined, arreglos, objetos), porque todo se
// normaliza a string antes de comparar. \u00dasalo solo en columnas de texto \u2014
// las columnas de foto/arreglos de varios registros deben llevar
// enableSorting: false en vez de este comparador.
export const safeTextSortingFn = <T,>(rowA: Row<T>, rowB: Row<T>, columnId: string) =>
  normalizeText(rowA.getValue(columnId)).localeCompare(normalizeText(rowB.getValue(columnId)));

export const isExcluded = (
  key: string,
  excludes?: { pases?: string[] },
): boolean =>
  !(Array.isArray(excludes?.pases) && excludes!.pases.includes(key));

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function capitalizeFirstLetter(text: string): string {
  if (!text) return "";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function capitalizeOnlyFirstLetter(text: string | null | undefined) {
  if (!text) return "";
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
}

export const formatFecha = (fecha: string | undefined) => {
  if (!fecha) return "";
  return fecha.replace("T", " ");
};

export function catalogoColores() {
  return [
    "Amarillo",
    "Azul",
    "Beige",
    "Blanco",
    "Cafe",
    "Crema",
    "Dorado",
    "Gris",
    "Morado",
    "Naranja",
    "Negro",
    "Plateado",
    "Rojo",
    "Rosa",
    "Verde",
    "Violeta",
    "Otro",
  ];
}

export function catalogoTipoEquipos() {
  return ["Herramienta", "Computo", "Tablet", "Otra"];
}

export function base64ToFile(image: string, name: string) {
  const byteString = atob(image.split(",")[1]);
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (let i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i);
  }

  const buffer = new Blob([ab], {
    type: "image/jpeg",
  });

  const file = new File([buffer], `${name}.jpg`, {
    type: "image/jpeg",
  });

  return file;
}

export function fileToBase64(file: File): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      resolve(reader.result as string);
    };

    reader.onerror = (error) => {
      reject(error);
    };

    reader.readAsDataURL(file);
  });
}

export function quitarAcentosYMinusculasYEspacios(
  str: string | null | undefined,
) {
  if (!str) return "";
  const noAcentos = str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const lower = noAcentos.toLowerCase();
  const sinEspacios = lower.replace(/\s+/g, "_");
  return sinEspacios;
}

export function reemplazarGuionMinuscula(str: string | null | undefined) {
  if (!str) return "";
  return str.replace(/_/g, " ").toLowerCase();
}

// Zona horaria del usuario en Linkaform (se guarda al iniciar sesión). Las horas de
// los pases se guardan como texto sin zona y el backend las interpreta en esta zona,
// así que el "ahora" de los formularios debe salir de aquí y no del reloj del equipo.
export const getUserTimezone = (): string => {
  const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (typeof window === "undefined") return deviceTz;
  const tz = localStorage.getItem("userTimezone_soter");
  if (!tz) return deviceTz;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return tz;
  } catch {
    return deviceTz;
  }
};

// Fecha/hora actual en la zona del usuario, como Date cuyos campos locales
// (getHours, getDate...) son la hora de pared de esa zona. Sirve para
// formatDateToString y para los pickers, que trabajan con campos locales.
export const nowInUserTz = (): Date => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: getUserTimezone(),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return new Date(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
};

// Fecha de hoy ("YYYY-MM-DD") en la zona del usuario.
export const todayInUserTz = (): string => formatDateToString(nowInUserTz()).split(" ")[0];

export const formatDateToString = (date: Date): string => {
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const day = date.getDate().toString().padStart(2, "0");
  const hours = date.getHours().toString().padStart(2, "0");
  const minutes = date.getMinutes().toString().padStart(2, "0");
  const seconds = date.getSeconds().toString().padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
};

export function capitalizeOnlyFirstLetterDelete_(
  text: string | null | undefined,
) {
  if (!text) return "";
  const textWithSpaces = text.replace(/_/g, " ");
  if (textWithSpaces.length === 0) return "";
  return (
    textWithSpaces.charAt(0).toUpperCase() +
    textWithSpaces.slice(1).toLowerCase()
  );
}

export function replaceNullsInArrayDynamic(arr: any[]): any[] {
  return arr.map((obj) => {
    const newObj: any = {};
    for (const key in obj) {
      if (obj[key] === null) {
        newObj[key] = "";
      } else {
        newObj[key] = obj[key];
      }
    }
    return newObj;
  });
}

export function formatVehiculosToSimpleForm(arr: any[]) {
  return arr.map((item) => ({
    tipo_vehiculo: item.tipo_vehiculo || item.tipo || "",
    marca_vehiculo: item.marca_vehiculo || item.marca || "",
    modelo_vehiculo: item.modelo_vehiculo || item.modelo || "",
    nombre_estado: item.nombre_estado || item.estado || "",
    placas_vehiculo: item.placas_vehiculo || item.placas || "",
    color_vehiculo: item.color_vehiculo || item.color || "",
  }));
}

export function formatVehiculos(arr: any[]): Vehiculo[] {
  return arr.map((item) => ({
    tipo: item.tipo_vehiculo || item.tipo || "",
    marca: item.marca_vehiculo || item.marca || "",
    modelo: item.modelo_vehiculo || item.modelo || "",
    estado: item.nombre_estado || item.estado || "",
    placas: item.placas_vehiculo || item.placas || "",
    color: item.color_vehiculo || item.color || "",
  }));
}

export function formatEquipos(arr: Equipo_bitacora[]): Equipo[] {
  return arr.map((item) => ({
    color: item.color_articulo,
    serie: item.numero_serie,
    modelo: item.modelo_articulo,
    marca: item.marca_articulo,
    tipo: item.tipo_equipo,
    nombre: item.nombre_articulo,
  }));
}

export function formatVehiculosToBitacora(
  arr: Vehiculo[],
): Vehiculo_bitacora[] {
  return arr.map((item) => ({
    tipo: item.tipo ?? "",
    marca_vehiculo: item.marca ?? "",
    modelo_vehiculo: item.modelo ?? "",
    nombre_estado: item.estado ?? "",
    placas: item.placas ?? "",
    color: item.color ?? "",
  }));
}

export function formatEquiposToBitacora(arr: Equipo[]): Equipo_bitacora[] {
  return arr.map((item) => ({
    color_articulo: item.color ?? "",
    numero_serie: item.serie ?? "",
    modelo_articulo: item.modelo ?? "",
    marca_articulo: item.marca ?? "",
    tipo_equipo: item.tipo ?? "",
    nombre_articulo: item.nombre ?? "",
  }));
}

export function errorMsj(data: any, title = "Error", type = "warning") {
    // Si data trae directamente un string de error o mensaje
    if (typeof data === "string") {
      return { title, text: data, type };
    }

    // Si data trae directamente la propiedad 'msg' sin anidación
    if (data?.msg && typeof data.msg === "string") {
      return { title, text: data.msg, type };
    }

    // Si data trae directamente la propiedad 'error' como string sin anidación
    if (data?.error && typeof data.error === "string") {
      return { title, text: data.error, type };
    }

    // Si no tiene response, no podemos seguir
    // El runner regresa { response: '', error: { exception } } cuando el script falla.
    if (!data?.response && !data?.error?.exception) {
      return { title, text: "Error desconocido", type };
    }
    
  if (Array.isArray(data?.response?.data?.json?.msg)) {
    return {
      title: title,
      text:
        data?.response?.data?.json?.label +
        " " +
        data.response.data.json.msg.join(", "),
      type,
    };
  }
  if (data.hasOwnProperty("error")) {
    let res = undefined;
    const error = data.error;

    if (error.hasOwnProperty("exception")) {
      const ex = error.exception;

      return {
        title: ex.title || title,
        text: normalizeMsg(ex.msg),
        type: ex.type || type,
        icon: ex.icon || undefined,
      };
    }

    if (error.hasOwnProperty("msg")) {
      if (typeof error.msg === "string") {
        res = { title: title, text: error.msg, type };
      } else {
        res = {
          title: error.msg.title,
          text: error.msg.msg,
          type: error.msg.type,
        };
      }
    } else {
      res = { title: title, text: error, type: type };
    }
    return res;
  }
  if (data.hasOwnProperty("json")) {
    const errores = [];
    if (
      data.json.hasOwnProperty("error") &&
      typeof data.json.error === "string"
    ) {
      errores.push(data.json.error);
    } else {
      for (const err in data.json) {
        console.log("Que pasa", data.json[err], err);
        if (data.json[err].hasOwnProperty("label")) {
          errores.push(
            data.json[err].label + ": " + data.json[err].msg[0] + " ",
          );
        } else {
          const subData = data.json[err];
          if (typeof subData === "object" && subData !== null) {
            for (const subKey in subData) {
              const subItem = subData[subKey];
              if (
                subItem &&
                subItem.hasOwnProperty("label") &&
                subItem.hasOwnProperty("msg")
              ) {
                errores.push(subItem.label + ": " + subItem.msg + " ");
              }
            }
          }
        }
      }
    }
    return { title: title, text: errores.join(", "), type };
  }
  // Los endpoints de Sanic envuelven la respuesta en {data: ...}, así que el
  // status_code de post_forms_answers llega en response.data, no en response.
  const statusCode = data.response?.status_code ?? data.response?.data?.status_code;
 if (
    data?.response?.data?.hasOwnProperty("json") &&
    statusCode !== 202 &&
    statusCode !== 201
  ) {
    const dataInner = data.response.data;
    // Error general de LinkaForm ({code, success:false, error: "..."}, ej. 440
    // "No tienes sesión activa"): no trae errores por campo.
    if (typeof dataInner.json?.error === "string") {
      return { title, text: dataInner.json.error, type };
    }
    const errores = [];
    for (const err in dataInner.json) {
      if (dataInner.json[err].hasOwnProperty("label")) {
        errores.push(
          dataInner.json[err].label + ": " + dataInner.json[err].msg[0] + " ",
        );
      } else {
        const subData = dataInner.json[err];
        if (typeof subData === "object" && subData !== null) {
          for (const subKey in subData) {
            if (subKey !== "group") {
              const subItem = subData[subKey];
              for (const subSubKey in subItem) {
                if (
                  typeof subItem[subSubKey] === "object" &&
                  subItem[subSubKey] !== null
                ) {
                  const subSubItem = subItem[subSubKey];
                  if (
                    subSubItem.hasOwnProperty("label") &&
                    subSubItem.hasOwnProperty("msg")
                  ) {
                    errores.push(
                      subSubItem.label + ": " + subSubItem.msg[0] + " ",
                    );
                  }
                }
              }
            }
          }
        }
      }
    }
    return { title: title, text: errores.join(", "), type };
  }
  if (typeof data === "string") {
    return { title: title, text: data, type: type };
  }
  return undefined;
}

function normalizeMsg(msg: any): string {
  if (!msg) return "";

  if (typeof msg === "string") return msg;

  if (Array.isArray(msg)) {
    return msg
      .map((item) => {
        if (typeof item === "string") return item;
        if (typeof item === "object" && item !== null) {
          return item.error || item.msg || JSON.stringify(item);
        }
        return String(item);
      })
      .join(", ");
  }

  if (typeof msg === "object") {
    return msg.error || msg.msg || JSON.stringify(msg);
  }

  return String(msg);
}

export const catalogoFechas = () => {
  return [
    { label: "Todos", key: "all_records" },
    { label: "Hoy", key: "today" },
    { label: "Ayer", key: "yesterday" },
    { label: "Esta semana", key: "this_week" },
    { label: "Semana pasada", key: "last_week" },
    { label: "Últimos 15 días", key: "last_fifteen_days" },
    { label: "Este mes", key: "this_month" },
    { label: "Mes pasado", key: "last_month" },
    { label: "Este año", key: "this_year" },
    // {label:"Últimos 30 días", key:""},
    { label: "Personalizado", key: "range" },
  ];
};

export function obtenerFechas(rango: string) {
  const hoy = new Date();

  switch (rango) {
    case "Hoy":
      return [hoy, hoy];

    case "Ayer":
      const ayer = new Date(hoy);
      ayer.setDate(hoy.getDate() - 1);
      return [ayer, ayer];

    case "Esta semana":
      const inicioSemana = new Date(hoy);
      inicioSemana.setDate(hoy.getDate() - hoy.getDay()); // Lunes de esta semana
      const finSemana = new Date(inicioSemana);
      finSemana.setDate(inicioSemana.getDate() + 6); // Domingo de esta semana
      return [inicioSemana, finSemana];

    case "Semana pasada":
      const inicioSemanaPasada = new Date(hoy);
      inicioSemanaPasada.setDate(hoy.getDate() - hoy.getDay() - 7); // Lunes de la semana pasada
      const finSemanaPasada = new Date(inicioSemanaPasada);
      finSemanaPasada.setDate(inicioSemanaPasada.getDate() + 6); // Domingo de la semana pasada
      return [inicioSemanaPasada, finSemanaPasada];

    case "Este mes":
      const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1); // Primer día del mes
      const finMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0); // Último día del mes
      return [inicioMes, finMes];

    case "Mes pasado":
      const inicioMesPasado = new Date(
        hoy.getFullYear(),
        hoy.getMonth() - 1,
        1,
      ); // Primer día del mes pasado
      const finMesPasado = new Date(hoy.getFullYear(), hoy.getMonth(), 0); // Último día del mes pasado
      return [inicioMesPasado, finMesPasado];

    case "Últimos 7 días":
      const hace7Dias = new Date(hoy);
      hace7Dias.setDate(hoy.getDate() - 7);
      return [hace7Dias, hoy];

    case "Últimos 30 días":
      const hace30Dias = new Date(hoy);
      hace30Dias.setDate(hoy.getDate() - 30);
      return [hace30Dias, hoy];

    case "Personalizado":
      // Aquí puedes dejar espacio para que el usuario ingrese un rango personalizado.
      return [null, null]; // Esto sería solo un ejemplo, ya que el rango sería proporcionado por el usuario.

    default:
      return [null, null];
  }
}

export function resolveDateRange(
  dateFilter?: string,
  date1?: Date | "",
  date2?: Date | ""
): { date_from?: string; date_to?: string } {
  if (!dateFilter || dateFilter === "all_records") return {};

  const fmt = (d: Date, time: string) => `${dateToString(d)} ${time}`;
  const fmtExact = (d: Date) =>
    `${dateToString(d)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  switch (dateFilter) {
    case "today":
      return { date_from: fmt(startOfToday, "00:00:00"), date_to: fmt(startOfToday, "23:59:59") };

    case "yesterday": {
      const y = new Date(startOfToday.getTime() - 86400000);
      return { date_from: fmt(y, "00:00:00"), date_to: fmt(y, "23:59:59") };
    }

    case "this_week": {
      const start = new Date(startOfToday);
      start.setDate(startOfToday.getDate() - startOfToday.getDay());
      return { date_from: fmt(start, "00:00:00"), date_to: fmtExact(now) };
    }

    case "last_week": {
      const startOfThisWeek = new Date(startOfToday);
      startOfThisWeek.setDate(startOfToday.getDate() - startOfToday.getDay());
      const startOfLastWeek = new Date(startOfThisWeek.getTime() - 7 * 86400000);
      const endOfLastWeek = new Date(startOfThisWeek.getTime() - 86400000);
      return { date_from: fmt(startOfLastWeek, "00:00:00"), date_to: fmt(endOfLastWeek, "23:59:59") };
    }

    case "last_fifteen_days": {
      const fifteenDaysAgo = new Date(now.getTime() - 15 * 86400000);
      return { date_from: fmtExact(fifteenDaysAgo), date_to: fmtExact(now) };
    }

    case "this_month": {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      return { date_from: fmt(startOfMonth, "00:00:00"), date_to: fmtExact(now) };
    }

    case "last_month": {
      const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);
      return { date_from: fmt(startOfLastMonth, "00:00:00"), date_to: fmt(endOfLastMonth, "23:59:59") };
    }

    case "this_year": {
      const startOfYear = new Date(now.getFullYear(), 0, 1);
      return { date_from: fmt(startOfYear, "00:00:00"), date_to: fmtExact(now) };
    }

    case "range": {
      if (!date1 || !date2) return {};
      return { date_from: fmt(new Date(date1), "00:00:00"), date_to: fmt(new Date(date2), "23:59:59") };
    }

    default:
      return {};
  }
}

export const dateToString = (fecha: Date) => {
  const year = fecha.getFullYear();
  const month = String(fecha.getMonth() + 1).padStart(2, "0"); // Los meses en JavaScript van de 0 a 11, por eso se suma 1
  const day = String(fecha.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

export function formatDateToText(dateString: string): string {
  const date = new Date(dateString);
  const hasSeconds =
    dateString.includes(":") && dateString.split(":").length === 3;
  const options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  };
  if (hasSeconds) {
    options.second = "2-digit";
  }
  return date.toLocaleString("es-ES", options);
}

export function formatCurrency(number: number) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(number);
}

type Column = {
  label: string;
  key: string;
};

export const downloadCSV = (
  data: any[],
  columns: Column[],
  fileName: string = "data.csv",
) => {
  if (data.length > 0) {
    const header = columns.map((col) => col.label);
    const rows = data.map((row) => columns.map((col) => row[col.key]));
    const csvContent = [header, ...rows].map((e) => e.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("¡Archivo CSV descargado correctamente!");
  } else {
    toast.error("¡Seleciona al menos un registro para descargar!");
  }
};

export const catalogoEstados = () => {
  return [
    "Aguascalientes",
    "Baja California",
    "Baja California Sur",
    "Campeche",
    "Chiapas",
    "Chihuahua",
    "Ciudad de M\u00e9xico",
    "Coahuila",
    "Colima",
    "Durango",
    "Guanajuato",
    "Guerrero",
    "Hidalgo",
    "Jalisco",
    "M\u00e9xico",
    "Michoac\u00e1n",
    "Morelos",
    "Nayarit",
    "Nuevo Le\u00f3n",
    "Oaxaca",
    "Puebla",
    "Quer\u00e9taro",
    "Quintana Roo",
    "San Luis Potos\u00ed",
    "Sinaloa",
    "Sonora",
    "Tabasco",
    "Tamaulipas",
    "Tlaxcala",
    "Veracruz",
    "Yucat\u00e1n",
    "Zacatecas",
  ];
};

export function esHexadecimal(str: string) {
  const regex = /^[0-9a-fA-F]+$/;
  return regex.test(str);
}

export function noEsObjetoVacio(obj: any) {
  return (
    obj &&
    typeof obj === "object" &&
    !Array.isArray(obj) &&
    Object.keys(obj).length > 0
  );
}

export function getCatalogVehiculos({ tipo = "", marca = "" } = {}) {
  if (!tipo && !marca) {
    return [...new Set(catalogo.map((item) => item["Tipo de vehículo"]))];
  }

  if (tipo && !marca) {
    return [
      ...new Set(
        catalogo
          .filter((item) => item["Tipo de vehículo"] === tipo)
          .map((item) => item["Marca"]),
      ),
    ];
  }

  if (tipo && marca) {
    return [
      ...new Set(
        catalogo
          .filter(
            (item) =>
              item["Tipo de vehículo"] === tipo && item["Marca"] === marca,
          )
          .map((item) => item["Modelo"]),
      ),
    ];
  }

  return [];
}

/** margenS: da el token por vencido unos segundos antes, para que no venza en camino. */
export function isTokenExpired(token: string, margenS = 0) {
  if (!token) return true;

  const payload = JSON.parse(atob(token.split(".")[1]));
  const currentTime = Math.floor(Date.now() / 1000); // tiempo actual en segundos

  return payload.exp < currentTime + margenS;
}

export function arraysIguales(a: string[], b: string[]) {
  if (a.length !== b.length) return false;
  return a.every((val, index) => val === b[index]);
}

export function calcularTiempoDesdeIncidencia(
  fechaInicioStr: string,
  fechaFinStr: string,
): string {
  const inicio = new Date(fechaInicioStr);
  const fin = new Date(fechaFinStr);

  if (fin < inicio) {
    return "La fecha es anterior a la fecha de la incidencia.";
  }

  const diferenciaMs = fin.getTime() - inicio.getTime();

  const segundosTotales = Math.floor(diferenciaMs / 1000);
  const dias = Math.floor(segundosTotales / (24 * 60 * 60));
  const horas = Math.floor((segundosTotales % (24 * 60 * 60)) / 3600);
  const minutos = Math.floor((segundosTotales % 3600) / 60);

  const partes: string[] = [];

  if (dias > 0) partes.push(`${dias} día(s)`);
  if (horas > 0) partes.push(`${horas} hora(s)`);
  if (minutos > 0) partes.push(`${minutos} minuto(s)`);

  return partes.length > 0 ? `${partes.join(", ")}.` : "0 minutos";
}

export function dateStringToISO(fechaStr: string) {
  const fecha2ISO = fechaStr.replace(" ", "T");
  return fecha2ISO;
}

export function convertirDateToISO(fecha: Date): string {
  const year = fecha.getFullYear();
  const month = String(fecha.getMonth() + 1).padStart(2, "0");
  const day = String(fecha.getDate()).padStart(2, "0");
  const hours = String(fecha.getHours()).padStart(2, "0");
  const minutes = String(fecha.getMinutes()).padStart(2, "0");
  const seconds = String(fecha.getSeconds()).padStart(2, "0");

  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
}

export function formatCurrencyString(value: string) {
  if (!value) return "";
  const number = parseFloat(value);
  if (isNaN(number)) return "";
  return number.toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatForMultiselect(array?: string[]) {
  if (!array) return [];
  return array.map((item) => ({ value: item, label: item }));
}

export function formatForSelectString(value: string) {
  return { value: value, label: value };
}

export function formatToValueLabel(array: any[]) {
  return array.map((val: any) => ({
    value: val.nombre,
    label: val.nombre,
  }));
}

export const imprimirYDescargarPDF = async (pdfUrl: string) => {
  try {
    const response = await fetch(pdfUrl, { mode: "cors" });

    if (!response.ok) {
      throw new Error("No se pudo cargar el PDF");
    }
    const blob = await response.blob();
    Swal.close();
    const nombreArchivo = pdfUrl.split("/").pop() || "documento.pdf";

    const forcedBlob = new Blob([blob], {
      type: "application/octet-stream",
    });

    const downloadUrl = URL.createObjectURL(forcedBlob);
    const downloadLink = document.createElement("a");

    downloadLink.href = downloadUrl;
    downloadLink.download = nombreArchivo;
    downloadLink.style.display = "none";

    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);

    URL.revokeObjectURL(downloadUrl);

    const blobUrl = URL.createObjectURL(blob);
    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    iframe.src = blobUrl;

    document.body.appendChild(iframe);

    iframe.onload = () => {
      setTimeout(() => {
        try {
          iframe.contentWindow?.print();

          setTimeout(() => {
            if (document.body.contains(iframe)) {
              document.body.removeChild(iframe);
            }
            URL.revokeObjectURL(blobUrl);
            URL.revokeObjectURL(downloadUrl);
          }, 60000);
        } catch (error) {
          console.error("Error al imprimir:", error);
          document.body.removeChild(iframe);
          URL.revokeObjectURL(blobUrl);
          URL.revokeObjectURL(downloadUrl);

          toast.error("No se pudo abrir el diálogo de impresión", {
            style: {
              backgroundColor: "#f44336",
              color: "#fff",
            },
          });
        }
      }, 500);
    };
  } catch (error) {
    console.error("Error al cargar el PDF:", error);
    toast.error("No se pudo cargar el documento", {
      style: {
        backgroundColor: "#f44336",
        color: "#fff",
      },
    });
  }
};

const MIME_POR_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
};

// Iframe oculto: dispara el diálogo de impresión de una imagen/PDF sin salir
// de la pestaña actual ni abrir una ventana nueva. A diferencia de
// imprimirYDescargarPDF, esta NO fuerza una descarga — solo imprime.
// La URL se trae primero como blob (igual que imprimirYDescargarPDF): si se
// usa la URL remota directo como src del iframe, el navegador bloquea
// contentWindow.print() por ser un origen distinto ("cross-origin object").
export const imprimirUrlEnIframe = async (url: string, onLoaded?: () => void) => {
  try {
    const response = await fetch(url, { mode: "cors" });
    if (!response.ok) throw new Error("No se pudo cargar el archivo");
    const blobCrudo = await response.blob();
    // Algunos hosts (ej. Backblaze) no mandan un Content-Type usable —
    // sin un tipo MIME válido de imagen/pdf, el navegador muestra el iframe
    // en blanco en vez de renderizar el archivo. Se fuerza según la
    // extensión de la URL en vez de confiar en el header del servidor.
    const extension = url.split("?")[0].split(".").pop()?.toLowerCase() ?? "";
    const tipoForzado = MIME_POR_EXTENSION[extension];
    const blob =
      tipoForzado && blobCrudo.type !== tipoForzado
        ? new Blob([blobCrudo], { type: tipoForzado })
        : blobCrudo;
    const blobUrl = URL.createObjectURL(blob);
    const esImagen = blob.type.startsWith("image/");

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "none";
    iframe.onload = () => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      onLoaded?.();
    };

    // srcdoc/src se asigna ANTES de meter el iframe al DOM: si se hace al
    // revés (appendChild primero), el iframe carga "about:blank" de
    // entrada y dispara onload/print() para esa página vacía; luego, al
    // terminar de cargar el contenido real, onload se vuelve a disparar y
    // se abre un SEGUNDO diálogo de impresión — el primero siempre sale en
    // blanco.
    if (esImagen) {
      // Navegar el iframe directo al blob de una imagen (sin HTML/CSS
      // alrededor) hace que Chrome calcule mal el escalado de impresión con
      // imágenes grandes y la manda a "Escalado (0%)" — página en blanco.
      // Envolviéndola en un documento mínimo con la imagen ajustada a la
      // hoja, el escalado se calcula bien.
      iframe.srcdoc = `<html><head><style>
        html, body { margin: 0; padding: 0; }
        img { display: block; width: 100%; height: auto; }
        @page { margin: 0; }
      </style></head><body><img src="${blobUrl}" /></body></html>`;
    } else {
      iframe.src = blobUrl;
    }
    document.body.appendChild(iframe);
    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
      URL.revokeObjectURL(blobUrl);
    }, 60000);
  } catch (error) {
    console.error("Error al imprimir:", error);
    toast.error("No se pudo abrir el diálogo de impresión", {
      style: {
        backgroundColor: "#f44336",
        color: "#fff",
      },
    });
  }
};

type ToastVariant = "success" | "error";

export function customToast(text: string, variant: ToastVariant) {
  const isSuccess = variant === "success";

  toast[variant](text, {
    style: {
      backgroundColor: isSuccess ? "#16a34a" : "#f44336",
      color: "#fff",
    },
  });
}

export function uniqueArray(arr: string[]) {
  return [...new Set(arr)];
}

export function getRequerimientos(ubi: string): string[] {
  const raw = localStorage.getItem(`assets_${ubi}`);
  if (!raw) return [];
  const data = JSON.parse(raw);
  return data?.requerimientos ?? [];
}
export const normalize = (str: string) =>
  str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export const prefijoToCountry: Record<string, string> = {
  "1": "US",
  "52": "MX",
  "54": "AR",
  "55": "BR",
  "56": "CL",
  "57": "CO",
  "51": "PE",
  "58": "VE",
  "593": "EC",
  "591": "BO",
  "595": "PY",
  "598": "UY",
  "502": "GT",
  "503": "SV",
  "504": "HN",
  "505": "NI",
  "506": "CR",
  "507": "PA",
  "53": "CU",
  "1809": "DO",
  "34": "ES",
  "33": "FR",
  "49": "DE",
  "39": "IT",
  "44": "GB",
  "351": "PT",
  "31": "NL",
  "32": "BE",
  "41": "CH",
  "43": "AT",
  "46": "SE",
  "47": "NO",
  "45": "DK",
  "358": "FI",
  "48": "PL",
  "7": "RU",
  "380": "UA",
  "90": "TR",
  "30": "GR",
  "36": "HU",
  "420": "CZ",
  "40": "RO",
  "86": "CN",
  "81": "JP",
  "82": "KR",
  "91": "IN",
  "92": "PK",
  "62": "ID",
  "63": "PH",
  "84": "VN",
  "66": "TH",
  "60": "MY",
  "65": "SG",
  "61": "AU",
  "64": "NZ",
  "27": "ZA",
  "20": "EG",
  "212": "MA",
  "234": "NG",
  "254": "KE",
  "972": "IL",
  "966": "SA",
  "971": "AE",
  "98": "IR",
};

export const isVehiculoHabilitado = (val: any): boolean => {
  if (val === null || val === undefined || val === "") return true;
  if (typeof val === "boolean") return val;
  const normalized = String(val).toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return normalized === "si";
};

// Mismo normalizador que isVehiculoHabilitado (boolean o "si"/"no"), con nombre
// generico para usarlo en otros flags "habilitar_*" (foto, identificacion, etc).
export const isHabilitado = isVehiculoHabilitado;

export function formatTo12Hour(fechaStr: string): string {
  if (!fechaStr) return "";
  const [fecha, hora] = fechaStr.split(" ");
  if (!hora) return fechaStr;

  const [h, m] = hora.split(":").map(Number);
  const periodo = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const horaFormateada = `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${periodo}`;

  return `${fecha} ${horaFormateada}`;
}
export const normalizarTelefono = (value: string | undefined): string => {
  if (!value) return "";
  if (value.startsWith("+")) return value;

  const soloDigitos = value.replace(/\D/g, "");
  if (soloDigitos.length >= 10) {
    return `+${soloDigitos}`;
  }
  return value;
};

// Códigos de área NANP (+1) por país — agrega más países/códigos según necesites
export const NANP_AREA_CODES: Record<string, string[]> = {
  DO: ["809", "829", "849"], // República Dominicana
  PR: ["787", "939"],        // Puerto Rico
  JM: ["876", "658"],        // Jamaica
  // US y CA comparten cientos de códigos; si los necesitas, se pueden agregar,
  // pero usualmente se dejan como "no determinado" salvo que sean tu mercado principal
};

/**
 * Dado un número que empieza con código de país "1" (NANP),
 * regresa el país detectado según el código de área, o undefined si no coincide con ninguno.
 */
export function detectarPaisNANP(soloDigitos: string): string | undefined {
  if (!soloDigitos.startsWith("1") || soloDigitos.length < 4) return undefined;
  const areaCode = soloDigitos.slice(1, 4);
  for (const [country, codes] of Object.entries(NANP_AREA_CODES)) {
    if (codes.includes(areaCode)) return country;
  }
  return undefined;
}

export const convertirTextoAImagen = (texto: string): string => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    canvas.width = 400;
    canvas.height = 100;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#000000";
    ctx.font = "bold italic 32px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(texto, canvas.width / 2, canvas.height / 2);
    return canvas.toDataURL("image/png");
  };

// El campo "Vigencia de Licencia" de la bitácora es tipo fecha: Linkaform
// rechaza el registro completo ("Este campo debe ser una fecha") si recibe
// otro formato. La vigencia la captura el transportista en el formulario
// público o la lee la IA de la licencia (p. ej. "2034-2034"), así que se
// normaliza a YYYY-MM-DD; si no se reconoce como fecha se descarta en vez de
// bloquear el registro.
export const normalizarFecha = (valor: string): string => {
  const v = (valor || "").trim();
  if (!v) return "";
  const valida = (y: string, m: string, d: string) => {
    const iso = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    const fecha = new Date(`${iso}T00:00:00`);
    return !Number.isNaN(fecha.getTime()) && fecha.toISOString().startsWith(iso) ? iso : "";
  };
  const isoMatch = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) return valida(isoMatch[1], isoMatch[2], isoMatch[3]);
  const mxMatch = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (mxMatch) return valida(mxMatch[3], mxMatch[2], mxMatch[1]);
  return "";
};
