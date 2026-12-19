"use client";
// CF-02 · Alta / edición de un servicio, perfil o equipo: nombre, tipo (Equipos), categoría
// (Servicios y Equipos; la de Equipos depende del tipo), descripción y requerimientos.
// Diseño: plataforma.dc.html, svEdOpen (~2303–2323) y svEd en svVals (~7708–7767). Medidas de
// Inicio.dc.html (~2444, svEW): 720×860; el diseño solo lo abre a 1040 en el modo de columnas,
// que hoy no usa (siempre "tbl").
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { AreaTexto, Campo, Entrada, Modal, Selector, avisar } from "@/components/contratistas/ui";
import { ListaRequerimientos, type RequerimientoLigar } from "@/components/contratistas/ligar";
import { textoVigencia } from "@/components/contratistas/requerimientos/requerimientos";
import { saveRecurso } from "@/services/contratistas";
import type { ClaseEquipo, RecursoContrato, Requerimiento, TipoRecurso } from "@/types/contratistas";
import { iconoCategoria, iconoClase } from "./piezas";
import {
  CATEGORIAS_EQUIPO, CATEGORIAS_SERVICIO, CLASES_EQUIPO, CONFIG_RECURSO, erroresRecurso, recursoEditor, recursoInput,
  requerimientosPermitidos, type RecursoEd,
} from "./recursos";

export function EditorRecurso({
  tipo, recurso, requerimientos, onCerrar, onGuardado,
}: {
  tipo: TipoRecurso;
  recurso?: RecursoContrato;
  /** Catálogo activo de requerimientos (CF-01). */
  requerimientos: Requerimiento[];
  onCerrar: () => void;
  onGuardado: (r: RecursoContrato) => void;
}) {
  const c = CONFIG_RECURSO[tipo];
  const [e, setE] = useState<RecursoEd>(() => recursoEditor(recurso));
  const [intento, setIntento] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const poner = (p: Partial<RecursoEd>) => setE((x) => ({ ...x, ...p }));

  // Perfil solo Persona; Equipo solo Equipo; Servicio todos.
  const permitidos = useMemo(() => requerimientosPermitidos(tipo, requerimientos), [tipo, requerimientos]);
  const opciones = useMemo<RequerimientoLigar[]>(
    () => permitidos.map((r) => ({ id: r.id, nombre: r.nombre, vigencia: textoVigencia(r), ambito: r.ambito, tipo: r.tipo })),
    [permitidos],
  );
  // Al editar, lo ligado que ya no está en el catálogo activo (inactivo o de otro ámbito) no se ofrece ni se manda.
  const validos = e.requerimientos.filter((id) => permitidos.some((r) => r.id === id));
  const errores = intento ? erroresRecurso(tipo, { ...e, requerimientos: validos }) : {};

  const categorias = tipo === "Equipo" ? (e.clase ? CATEGORIAS_EQUIPO[e.clase] ?? [] : []) : CATEGORIAS_SERVICIO;
  // Una categoría que no está en el catálogo del diseño (dato viejo) se conserva como opción.
  const opcionesCat = [...categorias, ...(e.categoria && !categorias.includes(e.categoria) ? [e.categoria] : [])].map((x) => {
    const Icono = iconoCategoria(x);
    return { valor: x, etiqueta: x, icono: <Icono /> };
  });

  const guardar = async () => {
    setIntento(true);
    const datos = { ...e, requerimientos: validos };
    if (Object.keys(erroresRecurso(tipo, datos)).length) return;
    setGuardando(true);
    try {
      const r = await saveRecurso(recursoInput(tipo, datos, recurso?.estatus ?? "Activo"), recurso?.id);
      avisar(recurso ? "Se guardaron los cambios" : `Se creó el ${c.sustantivo}`);
      onGuardado(r);
      onCerrar();
    } catch (err) {
      avisar(err instanceof Error && err.message ? err.message : `No se pudo guardar el ${c.sustantivo}`, "error");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal
      abierto onCerrar={() => !guardando && onCerrar()} ancho={720} alto={860}
      titulo={`${recurso ? "Editar" : "Nuevo"} ${c.sustantivo}`}
      onGuardar={guardar} guardando={guardando}
      etiquetaGuardar={recurso ? "Guardar Cambios" : `Crear ${c.etiqueta}`}
    >
      <Campo etiqueta={c.etiqueta} obligatorio error={errores.nombre}>
        <Entrada
          value={e.nombre} onChange={(ev) => poner({ nombre: ev.target.value })} placeholder={c.phNombre}
          invalido={!!errores.nombre} maxLength={160}
        />
      </Campo>

      {(c.conTipo || c.conCategoria) && (
        <div className={cn("grid gap-4", c.conTipo && "min-[640px]:grid-cols-[auto_1fr]")}>
          {c.conTipo && (
            <Campo etiqueta="Tipo" obligatorio error={errores.clase}>
              <SelectorClase valor={e.clase} invalido={!!errores.clase} onCambio={(clase) => clase !== e.clase && poner({ clase, categoria: "" })} />
            </Campo>
          )}
          {c.conCategoria && (
            <Campo etiqueta="Categoría" obligatorio error={errores.categoria}>
              <Selector
                opciones={opcionesCat} valor={e.categoria || null} onCambio={(categoria) => poner({ categoria })}
                placeholder={tipo === "Equipo" && !e.clase ? "Primero selecciona el tipo" : "Selecciona la categoría"}
                deshabilitado={tipo === "Equipo" && !e.clase} invalido={!!errores.categoria} etiqueta="Categoría"
              />
            </Campo>
          )}
        </div>
      )}

      <Campo etiqueta={c.etiquetaDesc}>
        <AreaTexto value={e.descripcion} onChange={(ev) => poner({ descripcion: ev.target.value })} placeholder={c.phDesc} rows={2} />
      </Campo>

      <ListaRequerimientos
        requerimientos={opciones}
        valor={validos}
        onCambio={(requerimientos) => poner({ requerimientos })}
        error={errores.requerimientos}
        // En perfiles y equipos todos son del mismo ámbito: se agrupan por tipo.
        conAmbito={!c.ambito}
        agruparPor={c.ambito ? "tipo" : "ambito"}
      />
    </Modal>
  );
}

/** Equipo / Vehículo como botones segmentados (svETps). */
function SelectorClase({ valor, onCambio, invalido }: { valor: ClaseEquipo | null; onCambio: (c: ClaseEquipo) => void; invalido?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Tipo" className={cn("flex h-10 overflow-hidden rounded-lg", invalido ? "ring-1 ring-red-600" : "ring-1 ring-c10-line")}>
      {CLASES_EQUIPO.map((x, i) => {
        const on = x === valor;
        const Icono = iconoClase(x);
        return (
          <button
            key={x} type="button" role="radio" aria-checked={on} onClick={() => onCambio(x)}
            className={cn(
              "inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap px-4 text-sm outline-none transition-colors duration-150",
              "focus-visible:shadow-[inset_0_0_0_2px_var(--c10-acc)] [&_svg]:size-4",
              i > 0 && "border-l border-c10-line",
              on ? "bg-c10-acc font-semibold text-white" : "bg-c10-surface font-medium text-c10-secondary hover:text-c10-acc",
            )}
          >
            <Icono aria-hidden />
            {x}
          </button>
        );
      })}
    </div>
  );
}
