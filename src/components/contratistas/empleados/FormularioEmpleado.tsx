"use client";
// ME-03 · Modal "Nuevo empleado" (2 pasos: Documentos y Datos generales) y "Editar
// empleado" (el mismo formulario, sin pasos). Al crear: toast "Se creó el empleado";
// los documentos cargados en el paso 1 se guardan como documentos del empleado.
// Diseño: plataforma.dc.html, emfOpen (~4214–4309) y emplVals (~8375–8471).
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Boton, Modal, avisar } from "@/components/contratistas/ui";
import { Pasos } from "@/components/contratistas/ligar";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { getUsersSdk } from "@/lib/users-sdk";
import { createEmpleado, listCentrosTrabajo, listRecursos, updateEmpleado, uploadDocumento } from "@/services/contratistas";
import type { EmpleadoContratista } from "@/types/contratistas";
import {
  FORM_VACIO, cambiosEmpleado, empleadoInput, erroresForm, etiquetaTipo, formDe, type CampoForm, type CampoIA, type FormEmpleado,
  type UsuarioCuenta,
} from "./altaEmpleado";
import { DatosEmpleado } from "./DatosEmpleado";
import { DocumentosAlta, useDocumentosAlta } from "./DocumentosAlta";

const PASOS = ["Documentos", "Datos generales"];

/** Usuarios de Configuración › Usuarios con cuenta creada (los que se pueden ligar). */
async function usuariosCuenta(): Promise<UsuarioCuenta[]> {
  const res = await getUsersSdk({ statuses: [], names: [], usernames: [], emails: [] }, 1000, 0);
  const filas: { user_id: number | null; username: string; name: string }[] = res?.response?.data?.records ?? [];
  return filas.filter((u) => u.user_id != null && u.username).map((u) => ({ id: u.user_id as number, username: u.username, nombre: u.name }));
}

