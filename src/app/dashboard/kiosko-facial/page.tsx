"use client";

// Kiosko de reconocimiento facial (POC): cámara siempre abierta; cuando alguien
// se para enfrente se le pide que se quede quieto unos segundos (se verifica que
// siga en cuadro), luego se identifica y se simula su check-in. Mientras analiza,
// un recuadro sigue la cara. La pestaña "Registrar rostros" da de alta a los empleados. Back: lib/face-checkin.ts -> face_checkin_sdk.py -> lkf-face.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CasetaSelect, useCasetaKiosko } from "@/components/kiosko-facial/caseta-kiosko";
import { faceDetect, faceIdentify, faceTurno, type BoxRel, type FaceDetect, type FaceIdentify } from "@/lib/face-checkin";

/** Texto y tono del resultado del turno de alguien reconocido. */
function textoTurno(r: FaceIdentify): { text: string; sub: string; tono: "ok" | "aviso" | "error"; log: string } {
  const nombre = r.match?.name ?? "";
  const t = r.turno;
  switch (t?.accion) {
    case "inicio":
      return { text: `Turno iniciado, ${nombre}`, sub: "¡Buen turno!", tono: "ok", log: `${nombre}: inició turno` };
    case "cierre":
      return { text: `Turno cerrado, ${nombre}`, sub: "¡Hasta luego!", tono: "ok", log: `${nombre}: cerró turno` };
    case "espera":
      return { text: `${nombre}, ya registramos tu turno`, sub: "Hace un momento. Si fue un error, avisa al guardia.", tono: "ok", log: `${nombre}: ya registrado` };
    case "otra_caseta":
      return { text: `${nombre}, no se movió tu turno`, sub: t.msg ?? "", tono: "aviso", log: `${nombre}: turno en otra caseta` };
    case "cancelado":
      return { text: `${nombre}, no se inició tu turno`, sub: t.msg ?? "", tono: "aviso", log: `${nombre}: no eligió roles` };
    default:
      return { text: `${nombre}, no se pudo registrar tu turno`, sub: t?.msg ?? "Avisa al guardia.", tono: "error", log: `${nombre}: error — ${t?.msg ?? ""}` };
  }
}
/** Qué pantalla y qué sonido le tocan a un resultado. */
function resultadoDe(r: FaceIdentify): { tipo: Resultado; sonido: Sonido; nombre?: string; detalle?: string } {
  if (!r.match)
    return {
      tipo: "desconocido",
      sonido: "error",
      detalle: "Si traes lentes oscuros, gorra o cubrebocas, quítatelos e intenta de nuevo. Si sigue sin reconocerte, avisa al guardia.",
    };
  const nombre = r.match.name;
  const t = r.turno;
  switch (t?.accion) {
    case "inicio":
      return { tipo: "inicio", sonido: "inicio", nombre, detalle: "¡Buen turno!" };
    case "cierre":
      return { tipo: "cierre", sonido: "cierre", nombre, detalle: "¡Hasta luego!" };
    case "espera":
      return { tipo: "espera", sonido: "aviso", nombre, detalle: "Tu turno se registró hace un momento. Si fue un error, avisa al guardia." };
    case "otra_caseta":
    case "cancelado":
      return { tipo: "aviso", sonido: "aviso", nombre, detalle: t.msg };
    default:
      return { tipo: "error", sonido: "error", nombre, detalle: t?.msg ?? "Avisa al guardia." };
  }
}
import { FaceBox, mapCoverBox, type FaceBoxTone } from "@/components/kiosko-facial/face-box";
import { Confirmacion, type Resultado } from "@/components/kiosko-facial/confirmacion";
import { activarSonido, decir, sonar, type Sonido } from "@/components/kiosko-facial/kiosko-sonido";

// Frase corta en voz por resultado (otra caseta y error solo llevan el tono).
const VOZ: Partial<Record<Resultado, string>> = {
  inicio: "Turno iniciado",
  cierre: "Turno cerrado",
  espera: "Turno ya registrado",
  desconocido: "No reconocido, vuelve a intentar",
};
import { Maximize, VolumeX, X } from "lucide-react";
import { useCamera } from "@/components/kiosko-facial/use-camera";
import { crearDetectorMovimiento } from "@/components/kiosko-facial/movimiento";
import { useFillHeight } from "@/components/kiosko-facial/use-fill-height";
import { RegistroRostro } from "@/components/kiosko-facial/registro-rostro";
import { ElegirRoles } from "@/components/kiosko-facial/elegir-roles";
import { useMenuKeys } from "@/hooks/useMenuKeys";

