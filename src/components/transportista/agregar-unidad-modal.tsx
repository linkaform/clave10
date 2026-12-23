"use client";

import { useState } from "react";
import { Truck, Package, Car, Plus, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { SelectorTipoRemolque, sugerenciaPorTipoVehiculo } from "@/components/transportista/selector-tipo-remolque";

// ─── Unidades types & helpers ────────────────────────────────────────────────
// Compartido entre el modal de "Nuevo acceso" y el detalle de transportista,
// para que ambos flujos capturen remolques/contenedores y su material de
// carga exactamente de la misma forma.

export type UnidadConfig = "solo_remolque" | "remolque_contenedor" | "solo_vehiculo";

export interface MaterialCarga {
  id: string;
  apiIndex: number | null; // null = nuevo, 0+ = existente
  producto: string;
  lote: string;
  cantEsperada: string;
  cantFisica: string;
  peso: string;
  volumen: string;
}

// De dónde salió el sello esperado de la unidad: leído por la IA del
// documento, capturado por Logística en el pase o tecleado a mano. Sin valor
// en registros anteriores a este campo.
export type OrigenSello = "ia" | "logistica" | "manual";

export const ORIGEN_SELLO_LABEL: Record<OrigenSello, string> = {
  ia: "IA",
  logistica: "Logística",
  manual: "Manual",
};

export const esOrigenSello = (v: unknown): v is OrigenSello =>
  v === "ia" || v === "logistica" || v === "manual";

// Teclear el sello lo vuelve manual; borrarlo deja la unidad sin origen.
export const origenAlTeclear = (valor: string): OrigenSello | undefined =>
  valor.trim() ? "manual" : undefined;

export interface RemolqueData {
  tipo: string;
  noSello: string;
  origenSello?: OrigenSello;
  noCaja: string;
  placas: string;
  color: string;
  comentarios: string;
  materiales: MaterialCarga[];
}

export interface ContenedorData {
  tipo: string;
  noSello: string;
  origenSello?: OrigenSello;
  noContenedor: string;
  noCaja: string;
  color: string;
  comentarios: string;
  materiales: MaterialCarga[];
}

// Materiales capturados directo sobre el vehículo (pickup, camión de caja
// integrada) — sin remolque ni contenedor. Sin campos propios de unidad:
// placas/tipo/color del vehículo ya se capturan en la sección principal del
// formulario, esto es solo el material de carga.
export interface VehiculoData {
  materiales: MaterialCarga[];
}

export interface UnidadItem {
  id: string;
  config: UnidadConfig;
  remolqueApiIndex: number | null;   // null = nuevo, 0+ = posición real en grupo combinado
  contenedorApiIndex: number | null; // null = nuevo, 0+ = posición real en grupo combinado
  remolque: RemolqueData;
  contenedor: ContenedorData;
  vehiculo: VehiculoData;
}

// Materiales de la unidad según su config — helper compartido para no repetir
// el ternario en cada lugar que lista/cuenta materiales por unidad.
export const materialesDeUnidad = (u: UnidadItem): MaterialCarga[] =>
  u.config === "remolque_contenedor" ? u.contenedor.materiales
  : u.config === "solo_vehiculo" ? u.vehiculo.materiales
  : u.remolque.materiales;

// Identificador visible de la unidad (no. de caja/contenedor) — "solo_vehiculo"
// no tiene uno propio, el vehículo ya se identifica por sus placas aparte.
export const refDeUnidad = (u: UnidadItem): string =>
  u.config === "remolque_contenedor" ? (u.contenedor.noContenedor || u.contenedor.noCaja)
  : u.config === "solo_vehiculo" ? ""
  : u.remolque.noCaja;

export const labelDeUnidad = (u: UnidadItem): string =>
  u.config === "remolque_contenedor" ? "Remolque + Contenedor"
  : u.config === "solo_vehiculo" ? "Solo vehículo"
  : "Solo remolque";

// Número y placa de la caja son obligatorios en toda unidad con remolque
// (flujo simplificado 2610-1323). "solo_vehiculo" no tiene caja.
export const faltantesCajaDeUnidad = (u: Pick<UnidadItem, "config" | "remolque">): string[] =>
  u.config === "solo_vehiculo" ? [] : [
    !u.remolque.noCaja.trim() && "No. de caja",
    !u.remolque.placas.trim() && "Placas de caja",
  ].filter((v): v is string => Boolean(v));

// ─── Caja rápida ──────────────────────────────────────────────────────────────
// Captura mínima de la pestaña Carga (2610-1323): número y placas de la caja
// arriba, y debajo —separado por "O"— el detalle por unidad. Mientras no haya
// unidades, los dos campos de arriba son obligatorios y al registrar se
// convierten en una unidad "Solo remolque"; si ya hay unidades se deshabilitan
// y la caja se exige dentro de cada unidad.
export interface CajaRapida {
  noCaja: string;
  placas: string;
}

export const emptyCajaRapida = (): CajaRapida => ({ noCaja: "", placas: "" });

export const unidadDesdeCajaRapida = (caja: CajaRapida): UnidadItem => ({
  ...emptyUnidad(),
  remolque: { ...emptyRemolqueData(), noCaja: caja.noCaja.trim(), placas: caja.placas.trim() },
});

const cajaRapidaVacia = (caja: CajaRapida) => !caja.noCaja.trim() && !caja.placas.trim();

// Vehículos que sugieren "Solo vehículo" (Pickup, Torton, Rabón, 3.5 t) traen
// la caja integrada: la caja rápida pasa a ser opcional. Si capturan uno de
// los dos campos, se sigue pidiendo el otro.
export const cajaRapidaOpcional = (tipoVehiculo?: string | null): boolean =>
  sugerenciaPorTipoVehiculo(tipoVehiculo)?.config === "solo_vehiculo";

// Unidades que se mandan al registrar: las capturadas, o la caja rápida si no
// hay (ninguna si la caja quedó vacía porque era opcional).
// Vehículo sin caja (rígidos, pickup): los remolques capturados antes de
// cambiar el tipo no se guardan; todo su material pasa al vehículo.
// Los contenedores que la IA dejó sin ligar corren la misma suerte: no se
// guardan y su material pasa al vehículo.
export const soloMaterialDelVehiculo = (list: UnidadItem[], sueltos: ContenedorData[] = []): UnidadItem[] => {
  const materiales = [
    ...list.flatMap((u) => materialesDeUnidad(u)),
    ...sueltos.flatMap((c) => c.materiales),
  ].filter((m) => m.producto);
  return materiales.length ? [{ ...emptyUnidad(), config: "solo_vehiculo", vehiculo: { materiales } }] : [];
};

// Caja y placas ya no son obligatorias (decisión 30 nov): un renglón sin
// tipo, caja, placas, sello ni material no se manda.
const contenedorVacio = (c: ContenedorData): boolean =>
  !c.tipo && !c.noContenedor.trim() && !c.noCaja.trim() && !c.noSello.trim()
  && !c.materiales.some((m) => m.producto);

const unidadVacia = (u: UnidadItem): boolean =>
  u.config === "solo_vehiculo"
    ? !u.vehiculo.materiales.some((m) => m.producto)
    : !u.remolque.tipo && !u.remolque.noCaja.trim() && !u.remolque.placas.trim() && !u.remolque.noSello.trim()
      && !u.remolque.materiales.some((m) => m.producto)
      && (u.config !== "remolque_contenedor" || contenedorVacio(u.contenedor));

export const unidadesARegistrar = (list: UnidadItem[], caja: CajaRapida): UnidadItem[] =>
  list.length ? list.filter((u) => !unidadVacia(u)) : cajaRapidaVacia(caja) ? [] : [unidadDesdeCajaRapida(caja)];

export function CapturaCajaRapida({
  caja,
  onChange,
  deshabilitada,
  showValidation,
  opcional,
}: {
  caja: CajaRapida;
  onChange: (caja: CajaRapida) => void;
  deshabilitada: boolean;
  showValidation?: boolean;
  // Ver cajaRapidaOpcional: obligatoria solo si ya capturaron uno de los dos.
  opcional?: boolean;
}) {
  const requerida = !deshabilitada && !(opcional && cajaRapidaVacia(caja));
  const campo = (key: keyof CajaRapida, label: string, placeholder: string) => {
    const falta = requerida && showValidation && !caja[key].trim();
    return (
      <div>
        <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">
          {label} {requerida && <span className="text-red-400">*</span>}
        </p>
        <input
          disabled={deshabilitada}
          className={cn(
            "w-full h-9 rounded-lg border border-gray-200 px-2.5 text-xs font-mono uppercase focus:outline-none focus:border-blue-400 disabled:bg-gray-50 disabled:text-gray-300 disabled:cursor-not-allowed",
            falta && "border-red-300 bg-red-50",
          )}
          placeholder={placeholder}
          value={deshabilitada ? "" : caja[key]}
          onChange={(e) => onChange({ ...caja, [key]: e.target.value })}
        />
        {falta && <p className="text-[10px] text-red-500 mt-1">Campo obligatorio</p>}
      </div>
    );
  };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {campo("noCaja", "No. de caja", "Ej. CAJA-001")}
        {campo("placas", "Placas de caja", "Ej. 123-AB-4")}
      </div>
      {deshabilitada ? (
        <p className="text-[11px] text-gray-400">Se usan la caja y placas de cada unidad de abajo.</p>
      ) : opcional && (
        <p className="text-[11px] text-gray-400">Opcional: este tipo de vehículo trae la caja integrada.</p>
      )}
      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-gray-200" />
        <span className="text-[11px] font-bold text-gray-400">O</span>
        <div className="h-px flex-1 bg-gray-200" />
      </div>
    </div>
  );
}

