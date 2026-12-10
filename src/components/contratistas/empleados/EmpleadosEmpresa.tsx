"use client";
// ME-03 · Mi empresa → Empleados: la lista completa (con contratos, selección y descarga),
// "Nuevo Empleado" (alta manual en 2 pasos o carga masiva), editar y eliminar con
// confirmación. "Eliminar" en el back = pasar a Inactivo (no se borra). El detalle con
// pestañas es ME-04 (PanelEmpleado).
// Ficha: lkf-claude, contratistas_me03_empleados.md.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, UserPlus } from "lucide-react";
import { BotonFlotante, ModalConfirmar, avisar } from "@/components/contratistas/ui";
import { useResaltados } from "@/components/contratistas/ligar";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { changeStatusEmpleado, listEmpleados } from "@/services/contratistas";
import type { EmpleadoContratista } from "@/types/contratistas";
import { CargaMasivaEmpleados } from "./CargaMasivaEmpleados";
import { EmpleadosLista } from "./EmpleadosLista";
import { FormularioEmpleado } from "./FormularioEmpleado";
import { ModalNuevoEmpleado } from "./ModalNuevoEmpleado";
import { PanelEmpleado } from "./PanelEmpleado";
import { CLAVE_EMPLEADOS_EMPRESA } from "./empleados";

const CLAVE = CLAVE_EMPLEADOS_EMPRESA;

type Abierto = { m: "elegir" } | { m: "alta" } | { m: "editar"; e: EmpleadoContratista } | { m: "masiva" } | null;

export function EmpleadosEmpresa() {
  const { editable: editableCtx } = useContratistasContexto();
  const qc = useQueryClient();
  const empleadosQ = useQuery({ queryKey: CLAVE, queryFn: () => listEmpleados({ limit: 1000 }) });
  const editable = editableCtx && empleadosQ.data?.editable !== false;
  const empleados = useMemo(() => empleadosQ.data?.items ?? [], [empleadosQ.data]);
  const { resaltados, resaltar } = useResaltados();

  const [abierto, setAbierto] = useState<Abierto>(null);
  const [eliminar, setEliminar] = useState<EmpleadoContratista | null>(null);
  const [eliminando, setEliminando] = useState(false);

  // Las demás listas de empleados (contratos, modales de ligar) también cambian.
  const refrescar = () => qc.invalidateQueries({ queryKey: ["contratistas", "empleados"] });

  const confirmarEliminar = async () => {
    if (!eliminar) return;
    setEliminando(true);
    try {
      await changeStatusEmpleado(eliminar.id, "Inactivo");
      await refrescar();
      avisar("Se eliminó el empleado");
      setEliminar(null);
    } catch (err) {
      avisar(err instanceof Error && err.message ? err.message : "No se pudo eliminar el empleado", "error");
    } finally {
      setEliminando(false);
    }
  };

  const alGuardar = async (e: EmpleadoContratista) => {
    setAbierto(null);
    await refrescar();
    resaltar([e.id]);
  };

  return (
    <EmpleadosLista
      clave="empresa-empleados"
      consulta={empleadosQ}
      seleccion
      resaltados={resaltados}
      onEditar={editable ? (e) => setAbierto({ m: "editar", e }) : undefined}
      onEliminar={editable ? setEliminar : undefined}
      detalle={(abierto, cerrar) => (
        <PanelEmpleado
          abierto={abierto}
          onCerrar={cerrar}
          editable={editable}
          onEditar={editable ? (e) => setAbierto({ m: "editar", e }) : undefined}
          onEliminar={editable ? setEliminar : undefined}
        />
      )}
      vacio={{ titulo: "Sin empleados", texto: editable ? "Da de alta a tus empleados con el botón Nuevo Empleado." : "Esta empresa todavía no tiene empleados." }}
    >
      {editable && (
        <>
          <BotonFlotante etiqueta="Nuevo Empleado" icono={<UserPlus />} onClick={() => setAbierto({ m: "elegir" })} />
          <ModalNuevoEmpleado
            abierto={abierto?.m === "elegir"}
            onCerrar={() => setAbierto(null)}
            onManual={() => setAbierto({ m: "alta" })}
            onMasiva={() => setAbierto({ m: "masiva" })}
          />
          {(abierto?.m === "alta" || abierto?.m === "editar") && (
            <FormularioEmpleado
              key={abierto.m === "editar" ? abierto.e.id : "alta"}
              empleado={abierto.m === "editar" ? abierto.e : undefined}
              empleados={empleados}
              onCerrar={() => setAbierto(null)}
              onGuardado={alGuardar}
            />
          )}
          {abierto?.m === "masiva" && (
            <CargaMasivaEmpleados
              onCerrar={() => setAbierto(null)}
              onCargados={async (r) => {
                setAbierto(null);
                await refrescar();
                resaltar(r.creados.map((c) => c.id));
              }}
            />
          )}
        </>
      )}

      <ModalConfirmar
        abierto={!!eliminar}
        onCancelar={() => !eliminando && setEliminar(null)}
        onConfirmar={confirmarEliminar}
        titulo="¿Eliminar empleado?"
        descripcion="Pasará a Inactivo: deja de contar como activo en Mi empresa, pero su expediente se conserva."
        etiqueta="Eliminar"
        peligro
        icono={<Trash2 />}
        cargando={eliminando}
        elemento={eliminar && eliminar.nombre + (eliminar.perfiles.length ? ` · ${eliminar.perfiles.map((p) => p.nombre).join(", ")}` : "")}
      />
    </EmpleadosLista>
  );
}