export function FormularioEmpleado({
  empleado, empleados, onCerrar, onGuardado,
}: {
  /** Editar; sin él es alta. */
  empleado?: EmpleadoContratista;
  /** Los demás empleados: CURP única y usuarios ya ligados. */
  empleados: EmpleadoContratista[];
  onCerrar: () => void;
  onGuardado: (e: EmpleadoContratista) => void;
}) {
  const esNuevo = !empleado;
  const { empresa } = useContratistasContexto();
  const [paso, setPaso] = useState(esNuevo ? 1 : 2);
  const [f, setF] = useState<FormEmpleado>(() => (empleado ? formDe(empleado) : FORM_VACIO));
  const [tocados, setTocados] = useState<Set<CampoForm>>(() => new Set());
  const [intento, setIntento] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const cambiar = (p: Partial<FormEmpleado>) => setF((s) => ({ ...s, ...p }));

  // Lo que la IA lee llena los campos vacíos o los que ya había llenado la IA.
  const docs = useDocumentosAlta((tipo, datos) =>
    setF((s) => {
      const n = { ...s, ia: { ...s.ia } };
      (Object.keys(datos) as CampoIA[]).forEach((k) => {
        const v = (k === "nombre" ? datos[k] : datos[k]?.toUpperCase())?.trim();
        if (v && (!s[k] || s.ia[k])) {
          n[k] = v;
          n.ia[k] = etiquetaTipo(tipo);
        }
      });
      return n;
    }),
  );

  const perfilesQ = useQuery({
    queryKey: ["contratistas", "recursos", "Perfil", "activos"],
    queryFn: () => listRecursos("Perfil", { estatus: "Activo", limit: 200 }),
  });
  const centrosQ = useQuery({ queryKey: ["contratistas", "centros-trabajo"], queryFn: listCentrosTrabajo });
  const usuariosQ = useQuery({ queryKey: ["contratistas", "usuarios-cuenta"], queryFn: usuariosCuenta, retry: false });

  const perfiles = useMemo(() => (perfilesQ.data?.items ?? []).map((p) => ({ id: p.id, nombre: p.nombre })), [perfilesQ.data]);
  const centros = centrosQ.data ?? [];
  const usuarios = usuariosQ.data ?? [];
  const otros = useMemo(() => empleados.filter((e) => e.id !== empleado?.id), [empleados, empleado?.id]);
  const ocupados = useMemo(() => new Set(otros.map((e) => e.usuario?.username).filter(Boolean) as string[]), [otros]);
  const curps = useMemo(() => new Set(otros.map((e) => e.curp)), [otros]);
  const errores = erroresForm(f, { usuarios, ocupados, curps });
  const valido = !Object.keys(errores).length;

  const cerrar = () => !guardando && onCerrar();

  const guardar = async () => {
    setIntento(true);
    if (!valido) return avisar("Revisa los campos marcados", "error");
    setGuardando(true);
    try {
      if (empleado) {
        const cambios = cambiosEmpleado(empleado, f, centros);
        const e = Object.keys(cambios).length ? await updateEmpleado(empleado.id, cambios) : empleado;
        avisar("Se guardaron los cambios");
        onGuardado(e);
        return;
      }
      const e = await createEmpleado(empleadoInput(f, centros));
      // Los documentos del paso 1 quedan en su expediente; si alguno falla, el empleado ya existe.
      const cargados = docs.docs.filter((d) => d.estado === "listo" && d.archivo);
      let fallidos = 0;
      if (empresa) {
        for (const d of cargados) {
          try {
            await uploadDocumento({
              nombre: etiquetaTipo(d.tipo),
              dueno: { tipo: "Persona", empresa_id: empresa.id, empleado_id: e.id },
              archivo: d.archivo!,
              lectura_ia: d.sinDatos ? undefined : { tipo: d.tipo, datos: d.datos },
            });
          } catch {
            fallidos++;
          }
        }
      }
      avisar("Se creó el empleado");
      if (fallidos) avisar(fallidos === 1 ? "No se pudo guardar 1 documento: súbelo desde su detalle" : `No se pudieron guardar ${fallidos} documentos: súbelos desde su detalle`, "error");
      onGuardado(e);
    } catch (err) {
      avisar(err instanceof Error && err.message ? err.message : esNuevo ? "No se pudo crear el empleado" : "No se pudieron guardar los cambios", "error");
    } finally {
      setGuardando(false);
    }
  };

  const cargados = docs.docs.filter((d) => d.estado === "listo").length;
  const pie =
    paso === 1 ? (
      <>
        <Boton variante="cancelar" onClick={cerrar} flex>Cancelar</Boton>
        <Boton onClick={() => setPaso(2)} disabled={docs.ocupado} flex>
          {cargados || docs.ocupado ? "Siguiente" : "Omitir"}
        </Boton>
      </>
    ) : (
      <>
        <Boton variante="cancelar" onClick={() => (esNuevo ? setPaso(1) : cerrar())} disabled={guardando} flex>
          {esNuevo ? "Atrás" : "Cancelar"}
        </Boton>
        <Boton onClick={guardar} disabled={guardando} flex icono={guardando ? <Loader2 className="animate-spin" /> : undefined}>
          {esNuevo ? "Crear Empleado" : "Guardar Cambios"}
        </Boton>
      </>
    );

  return (
    <Modal
      abierto
      onCerrar={cerrar}
      ancho={640}
      titulo={esNuevo ? "Nuevo empleado" : "Editar empleado"}
      descripcion={paso === 1 ? "Documentos del empleado" : "Datos generales"}
      cabecera={esNuevo ? <Pasos pasos={PASOS} actual={paso} /> : undefined}
      pie={pie}
    >
      {paso === 1 ? (
        <DocumentosAlta api={docs} />
      ) : (
        <div className="flex flex-col gap-4">
          {docs.alertas.map((a) => (
            <p key={a} role="alert" className="m-0 rounded-lg bg-amber-50 px-3 py-2.5 text-[13px] text-amber-800 shadow-[inset_0_0_0_1px_theme(colors.amber.200)]">{a}</p>
          ))}
          <DatosEmpleado
            f={f}
            cambiar={cambiar}
            errores={errores}
            ver={(k) => intento || tocados.has(k)}
            tocar={(k) => setTocados((t) => (t.has(k) ? t : new Set(t).add(k)))}
            perfiles={perfiles}
            centros={centros}
            usuarios={usuarios}
            ocupados={ocupados}
            cargandoCatalogos={perfilesQ.isLoading || centrosQ.isLoading}
          />
        </div>
      )}
    </Modal>
  );
}