export const emptyMaterial = (): MaterialCarga => ({
  id: Math.random().toString(36).slice(2),
  apiIndex: null,
  producto: "", lote: "", cantEsperada: "", cantFisica: "", peso: "", volumen: "",
});

export const emptyRemolqueData = (): RemolqueData => ({
  tipo: "", noSello: "", noCaja: "", placas: "", color: "", comentarios: "", materiales: [emptyMaterial()],
});

export const emptyContenedorData = (): ContenedorData => ({
  tipo: "", noSello: "", noContenedor: "", noCaja: "", color: "", comentarios: "", materiales: [emptyMaterial()],
});

export const emptyVehiculoData = (): VehiculoData => ({
  materiales: [emptyMaterial()],
});

export const emptyUnidad = (): UnidadItem => ({
  id: Math.random().toString(36).slice(2),
  config: "solo_remolque",
  remolqueApiIndex: null,
  contenedorApiIndex: null,
  remolque: emptyRemolqueData(),
  contenedor: emptyContenedorData(),
  vehiculo: emptyVehiculoData(),
});

// ─── Serialización para el servicio de guardado ──────────────────────────────

export const serializeMaterial = (m: MaterialCarga) => ({
  producto:      m.producto,
  lote:          m.lote,
  cant_esperada: m.cantEsperada,
  cant_fisica:   m.cantFisica,
  peso:          m.peso,
  volumen:       m.volumen,
});

