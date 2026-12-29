"use client";

// Registro facial de empleados desde un usuario de kiosko (ej. kiosko.monterrey).
// Siempre hay dos personas: quien registra (opera la pantalla) y el empleado.
// Se elige al empleado y se toman 5 capturas (al iniciar se guarda consent_at)
// guiadas; quien registra presiona "Capturar" (o la barra espaciadora) cuando
// el empleado ya está en la posición que pide la indicación.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, CheckCircle2, ChevronsLeft, ChevronsRight, ChevronsUp, CircleAlert, Info, Loader2, Search, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmModal } from "@/components/confirm-modal";
import { faceEmployees, faceEnroll, faceForget, type FaceEmployee } from "@/lib/face-checkin";
import { useCamera } from "./use-camera";
import { activarSonido, sonar } from "./kiosko-sonido";
import { useFillHeight } from "./use-fill-height";
import { BTN_CANCELAR, BTN_PELIGRO, BTN_PRIMARIO, Chip, TARJETA } from "./piezas";

// Lo que tiene que quitarse o acomodar el empleado antes de las capturas.
// Se muestra en lugar de la cámara hasta que empieza el registro.
const PREP = [
  "Quítate los lentes",
  "Quítate gorra, sombrero o casco",
  "Quítate cubrebocas o bufanda",
  "Cabello sin tapar ojos ni frente",
  "Luz de frente",
];

// Indicación para el empleado (se ve grande sobre la cámara).
type Turn = "frente" | "izquierda" | "derecha" | "arriba";
// Las capturas un poco giradas ayudan a reconocer a quien llega de lado a la caseta.
// "izquierda/derecha" son las del empleado: el video está en espejo, así que su
// izquierda también se ve a la izquierda de la pantalla.
const STEPS: { text: string; turn: Turn }[] = [
  { text: "Mira de frente a la cámara", turn: "frente" },
  { text: "Gira un poco la cabeza a tu izquierda", turn: "izquierda" },
  { text: "Gira un poco la cabeza a tu derecha", turn: "derecha" },
  { text: "Sube un poco la barbilla", turn: "arriba" },
  { text: "Mira de frente otra vez", turn: "frente" },
];

type Phase = "idle" | "running" | "done";

type Filtro = "todos" | "sin" | "incompleto" | "registrado";
const FILTROS: [Filtro, string][] = [["todos", "Todos"], ["sin", "Sin rostro"], ["incompleto", "Incompleto"], ["registrado", "Registrado"]];
const estadoDe = (e: FaceEmployee): Exclude<Filtro, "todos"> =>
  e.captures >= STEPS.length ? "registrado" : e.captures > 0 ? "incompleto" : "sin";

function fecha(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
}

/** Óvalo guía; en las capturas de lado se inclina hacia donde gira y lleva flechas. */
function GuiaGiro({ turn }: { turn: Turn }) {
  const skew =
    turn === "izquierda" ? "translateX(-58%) scaleX(0.85)" : turn === "derecha" ? "translateX(-42%) scaleX(0.85)" : "translateX(-50%)";
  const lift = turn === "arriba" ? "translateY(-56%)" : "translateY(-50%)";
  const arrow = "h-16 w-16 text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)] animate-pulse";
  return (
    <div className="pointer-events-none absolute inset-0">
      <div
        className="absolute left-1/2 top-1/2 h-[70%] aspect-[3/4] rounded-[50%] border-4 border-white transition-transform duration-300"
        style={{ transform: `${skew} ${lift}` }}
      />
      {turn === "izquierda" && (
        <ChevronsLeft className={`${arrow} absolute left-[8%] top-1/2 -translate-y-1/2`} />
      )}
      {turn === "derecha" && (
        <ChevronsRight className={`${arrow} absolute right-[8%] top-1/2 -translate-y-1/2`} />
      )}
      {turn === "arriba" && <ChevronsUp className={`${arrow} absolute left-1/2 top-[6%] -translate-x-1/2`} />}
      {turn !== "frente" && (
        <div className="absolute inset-x-0 bottom-14 text-center">
          <span className="rounded-full bg-black/60 px-3 py-1 text-sm text-white">Solo un poco, sin salirse del óvalo</span>
        </div>
      )}
    </div>
  );
}

