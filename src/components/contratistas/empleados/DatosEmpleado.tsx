"use client";
// ME-03 · Alta manual, paso 2 (y edición): datos generales. Nombre, cuenta (apagada =
// "Sin cuenta"; encendida = elegir un usuario existente o crear uno nombre.apellido con
// correo y teléfono), perfiles, centro de trabajo, RFC, CURP y NSS. Lo que llenó la IA
// lleva la marca "IA". Diseño: plataforma.dc.html, emfS2 (~4263–4300).
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Info, Mail, Phone, Plus, Search, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Campo, ChipTipo, Consejo, Entrada, Etiqueta, Interruptor, Selector } from "@/components/contratistas/ui";
import type { Ref } from "@/types/contratistas";
import {
  LARGO_CURP, LARGO_NSS, LARGO_RFC, USERNAME, sugerenciasUsuario, type CampoForm, type CampoIA, type FormEmpleado, type UsuarioCuenta,
} from "./altaEmpleado";

/** Marca "IA" junto a la etiqueta, con el documento de origen en el tooltip. */
export const MarcaIA = ({ de }: { de?: string }) =>
  de ? (
    <span title={`Extraído con IA de ${de}`} className="ml-1.5 inline-flex h-[18px] items-center gap-1 rounded-full bg-c10-acc-l px-[7px] text-[10px] font-semibold normal-case tracking-normal text-c10-acc-h [&_svg]:size-2.5">
      <Sparkles />IA
    </span>
  ) : null;

const conIA = (texto: string, de?: string): ReactNode => <span className="inline-flex items-center">{texto}<MarcaIA de={de} /></span>;

export interface DatosEmpleadoProps {
  f: FormEmpleado;
  cambiar: (p: Partial<FormEmpleado>) => void;
  errores: Partial<Record<CampoForm, string>>;
  /** Errores visibles: los campos tocados, o todos después de intentar guardar. */
  ver: (k: CampoForm) => boolean;
  tocar: (k: CampoForm) => void;
  perfiles: Ref[];
  centros: Ref[];
  usuarios: UsuarioCuenta[];
  /** Usernames ligados a otros empleados: no se ofrecen. */
  ocupados: Set<string>;
  cargandoCatalogos?: boolean;
}

export function DatosEmpleado({ f, cambiar, errores, ver, tocar, perfiles, centros, usuarios, ocupados, cargandoCatalogos }: DatosEmpleadoProps) {
  const err = (k: CampoForm) => (ver(k) ? errores[k] : undefined);
  // Si la IA llenó el campo y la persona lo cambia, ya no es dato de la IA.
  const editarIA = (k: CampoIA, valor: string) => cambiar({ [k]: valor, ia: { ...f.ia, [k]: undefined } });
  const disponibles = perfiles.filter((p) => !f.perfiles.includes(p.id));
  const algunaIA = Object.values(f.ia).some(Boolean);

  return (
    <div className="flex flex-col gap-5">
      <Campo etiqueta={conIA("Nombre completo", f.ia.nombre)} obligatorio error={err("nombre")}>
        <Entrada
          value={f.nombre}
          onChange={(e) => editarIA("nombre", e.target.value)}
          onBlur={() => tocar("nombre")}
          placeholder="Ej. Ana Karol Gómez López"
          autoComplete="off"
        />
      </Campo>

      <CuentaEmpleado f={f} cambiar={cambiar} err={err} tocar={tocar} usuarios={usuarios} ocupados={ocupados} />

      <Campo etiqueta="Perfiles">
        <Selector
          opciones={disponibles.map((p) => ({ valor: p.id, etiqueta: p.nombre }))}
          valor={null}
          onCambio={(id) => cambiar({ perfiles: [...f.perfiles, id] })}
          placeholder={cargandoCatalogos ? "Cargando perfiles…" : f.perfiles.length ? "Agregar otro perfil" : "Selecciona uno o más perfiles"}
          deshabilitado={!disponibles.length}
          etiqueta="Perfiles"
        />
        {!!f.perfiles.length && (
          <div className="flex flex-wrap gap-1.5">
            {f.perfiles.map((id) => {
              const p = perfiles.find((x) => x.id === id);
              return (
                <ChipTipo key={id}>
                  <span className="inline-flex items-center gap-1">
                    {p?.nombre ?? id}
                    <button
                      type="button"
                      title="Quitar"
                      aria-label={`Quitar ${p?.nombre ?? "perfil"}`}
                      onClick={() => cambiar({ perfiles: f.perfiles.filter((x) => x !== id) })}
                      className="-mr-1 flex size-4 items-center justify-center rounded-full transition-colors hover:bg-black/10 [&_svg]:size-3"
                    >
                      <X />
                    </button>
                  </span>
                </ChipTipo>
              );
            })}
          </div>
        )}
      </Campo>

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Centro de trabajo" obligatorio error={err("centro")}>
          <Selector
            opciones={centros.map((c) => ({ valor: c.id, etiqueta: c.nombre }))}
            valor={f.centro}
            onCambio={(centro) => { cambiar({ centro }); tocar("centro"); }}
            placeholder={cargandoCatalogos ? "Cargando centros…" : "Selecciona un centro"}
            invalido={!!err("centro")}
            etiqueta="Centro de trabajo"
          />
        </Campo>
        <Campo etiqueta={conIA("RFC", f.ia.rfc)} obligatorio error={err("rfc")}>
          <Entrada
            value={f.rfc}
            onChange={(e) => editarIA("rfc", e.target.value.toUpperCase().replace(/[^A-ZÑ&0-9]/g, "").slice(0, LARGO_RFC))}
            onBlur={() => tocar("rfc")}
            placeholder={`${LARGO_RFC} caracteres`}
            className="uppercase tabular-nums"
            autoComplete="off"
          />
        </Campo>
        <Campo etiqueta={conIA("CURP", f.ia.curp)} obligatorio error={err("curp")}>
          <Entrada
            value={f.curp}
            onChange={(e) => editarIA("curp", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, LARGO_CURP))}
            onBlur={() => tocar("curp")}
            placeholder={`${LARGO_CURP} caracteres`}
            className="uppercase tabular-nums"
            autoComplete="off"
          />
        </Campo>
        <Campo etiqueta={conIA("NSS", f.ia.nss)} error={err("nss")}>
          <Entrada
            value={f.nss}
            onChange={(e) => editarIA("nss", e.target.value.replace(/\D/g, "").slice(0, LARGO_NSS))}
            onBlur={() => tocar("nss")}
            inputMode="numeric"
            placeholder={`${LARGO_NSS} dígitos`}
            className="tabular-nums"
            autoComplete="off"
          />
        </Campo>
      </div>

      {algunaIA && <Consejo>Los campos marcados con IA se completaron con los documentos cargados. Revísalos antes de continuar.</Consejo>}
    </div>
  );
}