// `sueltos`: contenedores que la IA no supo a qué caja ligar. Se mandan sin
// `ref_remolque` y se ligan después en el detalle.
export const serializeUnidades = (list: UnidadItem[], sueltos: ContenedorData[] = []) => {
  let remolqueIdx = 0;
  let contenedorIdx = 0;
  let vehiculoIdx = 0;

  const remolques: object[] = [];
  const contenedores: object[] = [];
  const materiales: ({ index: number | null; ref: string } & ReturnType<typeof serializeMaterial>)[] = [];

  list.forEach((u) => {
    if (u.config === "solo_vehiculo") {
      // Sin remolque ni contenedor: el material se liga a un `ref` que no
      // empieza con "remolque"/"contenedor" — el backend ya clasifica eso
      // como lugar_material "vehiculo" (ver accesos_utils.py/transportistas.py).
      vehiculoIdx++;
      const vehiculoRef = `vehiculo_${vehiculoIdx}`;
      u.vehiculo.materiales
        .filter((m) => m.producto)
        .forEach((m) => materiales.push({ index: m.apiIndex, ref: vehiculoRef, ...serializeMaterial(m) }));
      return;
    }

    remolqueIdx++;
    const remolqueRef = `remolque_${remolqueIdx}`;

    remolques.push({
      index:       u.remolqueApiIndex ?? null,
      ref:         remolqueRef,
      tipo:        u.remolque.tipo,
      no_sello:    u.remolque.noSello,
      origen_sello: u.remolque.noSello.trim() ? u.remolque.origenSello ?? "" : "",
      no_caja:     u.remolque.noCaja,
      placas:      u.remolque.placas,
      color:       u.remolque.color,
      comentarios: u.remolque.comentarios,
    });

    if (u.config === "remolque_contenedor") {
      contenedorIdx++;
      const contenedorRef = `contenedor_${contenedorIdx}`;

      contenedores.push({
        index:         u.contenedorApiIndex ?? null,
        ref:           contenedorRef,
        ref_remolque:  remolqueRef,
        tipo:          u.contenedor.tipo,
        no_sello:      u.contenedor.noSello,
        origen_sello:  u.contenedor.noSello.trim() ? u.contenedor.origenSello ?? "" : "",
        no_contenedor: u.contenedor.noContenedor,
        no_caja:       u.contenedor.noCaja,
        color:         u.contenedor.color,
        comentarios:   u.contenedor.comentarios,
      });

      u.contenedor.materiales
        .filter((m) => m.producto)
        .forEach((m) => materiales.push({ index: m.apiIndex, ref: contenedorRef, ...serializeMaterial(m) }));
    } else {
      u.remolque.materiales
        .filter((m) => m.producto)
        .forEach((m) => materiales.push({ index: m.apiIndex, ref: remolqueRef, ...serializeMaterial(m) }));
    }
  });

  sueltos.filter((c) => !contenedorVacio(c)).forEach((c) => {
    contenedorIdx++;
    const contenedorRef = `contenedor_${contenedorIdx}`;
    contenedores.push({
      index:         null,
      ref:           contenedorRef,
      tipo:          c.tipo,
      no_sello:      c.noSello,
      origen_sello:  c.noSello.trim() ? c.origenSello ?? "" : "",
      no_contenedor: c.noContenedor,
      no_caja:       c.noCaja,
      color:         c.color,
      comentarios:   c.comentarios,
    });
    c.materiales
      .filter((m) => m.producto)
      .forEach((m) => materiales.push({ index: null, ref: contenedorRef, ...serializeMaterial(m) }));
  });

  return { remolques, contenedores, materiales };
};