const STEADY_S = 3; // segundos que la persona se queda quieta antes de identificarla
const RESULT_MS = 4000; // cuánto se queda el resultado en pantalla
// Pausa sin identificar tras cada resultado, para que la misma persona se retire antes
// de que el kiosko vuelva a buscar una cara.
const PAUSE_MS = 5000;
const RESULT_FAIL_MS = 6000; // el "no te reconocimos" se lee con más calma
const IDLE_MS = 400; // cada cuánto se revisa movimiento (local) mientras no hay nadie
// Sin movimiento, aun así se pregunta al back por una cara cada tantos ms (por si acaso).
const IDLE_DETECT_MS = 3000;

type Mode = "kiosko" | "registro";
type LogRow = { t: string; text: string; ok: boolean; ms: number };
type View =
  | { kind: "esperando" }
  | { kind: "acercate" }
  | { kind: "quieto" }
  | { kind: "perdido" }
  | { kind: "identificando" }
  | { kind: "roles"; nombre: string; roles: string[] }
  | { kind: "registrando"; nombre: string }
  | { kind: "pausa" }
  | { kind: "resultado"; r: FaceIdentify; ms: number; hora: string; duracion: number };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function Kiosko() {
  const { location, area, setCaseta } = useCasetaKiosko();
  const { videoRef, grab, error: camError } = useCamera();
  const runningRef = useRef(false);
  const [running, setRunning] = useState(false);
  const [view, setView] = useState<View>({ kind: "esperando" });
  const [error, setError] = useState("");
  const [log, setLog] = useState<LogRow[]>([]);
  const [box, setBox] = useState<BoxRel | null>(null);
  const [full, setFull] = useState(false);
  const [sonidoOk, setSonidoOk] = useState(false);
  // true si se entró con la pantalla completa del navegador (no con ?kiosko=1)
  const nativeFsRef = useRef(false);
  const { ref: fillRef, height: fillHeight } = useFillHeight<HTMLDivElement>(16, 420, 1024);

  // Elegir roles al iniciar turno: el ciclo espera la respuesta de <ElegirRoles>
  // (null = canceló o se acabó el tiempo).
  const rolesRef = useRef<((roles: string[] | null) => void) | null>(null);
  const elegirRoles = useCallback(
    (nombre: string, roles: string[]) =>
      new Promise<string[] | null>((resolve) => {
        rolesRef.current = resolve;
        setView({ kind: "roles", nombre, roles });
      }),
    [],
  );
  const responderRoles = useCallback((roles: string[] | null) => {
    const resolve = rolesRef.current;
    rolesRef.current = null;
    resolve?.(roles);
  }, []);
  const cancelarRoles = useCallback(() => responderRoles(null), [responderRoles]);

  // Cada detección también mueve el recuadro.
  const hayCara = useCallback(async (): Promise<Pick<FaceDetect, "faces" | "close_enough">> => {
    const img = grab();
    if (!img) return { faces: 0, close_enough: false };
    const d = await faceDetect(img);
    // El back ya respondió: un error de una llamada anterior ya no aplica.
    setError("");
    setBox(d.faces && d.box_rel ? d.box_rel : null);
    return d;
  }, [grab]);

  // Ciclo del kiosko: espera cara -> "quédate quieto" (verificando cada segundo que siga ahí)
  // -> identifica -> muestra el resultado unos segundos -> vuelve a esperar.
  // En espera no se manda detect si nada se movió (ver movimiento.ts).
  const loop = useCallback(async () => {
    const seMovio = crearDetectorMovimiento();
    let enEspera = false;
    let ultimoDetect = 0;
    while (runningRef.current) {
      try {
        if (enEspera) {
          const movimiento = seMovio(videoRef.current);
          if (!movimiento && performance.now() - ultimoDetect < IDLE_DETECT_MS) {
            await sleep(IDLE_MS);
            continue;
          }
        }
        ultimoDetect = performance.now();
        const d = await hayCara();
        if (!runningRef.current) return;
        enEspera = !d.faces;
        if (!d.faces) {
          setView({ kind: "esperando" });
          await sleep(IDLE_MS);
          continue;
        }
        if (!d.close_enough) {
          setView({ kind: "acercate" });
          await sleep(IDLE_MS);
          continue;
        }
        let sigue = true;
        setView({ kind: "quieto" });
        for (let n = STEADY_S; n > 0 && sigue; n--) {
          const t0 = performance.now();
          const c = await hayCara();
          if (!runningRef.current) return;
          sigue = c.faces > 0;
          await sleep(Math.max(0, 1000 - (performance.now() - t0)));
        }
        if (!sigue) {
          setView({ kind: "perdido" });
          await sleep(1200);
          continue;
        }
        setView({ kind: "identificando" });
        const img = grab();
        if (!img) continue;
        const t0 = performance.now();
        let r = await faceIdentify(img, location ?? "", area ?? "");
        if (!runningRef.current) return;
        if (r.box_rel) setBox(r.box_rel);
        // Ya se sabe quién es: si va a iniciar y tiene roles, los elige; luego se avisa
        // mientras se registra el turno, que tarda más.
        let roles: string[] | undefined;
        if (r.match && r.turno?.accion === "pendiente" && r.turno.token) {
          sonar("detectado");
          if (r.turno.prevista === "inicio" && r.turno.roles?.length) {
            setBox(null);
            const elegidos = await elegirRoles(r.match.name, r.turno.roles);
            if (!runningRef.current) return;
            if (elegidos) roles = elegidos;
            else r = { ...r, turno: { accion: "cancelado", msg: "No elegiste roles. Vuelve a colocarte frente a la cámara para iniciar." } };
          }
        }
        if (r.match && r.turno?.accion === "pendiente" && r.turno.token) {
          setView({ kind: "registrando", nombre: r.match.name });
          try {
            const { turno } = await faceTurno(r.turno.token, location ?? "", area ?? "", roles);
            r = { ...r, turno };
          } catch (e) {
            r = { ...r, turno: { accion: "error", msg: (e as Error).message } };
          }
          if (!runningRef.current) return;
        }
        const ms = Math.round(performance.now() - t0);
        setError("");
        const res = resultadoDe(r);
        const duracion = res.tipo === "inicio" || res.tipo === "cierre" ? RESULT_MS : RESULT_FAIL_MS;
        setView({
          kind: "resultado", r, ms, duracion,
          hora: new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" }),
        });
        sonar(res.sonido);
        if (VOZ[res.tipo]) decir(VOZ[res.tipo]!);
        const row: LogRow = r.match
          ? {
              t: new Date().toLocaleTimeString(),
              text: `${textoTurno(r).log} (${r.match.score.toFixed(2)})`,
              ok: textoTurno(r).tono === "ok",
              ms,
            }
          : { t: new Date().toLocaleTimeString(), text: `No reconocido (mejor ${r.best?.name ?? "-"} ${r.best?.score?.toFixed(2) ?? ""})`, ok: false, ms };
        setLog((l) => [row, ...l].slice(0, 15));
        await sleep(duracion);
        if (!runningRef.current) return;
        setBox(null);
        setView({ kind: "pausa" });
        await sleep(PAUSE_MS);
      } catch (e) {
        setError((e as Error).message);
        await sleep(1500);
      }
    }
  }, [hayCara, grab, location, area, videoRef, elegirRoles]);

  useEffect(() => () => {
    runningRef.current = false;
    responderRoles(null); // suelta el ciclo si estaba esperando roles
  }, [responderRoles]);

  const arrancar = useCallback(() => {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    loop();
  }, [loop]);

  // Tablet de caseta: pantalla completa y el ciclo corriendo.
  const iniciarPantallaCompleta = () => {
    activarSonido().then(setSonidoOk);
    setFull(true);
    document.documentElement
      .requestFullscreen?.()
      .then(() => (nativeFsRef.current = true))
      .catch(() => {});
    arrancar();
  };

  const salir = useCallback(() => {
    nativeFsRef.current = false;
    runningRef.current = false;
    responderRoles(null); // si estaba eligiendo roles, el ciclo se suelta y termina
    setRunning(false);
    setView({ kind: "esperando" });
    setBox(null);
    setFull(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, [responderRoles]);

  // Si sale de la pantalla completa del navegador por su cuenta (ESC, gesto),
  // también se sale del kiosko; si no, la capa se queda encima de la página.
  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement && nativeFsRef.current) salir();
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, [salir]);

  // ?kiosko=1 en la URL: arranca solo (p. ej. tras reiniciar la tablet).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("kiosko") === "1") {
      setFull(true);
      arrancar();
    }
  }, [arrancar]);

  // Si arrancó sin un toque (?kiosko=1) el navegador no deja sonar: se activa al primer toque.
  useEffect(() => {
    if (!running || sonidoOk) return;
    const onTouch = () => activarSonido().then(setSonidoOk);
    window.addEventListener("pointerdown", onTouch);
    return () => window.removeEventListener("pointerdown", onTouch);
  }, [running, sonidoOk]);

  // Que la pantalla no se apague mientras el kiosko corre.
  useEffect(() => {
    if (!running) return;
    let lock: WakeLockSentinel | null = null;
    const pedir = () => {
      navigator.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    };
    pedir();
    const onVis = () => document.visibilityState === "visible" && pedir();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      lock?.release().catch(() => {});
    };
  }, [running]);

  const banner = (() => {
    if (!running) return null;
    switch (view.kind) {
      case "esperando":
        return { text: "Colócate frente a la cámara", cls: "bg-neutral-800 text-white", sub: "" };
      case "acercate":
        return { text: "Acércate un poco a la cámara", cls: "bg-amber-600 text-white", sub: "" };
      case "quieto":
        return { text: "Quédate quieto, te estamos identificando…", cls: "bg-neutral-800 text-white", sub: "" };
      case "perdido":
        return { text: "Te perdimos de vista, vuelve a colocarte", cls: "bg-amber-600 text-white", sub: "" };
      case "identificando":
        return { text: "Identificando…", cls: "bg-neutral-800 text-white", sub: "" };
      case "registrando":
        return { text: `Hola, ${view.nombre}. Registrando tu turno…`, cls: "bg-sky-700 text-white", sub: "Un momento, no te muevas." };
      case "pausa":
        return { text: "Listo. Siguiente persona en un momento…", cls: "bg-neutral-800 text-white", sub: "" };
      case "roles":
      case "resultado":
        return null; // los muestran <ElegirRoles> y <Confirmacion> a pantalla completa
    }
  })();

  const ultimo = view.kind === "resultado" ? view : null;

  const boxTone: FaceBoxTone | null = (() => {
    if (!running || !box) return null;
    switch (view.kind) {
      case "acercate":
        return "acercate";
      case "quieto":
      case "identificando":
        return "analizando";
      case "registrando":
        return "ok";
      case "resultado":
        if (!view.r.match) return "error";
        return { ok: "ok", aviso: "acercate", error: "error" }[textoTurno(view.r).tono] as FaceBoxTone;
      default:
        return null;
    }
  })();

  // Tamaño del contenedor, para acomodar el recuadro aunque el video se recorte.
  const stageRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setStage({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const v = videoRef.current;
  const shownBox = box && v ? mapCoverBox(box, v.videoWidth, v.videoHeight, stage.w, stage.h) : null;

  // Reloj para la barra de abajo en pantalla completa
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!full) return;
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, [full]);

  // Un solo árbol para los dos modos: el <video> no se vuelve a montar al pasar a
  // pantalla completa (si se montara de nuevo, se quedaría sin la cámara).
  return (
    <div
      ref={fillRef}
      style={full ? undefined : { height: fillHeight }}
      className={full ? "" : "grid gap-4 lg:grid-cols-[1fr_320px] lg:grid-rows-1"}
    >
      <div className="flex flex-col gap-3 min-w-0 min-h-0">
        {!full && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">Caseta</span>
            <CasetaSelect location={location} area={area} onChange={setCaseta} disabled={running} />
            {running && <span className="text-xs text-muted-foreground">Detén el kiosko para cambiarla.</span>}
          </div>
        )}
        <div
          className={
            full
              ? "fixed inset-0 z-[100] bg-black text-white select-none"
              : "relative overflow-hidden rounded-lg bg-black h-[60vh] lg:h-auto lg:flex-1 lg:min-h-[260px]"
          }
        >
          <div ref={stageRef} className="absolute inset-0">
            <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 h-full w-full object-cover -scale-x-100" />
            {boxTone && shownBox && <FaceBox box={shownBox} tone={boxTone} />}
            {view.kind === "roles" && (
              <ElegirRoles
                nombre={view.nombre}
                roles={view.roles}
                full={full}
                onAceptar={responderRoles}
                onCancelar={cancelarRoles}
              />
            )}
            {view.kind === "resultado" && (
              <Confirmacion
                key={`${view.hora}-${view.ms}`}
                {...resultadoDe(view.r)}
                hora={view.hora}
                duracionMs={view.duracion}
                full={full}
              />
            )}
            {banner && (
              <div className={`absolute inset-x-0 top-0 ${full ? "px-6 py-5 md:px-10 md:py-8" : "px-4 py-3"} ${banner.cls}`}>
                <div className={full ? "text-2xl md:text-4xl font-semibold leading-tight" : "text-lg font-semibold"}>{banner.text}</div>
                {banner.sub && <div className={full ? "mt-1 text-base md:text-xl opacity-90" : "text-sm opacity-90"}>{banner.sub}</div>}
              </div>
            )}
          </div>
          {full && (
            <>
              <div className="absolute inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 bg-black/60 px-4 py-3 md:px-8 text-sm md:text-lg">
                <span className="truncate">{[location, area].filter(Boolean).join(" · ") || "Caseta sin configurar"}</span>
                {running && !sonidoOk && (
                  <span className="flex items-center gap-1 text-amber-300">
                    <VolumeX className="h-4 w-4" /> Toca la pantalla para activar el sonido
                  </span>
                )}
                <span className="tabular-nums">{now.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}</span>
              </div>
              {(camError || error) && (
                <div className="absolute inset-x-0 bottom-14 z-20 mx-auto w-fit max-w-[90%] rounded bg-red-600/90 px-4 py-2 text-sm">
                  {camError || error}
                </div>
              )}
              {/* Salir: discreto para que no lo toquen por accidente */}
              <button
                onClick={salir}
                className="absolute right-3 bottom-16 md:bottom-20 z-20 rounded-full bg-white/10 p-2 text-white/60 hover:bg-white/20 hover:text-white"
                aria-label="Salir de pantalla completa"
              >
                <X className="h-5 w-5" />
              </button>
            </>
          )}
        </div>
        {!full && (
          <>
            {camError && <p className="text-sm text-red-600">{camError}</p>}
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={iniciarPantallaCompleta}>
                <Maximize className="h-4 w-4 mr-2" /> Iniciar kiosko
              </Button>
              {ultimo && (
                <span className="text-sm text-muted-foreground">
                  identificar: ida y vuelta {ultimo.ms} ms · lkf-face {ultimo.r.face_ms} ms · Sanic {ultimo.r.total_ms} ms
                  {ultimo.r.best ? ` · mejor ${ultimo.r.best.name} ${ultimo.r.best.score.toFixed(2)} (umbral ${ultimo.r.threshold})` : ""}
                </span>
              )}
            </div>
          </>
        )}
      </div>
      {!full && (
        <div className="rounded-lg border p-3 h-fit lg:max-h-full overflow-y-auto">
          <h2 className="font-medium mb-2">Ingresos</h2>
          {log.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin ingresos todavía.</p>
          ) : (
            <ul className="text-sm space-y-1">
              {log.map((r, i) => (
                <li key={i} className={r.ok ? "text-green-700 dark:text-green-400" : "text-red-600"}>
                  {r.t} · {r.text} · {r.ms} ms
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

// Keys de menú: kiosko_facial (pestaña Kiosko) y kiosko_facial_registro (Registrar rostros).
// Ocultar aquí es solo UX; Sanic revisa la key en cada petición.
export default function KioskoFacialPage() {
  const { has, isChecking, error } = useMenuKeys();
  const puedeKiosko = has("kiosko_facial");
  const puedeRegistro = has("kiosko_facial_registro");
  const [elegido, setMode] = useState<Mode | null>(null);
  const mode: Mode | null = elegido ?? (puedeKiosko ? "kiosko" : puedeRegistro ? "registro" : null);

  if (isChecking) return <div className="text-center py-10 text-muted-foreground">Cargando...</div>;
  if (error || !mode)
    return (
      <div className="text-center py-10 text-muted-foreground">
        No tienes acceso al kiosko facial. Pide que te asignen el menú en Configuración › Menús.
      </div>
    );
  return (
    <div className="p-3 md:p-5 space-y-3 max-w-[1600px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Kiosko facial (prueba)</h1>
        {puedeKiosko && puedeRegistro && (
          <div className="flex gap-2">
            <Button variant={mode === "kiosko" ? "default" : "outline"} onClick={() => setMode("kiosko")}>
              Kiosko
            </Button>
            <Button variant={mode === "registro" ? "default" : "outline"} onClick={() => setMode("registro")}>
              Registrar rostros
            </Button>
          </div>
        )}
      </div>
      {/* Cada modo abre y cierra su propia cámara al montarse */}
      {mode === "kiosko" ? <Kiosko /> : <RegistroRostro />}
    </div>
  );
}