/**
 * Cuenta de Clave 10: interruptor; encendido, un buscador que ofrece los usuarios de
 * Configuración › Usuarios (sin los ya ligados a otro empleado) o crear uno nuevo.
 */
function CuentaEmpleado({
  f, cambiar, err, tocar, usuarios, ocupados,
}: {
  f: FormEmpleado;
  cambiar: (p: Partial<FormEmpleado>) => void;
  err: (k: CampoForm) => string | undefined;
  tocar: (k: CampoForm) => void;
  usuarios: UsuarioCuenta[];
  ocupados: Set<string>;
}) {
  const [abierto, setAbierto] = useState(false);
  const [sugerido, setSugerido] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const existentes = useMemo(() => new Set(usuarios.map((u) => u.username)), [usuarios]);
  const sugerencias = useMemo(() => sugerenciasUsuario(f.nombre, new Set([...existentes, ...ocupados])), [f.nombre, existentes, ocupados]);

  const texto = f.username.trim().toLowerCase();
  const libres = usuarios.filter((u) => !ocupados.has(u.username));
  const opciones = libres
    .filter((u) => !texto || u.username.includes(texto) || u.nombre.toLowerCase().includes(texto))
    .slice(0, 8);
  const puedeCrear = !!texto && USERNAME.test(texto) && !existentes.has(texto) && !ocupados.has(texto);
  const existente = f.usuarioId != null;

  const encender = (on: boolean) => {
    if (!on) return cambiar({ conCuenta: false });
    // Al encender se propone nombre.apellido si todavía no hay usuario.
    if (!f.username && sugerencias[0]) {
      setSugerido(true);
      cambiar({ conCuenta: true, username: sugerencias[0], usuarioId: null });
    } else cambiar({ conCuenta: true });
  };
  const elegir = (u: UsuarioCuenta) => {
    setSugerido(false);
    setAbierto(false);
    cambiar({ username: u.username, usuarioId: u.id });
    tocar("username");
  };
  const crear = (u: string) => {
    setSugerido(false);
    setAbierto(false);
    cambiar({ username: u, usuarioId: null });
    tocar("username");
  };

  const insignia = existente ? "Usuario existente" : sugerido ? "Sugerido · Nuevo" : puedeCrear ? "Nuevo · Disponible" : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-[18px] items-center justify-between gap-3">
        <Etiqueta>Username</Etiqueta>
        <Interruptor valor={f.conCuenta} onCambio={encender} etiqueta="Cuenta de Clave 10" />
      </div>

      {!f.conCuenta ? (
        <p className="m-0 flex items-start gap-2 rounded-lg bg-c10-panel px-3 py-2.5 text-[13px] leading-snug text-c10-secondary [&_svg]:mt-px [&_svg]:size-4 [&_svg]:shrink-0">
          <Info />Sin cuenta. El empleado podrá asignarse a contratos y otras acciones, pero no iniciará sesión en Clave 10.
        </p>
      ) : (
        <>
          <div ref={caja} className="relative">
            <Entrada
              role="combobox"
              aria-expanded={abierto}
              aria-autocomplete="list"
              aria-label="Buscar o crear username"
              value={f.username}
              onChange={(e) => {
                setSugerido(false);
                setAbierto(true);
                cambiar({ username: e.target.value.toLowerCase().replace(/\s/g, ""), usuarioId: null });
              }}
              onFocus={() => setAbierto(true)}
              onBlur={(e) => {
                if (!caja.current?.contains(e.relatedTarget as Node)) {
                  setAbierto(false);
                  tocar("username");
                }
              }}
              onKeyDown={(e) => e.key === "Escape" && setAbierto(false)}
              invalido={!!err("username")}
              placeholder="Buscar o crear username"
              autoComplete="off"
              className={cn("pr-9", insignia && "pr-[150px]")}
            />
            <span className="pointer-events-none absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-2">
              {insignia && (
                <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", existente ? "bg-c10-acc-l text-c10-acc-h" : "bg-green-100 text-green-700")}>{insignia}</span>
              )}
              <Search className="size-4 text-c10-faint" />
            </span>
            {abierto && (
              <div role="listbox" className="absolute inset-x-0 top-[calc(100%+6px)] z-10 flex max-h-60 flex-col overflow-y-auto rounded-xl bg-c10-surface p-1.5 shadow-[0_0_0_1px_var(--c10-line),0_12px_28px_rgba(15,23,42,.12)]">
                {puedeCrear && (
                  <button type="button" role="option" aria-selected={false} onMouseDown={(e) => { e.preventDefault(); crear(texto); }} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-c10-acc-s [&_svg]:size-4">
                    <Plus className="text-c10-acc" />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-semibold text-c10-title">Crear {texto}</span>
                      <span className="text-xs text-c10-meta">Nuevo usuario</span>
                    </span>
                  </button>
                )}
                {opciones.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    role="option"
                    aria-selected={f.usuarioId === u.id}
                    onMouseDown={(e) => { e.preventDefault(); elegir(u); }}
                    className={cn("flex flex-col rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-c10-acc-s", f.usuarioId === u.id && "bg-c10-acc-s")}
                  >
                    <span className="truncate text-sm font-semibold text-c10-title">{u.username}</span>
                    <span className="truncate text-xs text-c10-meta">{u.nombre}</span>
                  </button>
                ))}
                {!opciones.length && !puedeCrear && <span className="px-2.5 py-2 text-sm text-c10-meta">No hay usuarios disponibles con ese texto.</span>}
              </div>
            )}
          </div>
          {err("username") ? (
            <span className="text-xs text-red-600">{err("username")}</span>
          ) : (
            <span className="text-xs leading-snug text-c10-meta">
              {existente ? "El empleado se vinculará a este usuario de Configuración › Usuarios." : "Puedes cambiarlo o elegir un usuario existente."}
            </span>
          )}
          {!existente && !abierto && sugerencias.filter((u) => u !== f.username).length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-c10-meta">Otras opciones:</span>
              {sugerencias.filter((u) => u !== f.username).slice(0, 2).map((u) => (
                <button key={u} type="button" onClick={() => crear(u)} className="h-[26px] rounded-full bg-c10-sunken px-2.5 text-xs font-medium text-c10-label transition-colors hover:bg-c10-acc-l hover:text-c10-acc-h">
                  {u}
                </button>
              ))}
            </div>
          )}

          {!existente && !!f.username && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo etiqueta="Correo electrónico" obligatorio error={err("email")}>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-c10-faint" />
                    <Entrada
                      type="email"
                      value={f.email}
                      onChange={(e) => cambiar({ email: e.target.value.replace(/\s/g, "").toLowerCase() })}
                      onBlur={() => tocar("email")}
                      placeholder="nombre@empresa.com"
                      autoComplete="off"
                      className="pl-9"
                    />
                  </div>
                </Campo>
                <Campo etiqueta="Teléfono" obligatorio error={err("telefono")}>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-c10-faint" />
                    <Entrada
                      type="tel"
                      inputMode="tel"
                      value={f.telefono}
                      onChange={(e) => cambiar({ telefono: e.target.value.replace(/\D/g, "").slice(0, 10) })}
                      onBlur={() => tocar("telefono")}
                      placeholder="81 1234 5678"
                      className="pl-9 tabular-nums"
                    />
                  </div>
                </Campo>
              </div>
              <Consejo>Enviaremos un mensaje de confirmación al correo electrónico que registres.</Consejo>
            </>
          )}
        </>
      )}
    </div>
  );
}