// ─── Constantes ───────────────────────────────────────────────────────────────

export const COLORES = [
  { label: "Blanco",   hex: "#F3F4F6" },
  { label: "Rojo",     hex: "#EF4444" },
  { label: "Azul",     hex: "#3B82F6" },
  { label: "Verde",    hex: "#22C55E" },
  { label: "Naranja",  hex: "#F97316" },
  { label: "Negro",    hex: "#1F2937" },
];

// El color puede venir de dos formas: un hex elegido en el selector de arriba,
// o un nombre libre en español que manda el servicio de IA (ej. "GRIS",
// "AZUL REY"). Este helper resuelve un swatch aproximado para ambos casos sin
// perder nunca el texto original.
const COLOR_HEX_POR_NOMBRE: Record<string, string> = {
  blanco: "#F3F4F6", rojo: "#EF4444", azul: "#3B82F6", verde: "#22C55E",
  naranja: "#F97316", negro: "#1F2937", gris: "#9CA3AF", amarillo: "#EAB308",
  morado: "#8B5CF6", violeta: "#8B5CF6", rosa: "#EC4899", cafe: "#78350F", marron: "#78350F",
};

export function resolveColorSwatch(value: string): { hex: string | null; label: string } | null {
  if (!value) return null;
  const exact = COLORES.find((c) => c.hex.toLowerCase() === value.trim().toLowerCase());
  if (exact) return exact;
  const normalized = value.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const key = Object.keys(COLOR_HEX_POR_NOMBRE).find((k) => normalized.includes(k));
  return { hex: key ? COLOR_HEX_POR_NOMBRE[key] : null, label: value };
}

// Selector de color del vehículo con la misma paleta de remolques/contenedores.
// Guarda el nombre ("Blanco"), no el hex, porque el color del vehículo se lee
// como texto en el detalle; si la IA trajo un color fuera de la paleta (ej.
// "Gris"), se muestra como texto junto a la paleta para no perderlo.
export function SelectorColorVehiculo({
  value,
  onChange,
  aiFilled,
}: {
  value: string;
  onChange: (color: string) => void;
  aiFilled?: boolean;
}) {
  const actual = resolveColorSwatch(value);
  const fueraDePaleta = !!value.trim() && !COLORES.some((c) => c.label.toLowerCase() === value.trim().toLowerCase());
  return (
    <div className="flex items-center gap-2 min-h-9 flex-wrap">
      {COLORES.map((c) => (
        <button key={c.hex} type="button" onClick={() => onChange(actual?.hex === c.hex ? "" : c.label)}
          className={cn("w-7 h-7 rounded-full border-2 transition-all", actual?.hex === c.hex ? "border-blue-500 scale-110" : "border-transparent hover:border-gray-300")}
          style={{ background: c.hex }} title={c.label} />
      ))}
      {fueraDePaleta && (
        <span className="inline-flex items-center gap-1.5 text-[11px] text-gray-600 border border-gray-200 rounded-full px-2 py-0.5">
          {actual?.hex && <span className="w-3 h-3 rounded-full" style={{ background: actual.hex }} />}
          {value}
        </span>
      )}
      {aiFilled && value && (
        <span className="text-[9px] font-bold text-violet-500 bg-violet-100 border border-violet-200 rounded px-1.5 py-0.5">IA</span>
      )}
    </div>
  );
}

export const TIPOS_REMOLQUE = ["Caja seca", "Plataforma", "Caja refrigerada", "Ganadero", "Basculante", "Madrina", "Caravana", "Pipa", "Chasis portacontenedor"];
export const TIPOS_CONTENEDOR = ["20' Standard (20GP)", "40' Standard (40GP)", "40' High Cube (40HC)", "20' Reefer (20RF)", "40' Reefer (40RF)", "40' HC Reefer (40HR)", "20' Open Top (20OT)", "40' Open Top (40OT)", "20' Flat Rack (20FR)", "40' Flat Rack (40FR)", "ISO Tank", "20' Ventilado (20VH)", "Open Side"];

