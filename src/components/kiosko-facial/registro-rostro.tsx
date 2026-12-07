"use client";

// Registro facial de empleados desde un usuario de kiosko (ej. kiosko.monterrey).
// Siempre hay dos personas: quien registra (opera la pantalla) y el empleado.
// Se elige al empleado, se confirma su consentimiento y se toman 5 capturas
// guiadas; quien registra presiona "Capturar" (o la barra espaciadora) cuando
// el empleado ya está en la posición que pide la indicación.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronsLeft, ChevronsRight, ChevronsUp, Glasses, HardHat, Loader2, ScanFace, Search, Sun, Trash2, UserRound, VenetianMask } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { faceEmployees, faceEnroll, faceForget, type FaceEmployee } from "@/lib/face-checkin";
import { useCamera } from "./use-camera";
import { useFillHeight } from "./use-fill-height";

// Lo que tiene que quitarse o acomodar el empleado antes de las capturas.
// Se muestra en lugar de la cámara hasta que empieza el registro.
const PREP = [
  { icon: Glasses, text: "Quítate los lentes (de sol o graduados)" },
  { icon: HardHat, text: "Quítate gorra, sombrero o casco" },
  { icon: VenetianMask, text: "Quítate cubrebocas, bufanda o lo que tape la cara" },
  { icon: ScanFace, text: "Que el cabello no tape los ojos ni la frente" },
  { icon: Sun, text: "Con luz de frente, sin una ventana o lámpara fuerte detrás" },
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
        className={`absolute left-1/2 top-1/2 h-[70%] aspect-[3/4] rounded-[50%] border-4 transition-transform duration-300 ${
          turn === "frente" ? "border-white" : "border-sky-300"
        }`}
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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);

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
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? employees.filter((e) => e.name.toLowerCase().includes(q)) : employees;
  }, [employees, query]);
  const enrolledCount = employees.filter((e) => e.captures >= STEPS.length).length;

  const reset = () => {
    setPhase("idle");
    setStep(0);
    setBusy(false);
    setMsg("");
    setConsent(false);
  };

  const choose = (id: string) => {
    if (busy) return;
    reset();
    setSelectedId(id);
  };

  const start = () => {
    if (!selected) return;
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
      if (step + 1 >= STEPS.length) {
        setPhase("done");
        await load();
      } else {
        setStep(step + 1);
      }
    } catch (e) {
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
    try {
      await faceForget(selected.employee_id);
      reset();
      await load();
      setMsgIsError(false);
      setMsg("Se borró el registro facial.");
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  // Lo que se ve sobre la cámara
  const overlay = (() => {
    if (!selected) return { title: "Elige a un empleado de la lista", sub: "" };
    if (phase === "running") return { title: STEPS[step].text, sub: `Captura ${step + 1} de ${STEPS.length}` };
    if (phase === "done") return { title: `${selected.name} quedó registrado`, sub: "" };
    return { title: `Registrar a ${selected.name}`, sub: "Coloca su cara dentro del óvalo" };
  })();

  return (
    <div
      ref={fillRef}
      style={{ height: fillHeight }}
      className="grid gap-4 md:grid-cols-[260px_1fr] md:grid-rows-1 lg:grid-cols-[320px_1fr]"
    >
      {/* Empleados */}
      <div className="rounded-lg border flex flex-col max-h-72 md:max-h-none md:h-full min-h-0">
        <div className="p-3 border-b space-y-2">
          <div className="flex items-baseline justify-between">
            <h2 className="font-medium">Empleados</h2>
            <span className="text-xs text-muted-foreground">
              {enrolledCount} de {employees.length} con rostro
            </span>
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Buscar por nombre" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>
        <div className="overflow-y-auto flex-1">
          {loading && <p className="p-3 text-sm text-muted-foreground">Cargando…</p>}
          {listError && <p className="p-3 text-sm text-red-600">{listError}</p>}
          {filtered.map((e) => {
            const active = e.employee_id === selectedId;
            return (
              <button
                key={e.employee_id}
                onClick={() => choose(e.employee_id)}
                disabled={busy}
                className={`w-full flex items-center gap-3 px-3 py-2 text-left border-b last:border-b-0 transition-colors ${
                  active ? "bg-primary/10" : "hover:bg-muted"
                } disabled:opacity-60`}
              >
                <div className="h-9 w-9 shrink-0 rounded-full bg-muted overflow-hidden flex items-center justify-center">
                  {e.pic_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={e.pic_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <UserRound className="h-5 w-5 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{e.name}</div>
                  {e.position && <div className="truncate text-xs text-muted-foreground">{e.position}</div>}
                </div>
                {e.captures >= STEPS.length ? (
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300 px-2 py-0.5 text-xs">
                    <Check className="h-3 w-3" /> Registrado
                  </span>
                ) : e.captures > 0 ? (
                  <span className="shrink-0 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 px-2 py-0.5 text-xs">
                    Incompleto {e.captures}/{STEPS.length}
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">Sin rostro</span>
                )}
              </button>
            );
          })}
          {!loading && filtered.length === 0 && !listError && (
            <p className="p-3 text-sm text-muted-foreground">Sin resultados.</p>
          )}
        </div>
      </div>

      {/* Cámara y flujo */}
      <div className="flex flex-col gap-3 min-w-0 min-h-0 md:h-full">
        {/* La cámara toma todo el alto que no use el panel de abajo */}
        <div className="relative overflow-hidden rounded-lg bg-black aspect-[4/3] md:aspect-auto md:flex-1 md:min-h-[260px]">
          <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover -scale-x-100" />
          {/* Óvalo guía */}
          {phase === "running" && <GuiaGiro turn={STEPS[step].turn} />}
          {phase === "done" && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50">
              <div className="h-24 w-24 rounded-full bg-green-600 flex items-center justify-center">
                <Check className="h-14 w-14 text-white" />
              </div>
            </div>
          )}
          {flash && <div className="pointer-events-none absolute inset-0 bg-white/70" />}
          {phase !== "idle" && (
            <div className="absolute inset-x-0 top-0 bg-black/60 px-4 py-3 text-white">
              <div className="text-lg font-semibold">{overlay.title}</div>
              {overlay.sub && <div className="text-sm opacity-80">{overlay.sub}</div>}
            </div>
          )}
          {/* Antes de empezar, en lugar de la cámara: preparación del empleado */}
          {phase === "idle" && (
            <div className="absolute inset-0 overflow-y-auto bg-neutral-900 text-white p-5 sm:p-8 flex flex-col justify-center">
              {!selected ? (
                <div className="text-center space-y-2">
                  <UserRound className="mx-auto h-12 w-12 opacity-60" />
                  <p className="text-lg font-semibold">Elige a un empleado de la lista</p>
                  <p className="text-sm opacity-70">La cámara se activa al iniciar el registro.</p>
                </div>
              ) : (
                <div className="mx-auto w-full max-w-lg space-y-4">
                  <div>
                    <p className="text-sm opacity-70">Antes de empezar</p>
                    <p className="text-xl md:text-2xl font-semibold">{selected.name}, prepárate para la foto</p>
                  </div>
                  <ul className="space-y-2.5">
                    {PREP.map(({ icon: Icon, text }) => (
                      <li key={text} className="flex items-center gap-3">
                        <span className="h-9 w-9 shrink-0 rounded-full bg-white/10 flex items-center justify-center">
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="text-base md:text-lg">{text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          {phase === "running" && (
            <div className="absolute inset-x-0 bottom-0 flex justify-center gap-2 bg-black/60 py-3">
              {STEPS.map((_, i) => (
                <span
                  key={i}
                  className={`h-3 w-3 rounded-full ${i < step ? "bg-green-500" : i === step ? "bg-white" : "bg-white/30"}`}
                />
              ))}
            </div>
          )}
        </div>
        {camError && <p className="text-sm text-red-600">{camError}</p>}

        {selected && (
          <div className="shrink-0 rounded-lg border p-4 space-y-3">
            {phase === "idle" ? (
              <>
                <div className="text-sm">
                  {selected.captures > 0 ? (
                    <span className="inline-flex items-center gap-1 text-green-700 dark:text-green-400">
                      <Check className="h-4 w-4" />
                      Ya tiene rostro registrado ({selected.captures} capturas
                      {selected.enrolled_at ? `, ${fecha(selected.enrolled_at)}` : ""}). Si lo registras otra vez, se reemplaza.
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Todavía no tiene rostro registrado.</span>
                  )}
                </div>
                <label className="flex items-start gap-2 text-sm cursor-pointer">
                  <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
                  <span>
                    {selected.name} autorizó el uso de su rostro para registrar su asistencia (dato biométrico).
                  </span>
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button size="lg" onClick={start} disabled={!consent}>
                    {selected.captures > 0 ? "Volver a registrar" : "Iniciar registro"}
                  </Button>
                  {selected.captures > 0 && (
                    <Button variant="outline" onClick={forget}>
                      <Trash2 className="h-4 w-4 mr-1" /> Borrar registro
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Revisa con el empleado lo de la pantalla. Al iniciar se activa la cámara y son {STEPS.length} capturas:
                  en cada una, pídele lo que dice la indicación y presiona Capturar cuando esté en posición.
                </p>
              </>
            ) : phase === "running" ? (
              <div className="space-y-3">
                <p className="text-sm">
                  Pídele a {selected.name.split(" ")[0]}: <strong>{STEPS[step].text.toLowerCase()}</strong>.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="lg" onClick={capture} disabled={busy || !ready}>
                    {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
                    Capturar ({step + 1}/{STEPS.length})
                  </Button>
                  <Button variant="outline" onClick={reset} disabled={busy}>
                    Cancelar
                  </Button>
                  <span className="text-xs text-muted-foreground">También con la barra espaciadora.</span>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-green-700 dark:text-green-400 inline-flex items-center gap-1">
                  <Check className="h-4 w-4" /> Registro completo: {STEPS.length} capturas.
                </span>
                <Button variant="outline" onClick={() => { reset(); setSelectedId(null); }}>
                  Registrar a otra persona
                </Button>
              </div>
            )}
            {msg && <p className={`text-sm ${msgIsError ? "text-red-600" : "text-muted-foreground"}`}>{msg}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