export function RegistroRostro() {
  const [phase, setPhase] = useState<Phase>("idle");
  // La cámara solo se enciende al iniciar el registro.
  const { videoRef, grab, error: camError, ready } = useCamera(phase === "running");
  const [employees, setEmployees] = useState<FaceEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [query, setQuery] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Ya tenía rostro y se va a registrar otra vez: pasa a la preparación.
  const [reemplazar, setReemplazar] = useState(false);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  const [borrando, setBorrando] = useState(false);

  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(false);
  const [msg, setMsg] = useState("");
  const [msgIsError, setMsgIsError] = useState(false);
  const { ref: fillRef, height: fillHeight } = useFillHeight<HTMLDivElement>();
  const firstRef = useRef(true); // la primera captura buena borra el registro anterior

  const load = useCallback(async () => {
    try {
      const r = await faceEmployees();
      setEmployees(r.employees);
      setListError("");
    } catch (e) {
      setListError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const selected = employees.find((e) => e.employee_id === selectedId) ?? null;
  const encontrados = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? employees.filter((e) => e.name.toLowerCase().includes(q)) : employees;
  }, [employees, query]);
  const filtered = filtro === "todos" ? encontrados : encontrados.filter((e) => estadoDe(e) === filtro);
  // Con homónimos se muestra el puesto, para no registrar el rostro en otra persona.
  const repetidos = useMemo(() => {
    const n = new Map<string, number>();
    employees.forEach((e) => n.set(e.name, (n.get(e.name) ?? 0) + 1));
    return n;
  }, [employees]);
  const cuantos = (f: Filtro) => (f === "todos" ? employees.length : employees.filter((e) => estadoDe(e) === f).length);

  const reset = () => {
    setPhase("idle");
    setReemplazar(false);
    setStep(0);
    setBusy(false);
    setMsg("");
  };

  const choose = (id: string) => {
    if (busy) return;
    reset();
    setSelectedId(id);
  };

  const start = () => {
    if (!selected) return;
    activarSonido(); // el navegador solo deja sonar después de un toque
    firstRef.current = true;
    setStep(0);
    setMsg("");
    setPhase("running");
  };

  const capture = useCallback(async () => {
    if (!selected || phase !== "running" || busy || !ready) return;
    const img = grab();
    setFlash(true);
    setTimeout(() => setFlash(false), 150);
    setBusy(true);
    try {
      if (!img) throw new Error("La cámara no está lista");
      await faceEnroll(img, selected.employee_id, firstRef.current);
      firstRef.current = false;
      setMsg("");
      const ultima = step + 1 >= STEPS.length;
      sonar(ultima ? "completo" : "captura");
      if (ultima) {
        setPhase("done");
        await load();
      } else {
        setStep(step + 1);
      }
    } catch (e) {
      sonar("error");
      setMsgIsError(true);
      setMsg(`${(e as Error).message}. Acomódalo y vuelve a capturar.`);
    } finally {
      setBusy(false);
    }
  }, [selected, phase, busy, ready, grab, step, load]);

  // Barra espaciadora = Capturar, para no tener que apuntar al botón.
  useEffect(() => {
    if (phase !== "running") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        capture();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, capture]);

  const forget = async () => {
    if (!selected) return;
    setBorrando(true);
    try {
      await faceForget(selected.employee_id);
      reset();
      await load();
      setMsgIsError(false);
      setMsg("Se borró el registro facial.");
    } catch (e) {
      setMsgIsError(true);
      setMsg((e as Error).message);
    } finally {
      setBorrando(false);
      setConfirmarBorrar(false);
    }
  };

  const mensaje = msg && (
    <div
      role="status"
      className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm font-semibold ${
        msgIsError ? "border-red-200 bg-red-100 text-red-700" : "border-c10-line bg-c10-sunken text-c10-secondary"
      }`}
    >
      {msgIsError ? <CircleAlert className="h-4 w-4 shrink-0" /> : <Info className="h-4 w-4 shrink-0" />}
      {msg}
    </div>
  );
  const vista = phase !== "idle" ? "camara" : !selected ? "vacio" : selected.captures > 0 && !reemplazar ? "con_rostro" : "preparacion";

  return (
    <div
      ref={fillRef}
      style={{ height: fillHeight }}
      className="grid gap-6 md:grid-cols-[300px_1fr] md:grid-rows-1 lg:grid-cols-[380px_1fr] xl:grid-cols-[460px_1fr]"
    >
      {/* Empleados */}
      <div className={`flex max-h-96 min-h-0 flex-col overflow-hidden md:h-full md:max-h-none ${TARJETA}`}>
        <div className="px-5 pb-3 pt-5">
          <div className="mb-3.5 flex items-center gap-2.5">
            <h2 className="text-xl font-semibold tracking-[-0.02em] text-c10-title">Empleados</h2>
            <Chip tono="azul" punto={false}>
              {filtered.length} {filtered.length === 1 ? "registro" : "registros"}
            </Chip>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-c10-faint" />
            <Input
              className="h-10 rounded-lg border-c10-line bg-c10-surface pl-9 text-sm text-c10-title placeholder:text-c10-faint"
              placeholder="Buscar por nombre"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {FILTROS.map(([f, texto]) => {
              const on = filtro === f;
              return (
                <button
                  key={f}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFiltro(f)}
                  className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full pl-[11px] pr-1.5 text-[13px] ${
                    on ? "bg-c10-blue-light font-semibold text-blue-600" : "bg-c10-sunken font-medium text-c10-label"
                  }`}
                >
                  {texto}
                  <span
                    className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-[5px] text-xs font-bold ${
                      on ? "bg-button-primary text-white" : "bg-c10-blue-light text-blue-600"
                    }`}
                  >
                    {cuantos(f)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {loading && <p className="p-4 text-sm text-c10-meta">Cargando…</p>}
          {listError && <p className="p-4 text-sm text-red-600">{listError}</p>}
          {filtered.map((e) => {
            const active = e.employee_id === selectedId;
            const estado = estadoDe(e);
            return (
              <button
                key={e.employee_id}
                type="button"
                onClick={() => choose(e.employee_id)}
                disabled={busy}
                title={e.position ?? undefined}
                className={`flex h-12 w-full items-center justify-between gap-2.5 border-t border-c10-sunken px-4 text-left transition-colors disabled:opacity-60 ${
                  active ? "bg-c10-blue-subtle shadow-[inset_3px_0_0_var(--button-primary)]" : "hover:bg-c10-panel"
                }`}
              >
                <span className={`min-w-0 truncate text-sm text-c10-title ${active ? "font-semibold" : "font-medium"}`}>
                  {e.name}
                  {(repetidos.get(e.name) ?? 0) > 1 && e.position && <span className="block truncate text-xs font-normal text-c10-meta">{e.position}</span>}
                </span>
                {active && phase === "running" ? (
                  <Chip tono="azul">Registrando</Chip>
                ) : estado === "registrado" ? (
                  <Chip tono="verde">Registrado</Chip>
                ) : estado === "incompleto" ? (
                  <Chip tono="ambar">
                    Incompleto {e.captures}/{STEPS.length}
                  </Chip>
                ) : (
                  <Chip tono="gris">Sin rostro</Chip>
                )}
              </button>
            );
          })}
          {!loading && filtered.length === 0 && !listError && (
            <p className="border-t border-c10-sunken px-4 py-9 text-center text-sm text-c10-meta">
              {query.trim() ? "No encontramos a nadie con ese nombre." : "No hay empleados en este estado."}
            </p>
          )}
        </div>
      </div>

      {vista === "vacio" && (
        <div className={`flex min-h-[260px] items-center justify-center p-6 text-center ${TARJETA}`}>
          <div className="max-w-[360px]">
            <div className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-c10-blue-subtle text-button-primary">
              <UserRound className="h-8 w-8" />
            </div>
            <h2 className="mb-1.5 text-xl font-semibold tracking-[-0.02em] text-c10-title">Elige a un empleado de la lista</h2>
            <p className="text-sm text-c10-meta">La cámara se activa al iniciar el registro.</p>
          </div>
        </div>
      )}

      {vista === "preparacion" && selected && (
        <div className={`flex min-w-0 flex-col overflow-y-auto p-6 ${TARJETA}`}>
          <h2 className="mb-5 text-xl font-semibold tracking-[-0.02em] text-c10-title">{selected.name}, prepárate para la foto</h2>
          <ul className="flex flex-col gap-3.5">
            {PREP.map((text) => (
              <li key={text} className="flex items-center gap-3 text-base text-c10-title">
                <CheckCircle2 className="h-[22px] w-[22px] shrink-0 text-button-primary" />
                {text}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex items-center gap-2.5 rounded-lg bg-c10-sunken px-4 py-3 text-sm text-c10-secondary">
            <Info className="h-4 w-4 shrink-0 text-c10-meta" />
            Al registrar se guarda la fecha como aceptación del uso de su rostro para registrar su asistencia (dato biométrico).
          </div>
          <div className="mt-auto flex flex-col gap-3 pt-6">
            {mensaje}
            <div className="flex flex-wrap gap-3">
              <Button className={BTN_PRIMARIO} onClick={start}>
                <Camera /> Iniciar Registro
              </Button>
              <Button className={BTN_CANCELAR} onClick={() => { reset(); setSelectedId(null); }}>
                Cancelar
              </Button>
            </div>
          </div>
        </div>
      )}

      {vista === "con_rostro" && selected && (
        <div className="flex min-h-0 min-w-0 flex-col gap-4">
          <div className="flex min-h-[260px] flex-1 items-center justify-center rounded-2xl bg-c10-line-strong p-6 text-center">
            <div>
              <div
                className={`mb-3.5 inline-flex h-14 w-14 items-center justify-center rounded-full ${
                  estadoDe(selected) === "registrado" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
                }`}
              >
                {estadoDe(selected) === "registrado" ? <Check className="h-7 w-7" strokeWidth={2.6} /> : <CircleAlert className="h-7 w-7" />}
              </div>
              <h2 className="mb-1.5 text-xl font-semibold tracking-[-0.02em] text-c10-title">
                {selected.name} {estadoDe(selected) === "registrado" ? "ya tiene rostro registrado" : "tiene el registro incompleto"}
              </h2>
              <p className="text-sm text-c10-secondary">
                Volver a registrar reemplaza {selected.captures === 1 ? "la captura anterior" : `las ${selected.captures} capturas anteriores`}
                {selected.enrolled_at ? ` (${fecha(selected.enrolled_at)})` : ""}.
              </p>
            </div>
          </div>
          <div className={`flex shrink-0 flex-col gap-3 px-5 py-4 ${TARJETA}`}>
            {mensaje}
            <div className="flex flex-wrap items-center gap-3">
              <Button className={BTN_PRIMARIO} onClick={() => { setMsg(""); setReemplazar(true); }}>
                <Camera /> Volver a Registrar
              </Button>
              <Button className={BTN_PELIGRO} onClick={() => setConfirmarBorrar(true)}>
                Borrar Registro
              </Button>
            </div>
          </div>
          <ConfirmModal
            open={confirmarBorrar}
            onClose={() => !borrando && setConfirmarBorrar(false)}
            onConfirm={forget}
            isLoading={borrando}
            title={`¿Borrar el registro de ${selected.name}?`}
            description="Se eliminarán sus capturas y no podrá usar el kiosco hasta que se registre de nuevo."
            confirmText="Borrar Registro"
          />
        </div>
      )}

      {vista === "camara" && selected && (
        <div className="flex min-h-0 min-w-0 flex-col gap-4">
          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-c10-line-strong md:aspect-auto md:min-h-[260px] md:flex-1">
            <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 h-full w-full object-cover -scale-x-100" />
            {phase === "running" ? (
              <>
                <GuiaGiro turn={STEPS[step].turn} />
                <div className="absolute inset-x-0 top-0 bg-slate-900/70 px-5 py-3.5 text-white">
                  <div className="text-xl font-semibold leading-tight">{STEPS[step].text}</div>
                  <div className="mt-0.5 text-[13px] opacity-85">
                    Captura {step + 1} de {STEPS.length}
                  </div>
                </div>
                <div className="absolute inset-x-0 bottom-0 flex justify-center gap-2 bg-slate-900/45 p-3.5">
                  {STEPS.map((_, i) => (
                    <span
                      key={i}
                      className={`h-3 w-3 rounded-full ${i < step ? "bg-green-600" : `bg-[rgb(255,255,255)] ${i === step ? "" : "opacity-50"}`}`}
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-slate-900/45 p-6 text-center">
                <div className="flex h-[88px] w-[88px] items-center justify-center rounded-full bg-green-600 text-white">
                  <Check className="h-12 w-12" strokeWidth={2.6} />
                </div>
                <div className="text-[26px] font-semibold leading-tight text-white">El registro de {selected.name} quedó listo</div>
              </div>
            )}
            {flash && <div className="pointer-events-none absolute inset-0 bg-[rgb(255,255,255)] opacity-70" />}
          </div>
          <div className={`flex shrink-0 flex-col gap-3 px-5 py-4 ${TARJETA}`}>
            {camError && <p className="text-sm font-semibold text-red-600">{camError}</p>}
            {mensaje}
            {phase === "running" ? (
              <div className="flex flex-wrap items-center gap-3">
                <Button className={BTN_PRIMARIO} onClick={capture} disabled={busy || !ready}>
                  {busy ? <Loader2 className="animate-spin" /> : <Camera />} Capturar Foto ({step + 1}/{STEPS.length})
                </Button>
                <Button
                  className={BTN_CANCELAR}
                  onClick={() => {
                    // Con una captura ya guardada, el registro anterior se borró: se refresca la lista.
                    if (!firstRef.current) load();
                    reset();
                  }}
                  disabled={busy}
                >
                  Cancelar
                </Button>
                <span className="ml-auto text-xs text-c10-meta">También con la barra espaciadora</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Chip tono="verde">Registro completo: {STEPS.length} capturas</Chip>
                <Button className={BTN_PRIMARIO} onClick={() => { reset(); setSelectedId(null); }}>
                  Registrar a Otra Persona
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