// Deriva el subtipo (config de "Configuración de Flujo de Transportistas") a
// partir del tipo ISO ya capturado en la unidad — no hay un selector separado,
// se infiere por texto ya que ambos vocabularios no coinciden 1:1.
// Ojo: no todos los registros guardan la etiqueta completa del dropdown
// ("40' Reefer (40RF)") — algunos (ej. capturados por OCR) solo guardan el
// código corto entre paréntesis ("40RF"). Por eso "rf" se busca como
// substring, sin límites de palabra — un dígito pegado a la letra ("40RF")
// no cuenta como límite en regex y \brf\b nunca la habría detectado.
// También cuentan el código del HC Reefer solo ("40HR", pegado a los pies) y el
// tipo escrito libre en español ("Refrigerado", "Frigorífico").
export function inferSubtipoContenedor(tipo: string): "caja_seca" | "refrigerado" {
  return /reefer|rf|\dhr\b|refriger|frigor/i.test(tipo) ? "refrigerado" : "caja_seca";
}

// Inspecciones opcionales que la ubicación tiene configuradas. Sin ellas todo
// sigue como siempre: solo se inspeccionan el tractor y los contenedores.
export interface InspeccionesConfiguradas {
  refrigerado: boolean; // forma propia de refrigerado (2612-1905)
  remolque: boolean;    // forma de remolque (2612-1927)
}

const esCajaRefrigerada = (u: UnidadItem, conf: InspeccionesConfiguradas): boolean =>
  conf.refrigerado && inferSubtipoContenedor(u.remolque.tipo) === "refrigerado";

// Qué se inspecciona de la unidad además del tractor; es el `tipo` con el que
// se guarda. La caja refrigerada sola usa la forma de contenedor refrigerado;
// los demás remolques sin contenedor, la de remolque. null = no lleva pestaña.
export const seccionInspeccionUnidad = (u: UnidadItem, conf: InspeccionesConfiguradas): "contenedor" | "remolque" | null => {
  if (u.config === "remolque_contenedor") return "contenedor";
  if (u.config !== "solo_remolque") return null;
  if (esCajaRefrigerada(u, conf)) return "contenedor";
  return conf.remolque ? "remolque" : null;
};

// Subtipo de la forma de contenedor de la unidad: refrigerado si lo es el
// contenedor (Reefer) o el remolque (Caja refrigerada), lleve o no contenedor.
export const subtipoInspeccionUnidad = (u: UnidadItem, conf: InspeccionesConfiguradas): "caja_seca" | "refrigerado" =>
  inferSubtipoContenedor(u.contenedor.tipo) === "refrigerado" || esCajaRefrigerada(u, conf)
    ? "refrigerado" : "caja_seca";

// Nombre de lo que se inspecciona en la pestaña de la unidad.
export const nombreInspeccionUnidad = (u: UnidadItem, conf: InspeccionesConfiguradas): string => {
  if (u.config === "remolque_contenedor") return "Contenedor";
  return esCajaRefrigerada(u, conf) ? "Caja refrigerada" : "Remolque";
};

// ─── Agregar Unidad Modal ─────────────────────────────────────────────────────

