"use client";
// Bloque A del diseño (MENÚ KARINA, Flujo industrial): selectores con buscador, fecha,
// hora, pestañas de carpeta, "Analizando con IA", tooltip de guía y resaltados.
// Los selectores van también dentro de un modal para ver que la lista no se recorta.
import { useState, type ReactNode } from "react";
import { Clock } from "lucide-react";
import {
  AnalizandoIA,
  AnilloCarga,
  Boton,
  Campo,
  ContenidoPestana,
  MarcoCarpeta,
  Modal,
  PestanasCarpeta,
  Selector,
  SelectorFecha,
  SelectorHora,
  SelectorMultiple,
  Tarjeta,
  Tooltip,
  hora12,
  type Pestana,
} from "@/components/contratistas/ui";

const CATEGORIAS = [
  "Seguridad social",
  "Fiscal",
  "Laboral",
  "Ambiental",
  "Protección civil",
  "Calidad",
  "Capacitación",
  "Salud ocupacional",
  "Contratos",
  "Seguros",
  "Permisos",
  "Licencias",
].map((c, i) => ({ valor: `c${i}`, etiqueta: c, conteo: ((i * 7) % 23) + 1 }));

const LATERALES: Pestana<"emp" | "ctr" | "ses" | "act">[] = [
  { clave: "emp", etiqueta: "Empresa" },
  { clave: "ctr", etiqueta: "Empleados" },
  { clave: "ses", etiqueta: "Sesiones" },
  {
    clave: "act",
    etiqueta: "Activos",
    deshabilitada: true,
    titulo: "Sin pantalla todavía",
  },
];

const PASOS = [
  "Identificando tipo de documento",
  "Extrayendo folio y vigencia",
  "Validando titular",
];

const Sub = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <div className="flex flex-col gap-3">
    <h3 className="m-0 text-sm font-semibold text-c10-label">{titulo}</h3>
    {children}
  </div>
);

export function MuestraBase() {
  const [tipo, setTipo] = useState<string | null>(null);
  const [cats, setCats] = useState<string[]>(["c1"]);
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState("");
  const [lat, setLat] = useState<"emp" | "ctr" | "ses" | "act">("emp");
  const [sup, setSup] = useState<"req" | "ses">("req");
  const [modal, setModal] = useState(false);
  const [guia, setGuia] = useState(true);
  const [ia, setIa] = useState(0);
  const [nueva, setNueva] = useState(0);

  const campos = (
    <div className="grid gap-4 sm:grid-cols-2">
      <Campo etiqueta="Categoría (uno)">
        <Selector
          opciones={CATEGORIAS}
          valor={tipo}
          onCambio={setTipo}
          placeholder="Selecciona la categoría"
        />
      </Campo>
      <Campo etiqueta="Categorías (varios)">
        <SelectorMultiple
          opciones={CATEGORIAS}
          valores={cats}
          onCambio={setCats}
          placeholder="Buscar categoría"
        />
      </Campo>
      <Campo
        etiqueta="Fecha de inicio"
        ayuda={fecha ? `Guardado: ${fecha}` : "Backspace la limpia"}
      >
        <SelectorFecha valor={fecha} onCambio={setFecha} />
      </Campo>
      <Campo
        etiqueta="Hora de entrada"
        ayuda={hora ? `Guardado: ${hora} (${hora12(hora)})` : undefined}
      >
        <SelectorHora valor={hora} onCambio={setHora} />
      </Campo>
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <Sub titulo="Selectores, fecha y hora">
        {campos}
        <div>
          <Boton variante="contorno" onClick={() => setModal(true)}>
            Abrir los mismos dentro de un modal
          </Boton>
        </div>
      </Sub>

      <Sub titulo="Pestañas de carpeta laterales">
        <div className="rounded-xl bg-c10-canvas p-4">
          <MarcoCarpeta
            etiqueta="Tipo de cumplimiento"
            pestanas={LATERALES}
            activa={lat}
            onCambio={setLat}
          >
            <div className="flex min-h-[180px] flex-col gap-2 p-5">
              <span className="text-base font-semibold text-c10-title">
                {LATERALES.find((p) => p.clave === lat)?.etiqueta}
              </span>
              <span className="text-[13px] text-c10-meta">
                El contenido entra 28px desde el lado de la pestaña nueva.
              </span>
            </div>
          </MarcoCarpeta>
        </div>
      </Sub>

      <Sub titulo="Pestañas de carpeta superiores">
        <div className="flex flex-col rounded-xl bg-c10-canvas p-4">
          <div className="flex items-end justify-end">
            <PestanasCarpeta
              orientacion="superior"
              etiqueta="Perfil"
              pestanas={[
                { clave: "req", etiqueta: "Requerimientos", conteo: 12 },
                { clave: "ses", etiqueta: "Sesiones", conteo: 3 },
              ]}
              activa={sup}
              onCambio={setSup}
              className="-mb-px"
            />
          </div>
          <div className="overflow-hidden rounded-xl rounded-tr-none bg-c10-thead p-1">
            <ContenidoPestana
              activa={sup}
              claves={["req", "ses"]}
              orientacion="superior"
            >
              <div className="flex min-h-[120px] items-center justify-center rounded-lg bg-c10-surface text-sm text-c10-meta">
                {sup === "req" ? "12 requerimientos" : "3 sesiones"}
              </div>
            </ContenidoPestana>
          </div>
        </div>
      </Sub>

      <Sub titulo="Analizando con IA">
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
          <AnalizandoIA key={`t${ia}`} pasos={PASOS} />
          <AnalizandoIA
            pasos={PASOS}
            actual={ia % 4}
            titulo="Por pasos reales"
          />
          <AnilloCarga />
        </div>
        <div>
          <Boton variante="contorno" onClick={() => setIa((n) => n + 1)}>
            Repetir / siguiente paso
          </Boton>
        </div>
      </Sub>

      <Sub titulo="Tooltip de guía y card nueva">
        <div className="flex flex-wrap items-start gap-6 pb-24">
          <Tooltip
            abierto={guia}
            onCerrar={() => setGuia(false)}
            icono={<Clock />}
            titulo="Registra tu asistencia"
            texto="Marca tu entrada antes de iniciar la sesión."
            accion={{ etiqueta: "Entendido", onClick: () => setGuia(false) }}
          >
            <span className="inline-flex">
              <Boton onClick={() => setGuia(true)}>Asistencia</Boton>
            </span>
          </Tooltip>
          <Tarjeta
            key={nueva}
            etiqueta="Card nueva"
            resaltada={nueva > 0}
            className="w-[240px] p-4"
          >
            <span className="text-sm font-semibold text-c10-title">
              Card nueva
            </span>
          </Tarjeta>
          <Boton variante="contorno" onClick={() => setNueva((n) => n + 1)}>
            Resaltar card
          </Boton>
        </div>
      </Sub>

      <Modal
        abierto={modal}
        onCerrar={() => setModal(false)}
        titulo="Campos dentro de un modal"
        ancho={560}
      >
        {campos}
      </Modal>
    </div>
  );
}
