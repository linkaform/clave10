"use client";
// ME-11 · Detalle del contrato, pestaña Empleados: la lista de empleados de ME-03 limitada
// a los ligados al contrato, sin columna ni filtro de contratos; detalle en solo lectura y
// botón "Ligar Empleados" con el modal de F0-15. Quitar a alguien del contrato es de ME-05.
// Ficha: lkf-claude, contratistas_me11_contrato_pestanas.md. Diseño: plataforma.dc.html,
// emTab (~2620), efabShow (~3387), clkOpen (~3388), clkVals (~5528) y emplVals (~8151).
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { BotonFlotante } from "@/components/contratistas/ui";
import { ModalLigarEmpleados, useResaltados } from "@/components/contratistas/ligar";
import { EmpleadosLista } from "@/components/contratistas/empleados";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { ligarContratoEmpleado, listEmpleados } from "@/services/contratistas";
import type { Contrato, EmpleadoContratista } from "@/types/contratistas";
import { NO_LIGABLE, filasLigar, perfilesEnContrato, perfilesParaLigar, sinPerfilDelContrato } from "./contratoEmpleados";
import { useEmpleadosContrato, useLadoContrato, useRefrescarContrato } from "./useContrato";

export function ContratoEmpleados() {
  const { contrato } = useContratistasContexto();
  if (!contrato) return null;
  return <Lista c={contrato} />;
}

function Lista({ c }: { c: Contrato }) {
  // Los empleados son del contratista: solo él liga (desde aquí o desde el empleado, ME-05).
  const { somosContratista } = useLadoContrato();
  const puedeLigar = somosContratista && !NO_LIGABLE.includes(c.estatus);
  const refrescar = useRefrescarContrato(c);
  const empleadosQ = useEmpleadosContrato(c);
  // Para el modal: los activos de la empresa propia, con sus otros contratos.
  const disponiblesQ = useQuery({
    queryKey: ["contratistas", "empleados", "activos"],
    queryFn: () => listEmpleados({ estatus: "Activo", limit: 1000 }),
    enabled: puedeLigar,
  });
  const [ligar, setLigar] = useState(false);
  const { resaltados, resaltar } = useResaltados();

  const perfiles = (e: EmpleadoContratista) => perfilesEnContrato(c, e.id).map((p) => p.nombre);

  const propios = useMemo(() => disponiblesQ.data?.items ?? [], [disponiblesQ.data]);
  const filasModal = useMemo(() => filasLigar(c, propios), [c, propios]);

  const alLigar = async (ids: string[]) => {
    const elegidos = propios.filter((e) => ids.includes(e.id));
    const sinPerfil = sinPerfilDelContrato(c, elegidos);
    if (sinPerfil.length) {
      const pide = c.perfiles.map((p) => p.perfil.nombre).join(", ");
      const quien = sinPerfil.length === 1 ? `${sinPerfil[0].nombre} no tiene` : `${sinPerfil.map((e) => e.nombre).join(", ")} no tienen`;
      throw new Error(`${quien} ninguno de los perfiles que pide el contrato (${pide}). Lígalo desde su detalle para elegir el perfil, o quítalo de la selección.`);
    }
    for (const e of elegidos) await ligarContratoEmpleado(e.id, c.id, perfilesParaLigar(c, e));
    await refrescar();
    resaltar(ids);
  };

  return (
    <EmpleadosLista
      clave="contrato-empleados"
      consulta={empleadosQ}
      contrato={c}
      perfilesDe={perfiles}
      perfilesFiltro={c.perfiles.map((p) => p.perfil.nombre)}
      resaltados={resaltados}
      vacio={{
        titulo: "Sin empleados ligados",
        texto: puedeLigar ? "Liga empleados al contrato con el botón Ligar Empleados." : "El contratista todavía no liga empleados a este contrato.",
      }}
    >
      {puedeLigar && (
        <>
          <BotonFlotante etiqueta="Ligar Empleados" icono={<UserPlus />} onClick={() => setLigar(true)} />
          <ModalLigarEmpleados
            abierto={ligar} onCerrar={() => setLigar(false)} objeto={c.objeto} folio={c.folio} empleados={filasModal} onLigar={alLigar}
          />
        </>
      )}
    </EmpleadosLista>
  );
}