// `UnidadEditorCard` es el formulario "puro" (sin overlay ni posicionamiento
// fijo) para poder embeberlo tanto dentro de un modal (`AgregarUnidadModal`,
// usado en el detalle de transportista) como inline dentro de otro modal ya
// abierto (el de "Nuevo acceso"), evitando apilar un modal sobre otro.
export function UnidadEditorCard({
  onCancel,
  onSave,
  initialData,
  defaultConfig,
  prefillRemolque,
  tipoVehiculo,
  className,
}: {
  onCancel: () => void;
  onSave: (unidad: UnidadItem) => void;
  initialData?: UnidadItem;
  defaultConfig?: UnidadConfig;
  // Datos con los que arranca una unidad nueva (ej. la caja rápida ya capturada).
  prefillRemolque?: Partial<RemolqueData>;
  // Tipo de vehículo del acceso: sugiere configuración y tipo de remolque de
  // una unidad nueva (ver sugerenciaPorTipoVehiculo). No toca unidades ya
  // capturadas.
  tipoVehiculo?: string | null;
  className?: string;
}) {
  const sugerencia = initialData ? null : sugerenciaPorTipoVehiculo(tipoVehiculo);
  // Si ya capturaron caja rápida no se sugiere "Solo vehículo": perderían la caja.
  const traeCaja = !!(prefillRemolque?.noCaja?.trim() || prefillRemolque?.placas?.trim());
  const configSugerida = sugerencia && !(sugerencia.config === "solo_vehiculo" && traeCaja) ? sugerencia.config : undefined;
  const remolqueSugerido = sugerencia?.remolques.length === 1 ? sugerencia.remolques[0] : "";
  const [config, setConfig] = useState<UnidadConfig>(initialData?.config ?? defaultConfig ?? configSugerida ?? "solo_remolque");
  const [activeTab, setActiveTab] = useState<"remolque" | "contenedor">("remolque");
  const [remolque, setRemolque] = useState<RemolqueData>(initialData?.remolque ?? { ...emptyRemolqueData(), tipo: remolqueSugerido, ...prefillRemolque });
  const [contenedor, setContenedor] = useState<ContenedorData>(initialData?.contenedor ?? emptyContenedorData());
  const [vehiculo, setVehiculo] = useState<VehiculoData>(initialData?.vehiculo ?? emptyVehiculoData());

  const updateR = (field: keyof RemolqueData, value: string) =>
    setRemolque((p) => ({ ...p, [field]: value, ...(field === "noSello" && { origenSello: origenAlTeclear(value) }) }));
  const updateC = (field: keyof ContenedorData, value: string) =>
    setContenedor((p) => ({ ...p, [field]: value, ...(field === "noSello" && { origenSello: origenAlTeclear(value) }) }));

  const addMaterialR = () => setRemolque((p) => ({ ...p, materiales: [...p.materiales, emptyMaterial()] }));
  const removeMaterialR = (id: string) => setRemolque((p) => ({ ...p, materiales: p.materiales.filter((m) => m.id !== id) }));
  const updateMaterialR = (id: string, field: keyof MaterialCarga, value: string) =>
    setRemolque((p) => ({ ...p, materiales: p.materiales.map((m) => m.id === id ? { ...m, [field]: value } : m) }));

  const addMaterialC = () => setContenedor((p) => ({ ...p, materiales: [...p.materiales, emptyMaterial()] }));
  const removeMaterialC = (id: string) => setContenedor((p) => ({ ...p, materiales: p.materiales.filter((m) => m.id !== id) }));
  const updateMaterialC = (id: string, field: keyof MaterialCarga, value: string) =>
    setContenedor((p) => ({ ...p, materiales: p.materiales.map((m) => m.id === id ? { ...m, [field]: value } : m) }));

  const addMaterialV = () => setVehiculo((p) => ({ ...p, materiales: [...p.materiales, emptyMaterial()] }));
  const removeMaterialV = (id: string) => setVehiculo((p) => ({ ...p, materiales: p.materiales.filter((m) => m.id !== id) }));
  const updateMaterialV = (id: string, field: keyof MaterialCarga, value: string) =>
    setVehiculo((p) => ({ ...p, materiales: p.materiales.map((m) => m.id === id ? { ...m, [field]: value } : m) }));

  const [showValidation, setShowValidation] = useState(false);
  const faltantesCaja = faltantesCajaDeUnidad({ config, remolque });

  const handleSave = () => {
    if (faltantesCaja.length) {
      setShowValidation(true);
      setActiveTab("remolque");
      return;
    }
    onSave({
      id:                 initialData?.id                 ?? Math.random().toString(36).slice(2),
      config,
      remolqueApiIndex:   initialData?.remolqueApiIndex   ?? null,
      contenedorApiIndex: initialData?.contenedorApiIndex ?? null,
      remolque,
      contenedor,
      vehiculo,
    });
  };

  const renderMateriales = (
    materiales: MaterialCarga[],
    onAdd: () => void,
    onRemove: (id: string) => void,
    onUpdate: (id: string, field: keyof MaterialCarga, value: string) => void,
  ) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Material de carga</p>
        <button type="button" onClick={onAdd} className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1">
          <Plus className="w-3 h-3" /> Agregar material
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse" style={{ minWidth: 480 }}>
          <thead>
            <tr>
              {["Producto", "Lote", "Cantidad", "Peso", "Volumen", ""].map((h) => (
                <th key={h} className="text-[9px] font-bold text-gray-400 uppercase tracking-widest text-left pb-1.5 pr-2">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="space-y-1">
            {materiales.map((m) => (
              <tr key={m.id}>
                <td className="pr-2 pb-1.5"><input className="w-full h-8 rounded-lg border border-gray-200 px-2.5 text-xs focus:outline-none focus:border-blue-400" placeholder="Nombre del producto" value={m.producto} onChange={(e) => onUpdate(m.id, "producto", e.target.value)} /></td>
                <td className="pr-2 pb-1.5"><input className="w-24 h-8 rounded-lg border border-gray-200 px-2.5 text-xs focus:outline-none focus:border-blue-400" placeholder="L-4471" value={m.lote} onChange={(e) => onUpdate(m.id, "lote", e.target.value)} /></td>
                <td className="pr-2 pb-1.5"><input className="w-24 h-8 rounded-lg border border-gray-200 px-2.5 text-xs focus:outline-none focus:border-blue-400" placeholder="12 ton" value={m.cantEsperada} onChange={(e) => onUpdate(m.id, "cantEsperada", e.target.value)} /></td>
                <td className="pr-2 pb-1.5"><input className="w-24 h-8 rounded-lg border border-gray-200 px-2.5 text-xs focus:outline-none focus:border-blue-400" placeholder="2.5 ton" value={m.peso} onChange={(e) => onUpdate(m.id, "peso", e.target.value)} /></td>
                <td className="pr-2 pb-1.5"><input className="w-24 h-8 rounded-lg border border-gray-200 px-2.5 text-xs focus:outline-none focus:border-blue-400" placeholder="44.6 m³" value={m.volumen} onChange={(e) => onUpdate(m.id, "volumen", e.target.value)} /></td>
                <td className="pb-1.5"><button type="button" onClick={() => onRemove(m.id)} className="text-red-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className={cn("bg-white rounded-2xl border border-gray-200 shadow-sm flex flex-col overflow-hidden", className)}>
      {/* Header */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-100">
        <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center">
          <Truck className="w-4.5 h-4.5 text-blue-600" />
        </div>
        <div className="flex-1">
          <p className="text-sm font-bold text-gray-800">{initialData ? "Editar unidad" : "Agregar unidad"}</p>
          <p className="text-xs text-gray-400">
            {config === "solo_vehiculo" ? "Captura el material de carga del vehículo" : "Completa los datos del remolque o contenedor"}
          </p>
        </div>
        <button onClick={onCancel} className="w-8 h-8 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Config toggle */}
      <div className="flex items-center gap-3 px-6 py-3 border-b border-gray-100 bg-gray-50/60">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Configuración:</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => setConfig("solo_vehiculo")}
              className={cn("h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-all",
                config === "solo_vehiculo" ? "bg-emerald-600 text-white border-emerald-600" : "bg-white text-gray-600 border-gray-200 hover:border-emerald-300")}>
              <Car className="w-3.5 h-3.5" /> Solo vehículo
            </button>
            <button type="button" onClick={() => { setConfig("solo_remolque"); setActiveTab("remolque"); }}
              className={cn("h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-all",
                config === "solo_remolque" ? "bg-blue-600 text-white border-blue-600" : "bg-white text-gray-600 border-gray-200 hover:border-blue-300")}>
              <Truck className="w-3.5 h-3.5" /> Solo remolque
            </button>
            <button type="button" onClick={() => setConfig("remolque_contenedor")}
              className={cn("h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-all",
                config === "remolque_contenedor" ? "bg-violet-600 text-white border-violet-600" : "bg-white text-gray-600 border-gray-200 hover:border-violet-300")}>
              <Package className="w-3.5 h-3.5" /> Remolque + Contenedor
            </button>
          </div>
        </div>

        {/* Tabs (solo cuando config === remolque_contenedor) */}
        {config === "remolque_contenedor" && (
          <div className="flex border-b border-gray-100 px-6">
            {(["remolque", "contenedor"] as const).map((tab) => (
              <button key={tab} type="button" onClick={() => setActiveTab(tab)}
                className={cn("py-2.5 px-1 mr-5 text-xs font-semibold border-b-2 transition-colors capitalize",
                  activeTab === tab ? "border-blue-600 text-blue-600" : "border-transparent text-gray-400 hover:text-gray-600")}>
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {config === "solo_vehiculo" ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 pb-1">
                <div className="w-6 h-6 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">1</div>
                <span className="text-xs font-bold text-gray-600 uppercase tracking-widest">Vehículo</span>
              </div>
              {renderMateriales(vehiculo.materiales, addMaterialV, removeMaterialV, updateMaterialV)}
            </div>
          ) : (config === "solo_remolque" || activeTab === "remolque") ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 pb-1">
                <div className="w-6 h-6 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">1</div>
                <span className="text-xs font-bold text-gray-600 uppercase tracking-widest">Remolque</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">Tipo de remolque <span className="text-red-400">*</span></p>
                  <SelectorTipoRemolque value={remolque.tipo} onChange={(t) => updateR("tipo", t)} tipoVehiculo={tipoVehiculo} />
                </div>
                <div>
                  <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">No. de sello</p>
                  <input className="w-full h-9 rounded-lg border border-gray-200 px-2.5 text-xs focus:outline-none focus:border-blue-400" placeholder="Ej. S-987654" value={remolque.noSello} onChange={(e) => updateR("noSello", e.target.value)} />
                </div>
                <div>
                  <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">No. de caja <span className="text-red-400">*</span></p>
                  <input className={cn("w-full h-9 rounded-lg border border-gray-200 px-2.5 text-xs font-mono uppercase focus:outline-none focus:border-blue-400", showValidation && !remolque.noCaja.trim() && "border-red-300 bg-red-50")} placeholder="Ej. CAJA-001" value={remolque.noCaja} onChange={(e) => updateR("noCaja", e.target.value)} />
                  {showValidation && !remolque.noCaja.trim() && <p className="text-[10px] text-red-500 mt-1">Campo obligatorio</p>}
                </div>
                <div>
                  <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">Placas de caja <span className="text-red-400">*</span></p>
                  <input className={cn("w-full h-9 rounded-lg border border-gray-200 px-2.5 text-xs font-mono uppercase focus:outline-none focus:border-blue-400", showValidation && !remolque.placas.trim() && "border-red-300 bg-red-50")} placeholder="Ej. 123-AB-4" value={remolque.placas} onChange={(e) => updateR("placas", e.target.value)} />
                  {showValidation && !remolque.placas.trim() && <p className="text-[10px] text-red-500 mt-1">Campo obligatorio</p>}
                </div>
              </div>
              <div>
                <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">Color</p>
                <div className="flex gap-2">
                  {COLORES.map((c) => (
                    <button key={c.hex} type="button" onClick={() => updateR("color", c.hex)}
                      className={cn("w-7 h-7 rounded-full border-2 transition-all", remolque.color === c.hex ? "border-blue-500 scale-110" : "border-transparent hover:border-gray-300")}
                      style={{ background: c.hex }} title={c.label} />
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">Comentarios</p>
                <textarea className="w-full rounded-lg border border-gray-200 px-2.5 py-2 text-xs focus:outline-none focus:border-blue-400 resize-none" rows={2} placeholder="Escribe cualquier comentario adicional" value={remolque.comentarios} onChange={(e) => updateR("comentarios", e.target.value)} />
              </div>
              {config === "solo_remolque" && renderMateriales(remolque.materiales, addMaterialR, removeMaterialR, updateMaterialR)}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2 pb-1">
                <div className="w-6 h-6 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">2</div>
                <span className="text-xs font-bold text-gray-600 uppercase tracking-widest">Contenedor</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">Tipo de contenedor <span className="text-red-400">*</span></p>
                  <select className="w-full h-9 rounded-lg border border-gray-200 px-2.5 text-xs focus:outline-none focus:border-blue-400 bg-white" value={contenedor.tipo} onChange={(e) => updateC("tipo", e.target.value)}>
                    <option value="">Seleccionar tipo...</option>
                    {TIPOS_CONTENEDOR.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">No. de sello</p>
                  <input className="w-full h-9 rounded-lg border border-gray-200 px-2.5 text-xs focus:outline-none focus:border-blue-400" placeholder="Ej. S-987655" value={contenedor.noSello} onChange={(e) => updateC("noSello", e.target.value)} />
                </div>
                <div>
                  <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">No. de contenedor <span className="text-red-400">*</span></p>
                  <input className="w-full h-9 rounded-lg border border-gray-200 px-2.5 text-xs font-mono uppercase focus:outline-none focus:border-blue-400" placeholder="Ej. CNTR-5512" value={contenedor.noContenedor} onChange={(e) => updateC("noContenedor", e.target.value)} />
                </div>
                <div>
                  <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">No. de caja <span className="text-red-400">*</span></p>
                  <input className="w-full h-9 rounded-lg border border-gray-200 px-2.5 text-xs font-mono uppercase focus:outline-none focus:border-blue-400" placeholder="Ej. CT-101" value={contenedor.noCaja} onChange={(e) => updateC("noCaja", e.target.value)} />
                </div>
              </div>
              <div>
                <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">Color</p>
                <div className="flex gap-2">
                  {COLORES.map((c) => (
                    <button key={c.hex} type="button" onClick={() => updateC("color", c.hex)}
                      className={cn("w-7 h-7 rounded-full border-2 transition-all", contenedor.color === c.hex ? "border-blue-500 scale-110" : "border-transparent hover:border-gray-300")}
                      style={{ background: c.hex }} title={c.label} />
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">Comentarios</p>
                <textarea className="w-full rounded-lg border border-gray-200 px-2.5 py-2 text-xs focus:outline-none focus:border-blue-400 resize-none" rows={2} placeholder="Escribe cualquier comentario adicional" value={contenedor.comentarios} onChange={(e) => updateC("comentarios", e.target.value)} />
              </div>
              {renderMateriales(contenedor.materiales, addMaterialC, removeMaterialC, updateMaterialC)}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-3 px-6 py-4 border-t border-gray-100 bg-gray-50/60">
          <button type="button" onClick={onCancel} className="h-9 px-4 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-100 transition-colors">Cancelar</button>
          <button type="button" onClick={handleSave} className="flex-1 h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors">Guardar</button>
        </div>
    </div>
  );
}

// Envoltorio de modal (overlay + centrado) alrededor del mismo formulario —
// se usa en el detalle de transportista, donde sí abre como modal propio.
export function AgregarUnidadModal({
  onClose,
  onSave,
  initialData,
  defaultConfig,
  tipoVehiculo,
}: {
  onClose: () => void;
  onSave: (unidad: UnidadItem) => void;
  initialData?: UnidadItem;
  defaultConfig?: UnidadConfig;
  tipoVehiculo?: string | null;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <UnidadEditorCard
        className="w-full max-w-3xl max-h-[90vh] shadow-2xl"
        initialData={initialData}
        defaultConfig={defaultConfig}
        tipoVehiculo={tipoVehiculo}
        onCancel={onClose}
        onSave={(u) => { onSave(u); onClose(); }}
      />
    </div>
  );
}
