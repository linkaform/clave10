"use client";
// ME-13 · "Alta en catálogo maestro": crea un requerimiento (Documento, sin vencimiento)
// con el texto del cliente y lo liga a la fila del mapeo. Diseño: nuevo-contrato.dc.html,
// mapModalAbierto (~1091). Back: crear_en_catalogo (contratos_sdk.py).
import { useState } from "react";
import { AreaTexto, Campo, Entrada, Modal, Selector, avisar } from "@/components/contratistas/ui";
import { useAlAbrir } from "@/components/contratistas/ligar";
import { crearEnCatalogo } from "@/services/contratistas";
import type { NivelMapeo, Requerimiento } from "@/types/contratistas";
import { NIVELES, codigoSistema } from "./mapeo";

export function ModalAltaCatalogo({
  abierto, origen, nivel, onCerrar, onCreado,
}: {
  abierto: boolean;
  /** Texto del cliente: precarga el nombre canónico. */
  origen: string;
  nivel: NivelMapeo;
  onCerrar: () => void;
  onCreado: (r: Requerimiento) => void;
}) {
  const [nombre, setNombre] = useState("");
  const [codigo, setCodigo] = useState("");
  const [codigoTocado, setCodigoTocado] = useState(false);
  const [niv, setNiv] = useState<NivelMapeo>(nivel);
  const [descripcion, setDescripcion] = useState("");
  const [intento, setIntento] = useState(false);
  const [guardando, setGuardando] = useState(false);

  useAlAbrir(abierto, () => {
    setNombre(origen);
    setCodigo(codigoSistema(origen));
    setCodigoTocado(false);
    setNiv(nivel);
    setDescripcion("");
    setIntento(false);
  });

  const guardar = async () => {
    if (!nombre.trim()) return setIntento(true);
    setGuardando(true);
    try {
      const r = await crearEnCatalogo({ nombre: nombre.trim(), codigo: codigo || undefined, nivel: niv, descripcion: descripcion.trim() || undefined });
      avisar(`Se agregó «${r.nombre}» al catálogo maestro`);
      onCreado(r);
      onCerrar();
    } catch (e) {
      avisar(e instanceof Error && e.message ? e.message : "No se pudo crear el requerimiento", "error");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal
      abierto={abierto}
      onCerrar={() => !guardando && onCerrar()}
      titulo="Alta en catálogo maestro"
      descripcion="El requerimiento se agregará al catálogo global y se vinculará a esta fila."
      onGuardar={guardar}
      etiquetaGuardar="Guardar en Catálogo BD"
      guardando={guardando}
    >
      <Campo etiqueta="Nombre canónico / estandarizado" obligatorio error={intento && !nombre.trim() ? "Escribe el nombre" : undefined}>
        <Entrada
          value={nombre}
          invalido={intento && !nombre.trim()}
          placeholder="Ej. Examen de trabajo en alturas"
          onChange={(e) => {
            setNombre(e.target.value);
            if (!codigoTocado) setCodigo(codigoSistema(e.target.value));
          }}
        />
      </Campo>
      <Campo etiqueta="Código de sistema" ayuda="Mayúsculas, máximo 24 caracteres. Debe ser único.">
        <Entrada
          value={codigo}
          placeholder="EXAM_ALTURAS"
          maxLength={24}
          className="font-mono uppercase"
          onChange={(e) => {
            setCodigoTocado(true);
            setCodigo(codigoSistema(e.target.value, false));
          }}
        />
      </Campo>
      <Campo etiqueta="Nivel de aplicación">
        <Selector opciones={NIVELES.map((n) => ({ valor: n.k, etiqueta: n.etiqueta }))} valor={niv} onCambio={setNiv} etiqueta="Nivel de aplicación" />
      </Campo>
      <Campo etiqueta="Descripción o norma oficial aplicable">
        <AreaTexto value={descripcion} placeholder="Ej. NOM-009-STPS-2011 — Trabajos en altura" onChange={(e) => setDescripcion(e.target.value)} />
      </Campo>
    </Modal>
  );
}
