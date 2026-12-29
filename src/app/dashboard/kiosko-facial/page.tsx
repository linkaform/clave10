"use client";

// Kiosco de reconocimiento facial: al iniciarlo se abre la cámara; cuando alguien
// se para enfrente se le pide que se quede quieto unos segundos (se verifica que
// siga en cuadro), luego se identifica y se registra su turno. Mientras analiza,
// un recuadro sigue la cara. La pestaña "Registrar rostros" da de alta a los empleados. Back: lib/face-checkin.ts -> face_checkin_sdk.py -> lkf-face.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CasetaSelect, useCasetaKiosko } from "@/components/kiosko-facial/caseta-kiosko";
import {
  BarraError, BTN_PRIMARIO, Chip, Encabezado, Esquinas, horaCorta, Pie, TARJETA, type ChipTono,
} from "@/components/kiosko-facial/piezas";
import { faceDetect, faceIdentify, faceTurno, type BoxRel, type FaceDetect, type FaceIdentify, type FaceTurno } from "@/lib/face-checkin";

// Etiqueta de cada resultado en "Ingresos recientes".
const CHIP_LOG: Record<Resultado, { text: string; tono: ChipTono }> = {
  inicio: { text: "Entrada", tono: "verde" },
  cierre: { text: "Salida", tono: "gris" },
  espera: { text: "Ya registrado", tono: "azul" },
  otra_caseta: { text: "Otra caseta", tono: "ambar" },
  sin_caseta: { text: "No asignada", tono: "ambar" },
  sin_perfil: { text: "Sin perfil", tono: "ambar" },
  error: { text: "Error", tono: "rojo" },
  sin_conexion: { text: "Sin conexión", tono: "rojo" },
  desconocido: { text: "No reconocido", tono: "rojo" },
};

/** Qué pantalla y qué sonido le tocan a un resultado. */
function resultadoDe(r: FaceIdentify): DatosResultado & { sonido: Sonido } {
  if (!r.match)
    return {
      tipo: "desconocido",
      sonido: "error",
      nombre: "Intenta otra vez",
      detalle: "Mira de frente, quítate lentes oscuros, gorra o cubrebocas y busca buena luz.",
      accion: "Si vuelve a fallar, avisa al guardia",
    };
  const quien = { nombre: r.match.name, etiqueta: "Empleado" };
  const t = r.turno;
  switch (t?.accion) {
    case "inicio":
      return { tipo: "inicio", sonido: "inicio", ...quien, detalle: "Que tengas un buen turno." };
    case "cierre":
      return { tipo: "cierre", sonido: "cierre", ...quien, detalle: "Gracias por tu trabajo. Hasta pronto." };
    case "espera":
      return { tipo: "espera", sonido: "aviso", ...quien, detalle: "Tu turno se registró hace un momento. Si fue un error, avisa al guardia." };
    case "otra_caseta":
      // El back usa la misma acción para "abierto en otra" y "esta caseta no es tuya".
      return t.msg?.startsWith("No tienes asignada")
        ? { tipo: "sin_caseta", sonido: "aviso", ...quien, detalle: t.msg }
        : {
            tipo: "otra_caseta", sonido: "aviso", ...quien,
            detalle: t.msg?.replace(/\s*Ciérralo ahí\.$/, ""),
            accion: "Ciérralo en esa caseta y vuelve aquí",
          };
    case "cancelado":
      return { tipo: "sin_perfil", sonido: "aviso", ...quien, detalle: t.msg, accion: "Vuelve a colocarte frente a la cámara para empezar" };
    case "sin_conexion":
      return {
        tipo: "sin_conexion", sonido: "error",
        // Pudo llegar y perderse la respuesta: no se afirma que no quedó.
        nombre: "No pudimos confirmar tu registro",
        detalle: "Puede que tu hora no haya quedado guardada.",
        accion: "Avisa al guardia para que lo revise",
      };
    default:
      return {
        tipo: "error", sonido: "error", ...quien,
        detalle: t?.msg ?? "Te reconocimos, pero hubo un problema al guardar tu turno.",
        accion: "Avisa al guardia para que te ayude",
      };
  }
}
import { FaceBox, mapCoverBox, type FaceBoxTone } from "@/components/kiosko-facial/face-box";
import { Confirmacion, type DatosResultado, type Resultado } from "@/components/kiosko-facial/confirmacion";
import { activarSonido, decir, sonar, type Sonido } from "@/components/kiosko-facial/kiosko-sonido";

// Frase corta en voz por resultado (otra caseta y error solo llevan el tono).
const VOZ: Partial<Record<Resultado, string>> = {
  inicio: "Turno iniciado",
  cierre: "Turno cerrado",
  espera: "Turno ya registrado",
  desconocido: "No reconocido, vuelve a intentar",
};
import { CameraOff, Lock, Video } from "lucide-react";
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
// ERROR_COOLDOWN_S del back: tras un fallo aparta a la persona estos segundos y contesta
// "espera", igual que tras registrar un turno (ahí son 5 min).
const FALLO_ESPERA_S = 20;
const TURNO_ESPERA_S = 300; // TURNO_COOLDOWN_S del back

// ?kiosko=1 arranca solo una vez por carga de la página, no al salir del kiosco.
let autoArranqueUsado = false;

type Mode = "kiosko" | "registro";
type LogRow = { hora: string; nombre: string; tipo: Resultado; detalle: string };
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
  const runningRef = useRef(false);
  // Cada arranque tiene su número: un ciclo anterior que despierta tarde ve que ya no es el suyo y termina.
  const corridaRef = useRef(0);
  // Último turno que no se registró, por persona.
  const fallosRef = useRef(new Map<string, { turno: FaceTurno; at: number; caseta: string; incierto: boolean }>());
  const [running, setRunning] = useState(false);
  const [view, setView] = useState<View>({ kind: "esperando" });
  const [error, setError] = useState("");
  const [log, setLog] = useState<LogRow[]>([]);
  const [box, setBox] = useState<BoxRel | null>(null);
  const [full, setFull] = useState(false);
  // La cámara solo se enciende con el kiosco corriendo.
  const { videoRef, grab, error: camError } = useCamera(full);
  const [sonidoOk, setSonidoOk] = useState(false);
  // true si se entró con la pantalla completa del navegador (no con ?kiosko=1)
  const nativeFsRef = useRef(false);
  const { ref: fillRef, height: fillHeight } = useFillHeight<HTMLDivElement>(16, 420, 1024);

  // Elegir roles al iniciar turno: el ciclo espera la respuesta de <ElegirRoles>
  // (un texto = no eligió, y por qué; null = se salió del kiosco).
  const rolesRef = useRef<((r: string[] | string | null) => void) | null>(null);
  const elegirRoles = useCallback(
    (nombre: string, roles: string[]) =>
      new Promise<string[] | string | null>((resolve) => {
        rolesRef.current = resolve;
        setView({ kind: "roles", nombre, roles });
      }),
    [],
  );
  const responderRoles = useCallback((roles: string[] | string | null) => {
    const resolve = rolesRef.current;
    rolesRef.current = null;
    resolve?.(roles);
  }, []);

  // Cada detección también mueve el recuadro.
  const hayCara = useCallback(async (vivo: () => boolean): Promise<Pick<FaceDetect, "faces" | "close_enough">> => {
    const img = grab();
    if (!img) return { faces: 0, close_enough: false };
    const d = await faceDetect(img);
    if (!vivo()) return d;
    // El back ya respondió: un error de una llamada anterior ya no aplica.
    setError("");
    setBox(d.faces && d.box_rel ? d.box_rel : null);
    return d;
  }, [grab]);

  // Ciclo del kiosko: espera cara -> "quédate quieto" (verificando cada segundo que siga ahí)
  // -> identifica -> muestra el resultado unos segundos -> vuelve a esperar.
  // En espera no se manda detect si nada se movió (ver movimiento.ts).
  const loop = useCallback(async (corrida: number) => {
    const vivo = () => corridaRef.current === corrida;
    const caseta = `${location} · ${area}`;
    const seMovio = crearDetectorMovimiento();
    let enEspera = false;
    let ultimoDetect = 0;
    while (vivo()) {
      try {
        if (enEspera) {
          const movimiento = seMovio(videoRef.current);
          if (!movimiento && performance.now() - ultimoDetect < IDLE_DETECT_MS) {
            await sleep(IDLE_MS);
            continue;
          }
        }
        ultimoDetect = performance.now();
        const d = await hayCara(vivo);
        if (!vivo()) return;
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
          const c = await hayCara(vivo);
          if (!vivo()) return;
          sigue = c.faces > 0;
          await sleep(Math.max(0, 1000 - (performance.now() - t0)));
        }
        if (!vivo()) return;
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
        if (!vivo()) return;
        if (r.box_rel) setBox(r.box_rel);
        // Ya se sabe quién es: si va a iniciar y tiene roles, los elige; luego se avisa
        // mientras se registra el turno, que tarda más.
        let roles: string[] | undefined;
        let incierto = false; // la llamada falló: no se sabe si el turno se movió
        if (r.match && r.turno?.accion === "pendiente" && r.turno.token) {
          sonar("detectado");
          if (r.turno.prevista === "inicio" && r.turno.roles?.length) {
            setBox(null);
            const elegidos = await elegirRoles(r.match.name, r.turno.roles);
            if (!vivo()) return;
            if (Array.isArray(elegidos)) roles = elegidos;
            else r = { ...r, turno: { accion: "cancelado", msg: elegidos ?? undefined } };
          }
        }
        if (r.match && r.turno?.accion === "pendiente" && r.turno.token) {
          setView({ kind: "registrando", nombre: r.match.name });
          try {
            const { turno } = await faceTurno(r.turno.token, location ?? "", area ?? "", roles);
            r = { ...r, turno };
          } catch (e) {
            incierto = true;
            // fetch lanza TypeError cuando no hubo respuesta del servidor
            const turno: FaceTurno = e instanceof TypeError ? { accion: "sin_conexion" } : { accion: "error", msg: (e as Error).message };
            r = { ...r, turno };
          }
        }
        if (r.match && r.turno) {
          const { id } = r.match;
          const fallo = fallosRef.current.get(id);
          if (r.turno.accion === "espera") {
            const falta = r.turno.seconds_left ?? Infinity;
            const hace = fallo ? (Date.now() - fallo.at) / 1000 : Infinity;
            if (falta <= FALLO_ESPERA_S) {
              // Espera corta: viene de un fallo (o ya casi acaba la larga). Se repite el motivo si se conoce.
              const conocido = fallo && hace < FALLO_ESPERA_S + 5 && fallo.caseta === caseta;
              r = { ...r, turno: conocido ? fallo.turno : { accion: "error", msg: "Espera unos segundos y vuelve a intentar." } };
            } else if (fallo?.incierto && hace < TURNO_ESPERA_S + 5) {
              // El back lo apartó, pero nunca confirmó el turno: no se afirma que quedó.
              r = { ...r, turno: { accion: "sin_conexion" } };
            }
          } else if (["otra_caseta", "error", "sin_conexion"].includes(r.turno.accion)) {
            fallosRef.current.set(id, { turno: r.turno, at: Date.now(), caseta, incierto });
          } else fallosRef.current.delete(id);
        }
        if (!vivo()) return;
        const ms = Math.round(performance.now() - t0);
        setError("");
        const res = resultadoDe(r);
        const duracion = res.tipo === "inicio" || res.tipo === "cierre" ? RESULT_MS : RESULT_FAIL_MS;
        const hora = horaCorta(new Date());
        setView({ kind: "resultado", r, ms, duracion, hora });
        sonar(res.sonido);
        if (VOZ[res.tipo]) decir(VOZ[res.tipo]!);
        // Los números para diagnosticar salen al pasar el mouse por el renglón.
        const cara = r.match ?? r.best;
        const row: LogRow = {
          hora,
          nombre: r.match?.name ?? "Persona no reconocida",
          tipo: res.tipo,
          detalle: [
            cara && `${r.match ? "parecido" : `mejor: ${cara.name}`} ${cara.score.toFixed(2)} (umbral ${r.threshold})`,
            `${ms} ms`,
            r.turno?.msg,
          ].filter(Boolean).join(" · "),
        };
        setLog((l) => [row, ...l].slice(0, 15));
        await sleep(duracion);
        if (!vivo()) return;
        setBox(null);
        setView({ kind: "pausa" });
        await sleep(PAUSE_MS);
      } catch (e) {
        if (!vivo()) return;
        setError((e as Error).message);
        await sleep(1500);
      }
    }
  }, [hayCara, grab, location, area, videoRef, elegirRoles]);

  useEffect(() => () => {
    runningRef.current = false;
    corridaRef.current++;
    responderRoles(null); // suelta el ciclo si estaba esperando roles
  }, [responderRoles]);

  const arrancar = useCallback(() => {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    loop(++corridaRef.current);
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
    corridaRef.current++;
    responderRoles(null); // si estaba eligiendo roles, el ciclo se suelta y termina
    setRunning(false);
    setError("");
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

  // ?kiosko=1 en la URL: arranca solo (p. ej. tras reiniciar la tablet), ya que se sabe la
  // caseta. Sin caseta guardada se queda en Inicio para elegirla.
  useEffect(() => {
    if (autoArranqueUsado || !location || !area) return;
    if (new URLSearchParams(window.location.search).get("kiosko") !== "1") return;
    autoArranqueUsado = true;
    setFull(true);
    arrancar();
  }, [arrancar, location, area]);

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

  const casetaTexto = [location, area].filter(Boolean).join(" · ") || "Caseta sin configurar";
  // Indicación, paso y color del marco mientras se ve la cámara.
  const guia = ((): { titulo: string; detalle: string; paso?: number; marco?: string; chico?: boolean } | null => {
    switch (view.kind) {
      case "esperando":
        return { titulo: "Mira a la cámara", detalle: "Coloca tu cara dentro del marco", paso: 1, marco: "border-[var(--c10-navy-fill)]" };
      case "acercate":
        return { titulo: "Acércate un poco", detalle: "Estás lejos de la cámara", paso: 1, marco: "border-amber-600", chico: true };
      case "perdido":
        return { titulo: "Te perdimos de vista", detalle: "Vuelve a colocarte frente a la cámara", paso: 1, marco: "border-amber-600" };
      case "quieto":
      case "identificando":
        return { titulo: "No te muevas", detalle: "Te estamos identificando…", paso: 2, marco: "border-button-primary" };
      case "registrando":
        return { titulo: `Hola, ${view.nombre}`, detalle: "Estamos guardando tu registro…", paso: 3, marco: "border-green-600" };
      case "pausa":
        return { titulo: "Listo", detalle: "Siguiente persona en un momento…" };
      case "roles":
      case "resultado":
        return null; // los muestran <ElegirRoles> y <Confirmacion>
    }
  })();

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
  }, [full]);
  const v = videoRef.current;
  const shownBox = box && v ? mapCoverBox(box, v.videoWidth, v.videoHeight, stage.w, stage.h) : null;

  // Reloj para la barra de abajo
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!full) return;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, [full]);

  if (full)
    return (
      <div className="fixed inset-0 z-[100] flex select-none flex-col bg-c10-canvas text-c10-title">
        <div className="relative flex min-h-0 flex-1 flex-col">
        {guia && <Encabezado titulo={guia.titulo} detalle={guia.detalle} />}
        {/* El <video> se queda montado y visible debajo de los resultados: si se desmonta pierde
            la cámara, y con display:none Safari lo pausa. */}
        <div className="flex min-h-0 flex-1 p-3 md:p-6">
          <div ref={stageRef} className="relative min-w-0 flex-1 overflow-hidden rounded-[20px] bg-c10-line-strong">
            <video ref={videoRef} autoPlay playsInline muted className={camError ? "hidden" : "absolute inset-0 h-full w-full object-cover -scale-x-100"} />
            {camError ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 pb-20 text-lg text-c10-secondary md:text-[22px]">
                <CameraOff className="h-24 w-24 text-c10-meta" strokeWidth={1.6} />
                Sin imagen de la cámara
              </div>
            ) : boxTone && shownBox ? (
              <FaceBox box={shownBox} tone={boxTone} />
            ) : (
              guia?.marco && (
                <div className={`absolute left-1/2 top-1/2 aspect-[34/42] -translate-x-1/2 -translate-y-1/2 ${guia.chico ? "h-[min(45%,50vw)]" : "h-[min(78%,85vw)]"}`}>
                  <Esquinas color={guia.marco} />
                </div>
              )
            )}
            {guia?.paso && !camError && !error && (
              <span className="absolute bottom-4 right-4 rounded-full bg-c10-surface px-4 py-1 text-base text-c10-title md:bottom-5 md:right-6 md:text-xl">
                Paso {guia.paso} de 3
              </span>
            )}
            {(camError || error) && (
              <BarraError>
                {camError ? "No se pudo usar la cámara. Avisa al guardia." : "Hay un problema con el kiosco. Avisa al guardia."}
                <div className="text-sm font-normal opacity-90">{camError || error}</div>
              </BarraError>
            )}
          </div>
        </div>
        {view.kind === "roles" && (
          <div className="absolute inset-0 z-20 flex bg-c10-canvas">
            <ElegirRoles nombre={view.nombre} roles={view.roles} onAceptar={responderRoles} onCancelar={responderRoles} />
          </div>
        )}
        {view.kind === "resultado" && (() => {
          const res = resultadoDe(view.r);
          return (
            <div className="absolute inset-0 z-20 flex bg-c10-canvas">
            <Confirmacion
              key={`${view.hora}-${view.ms}`}
              tipo={res.tipo}
              nombre={res.nombre}
              etiqueta={res.etiqueta}
              detalle={res.detalle}
              accion={res.accion}
              hora={res.tipo === "inicio" || res.tipo === "cierre" ? view.hora : undefined}
              duracionMs={view.duracion}
            />
            </div>
          );
        })()}
        </div>
        <Pie caseta={casetaTexto} hora={horaCorta(now)} sinSonido={running && !sonidoOk} onSalir={salir} />
      </div>
    );

  return (
    <div ref={fillRef} style={{ height: fillHeight }} className="grid gap-6 lg:grid-cols-[1fr_380px] lg:grid-rows-1 xl:grid-cols-[1fr_460px]">
      <div className={`min-w-0 p-6 ${TARJETA}`}>
        <h2 className="text-xl font-semibold tracking-[-0.02em] text-c10-title">Elige la caseta</h2>
        <p className="mb-5 mt-1.5 text-sm text-c10-meta">La cámara se activa al iniciar el kiosco.</p>
        <div className="flex max-w-[560px] flex-col gap-1.5">
          <span id="kiosko-caseta-label" className="text-[11px] font-semibold uppercase text-c10-label">
            Caseta<span className="ml-0.5 text-red-600">*</span>
          </span>
          <CasetaSelect
            location={location}
            area={area}
            onChange={(c) => {
              autoArranqueUsado = true; // si la elige a mano, el kiosco se abre con el botón
              setCaseta(c);
            }}
          />
        </div>
        <Button className={`mt-7 ${BTN_PRIMARIO}`} onClick={iniciarPantallaCompleta} disabled={!location || !area}>
          <Video /> Iniciar Kiosco
        </Button>
      </div>
      <div className={`flex min-h-0 flex-col p-6 ${TARJETA}`}>
        <div className="mb-1.5 flex items-center gap-2.5">
          <h2 className="text-xl font-semibold tracking-[-0.02em] text-c10-title">Ingresos recientes</h2>
          {log.length > 0 && (
            <Chip tono="azul" punto={false}>
              {log.length} {log.length === 1 ? "registro" : "registros"}
            </Chip>
          )}
        </div>
        {log.length === 0 ? (
          <p className="py-3 text-sm text-c10-meta">Todavía no hay ingresos desde que abriste el kiosco.</p>
        ) : (
          <ul className="min-h-0 overflow-y-auto">
            {log.map((r, i) => (
              <li key={i} title={r.detalle} className="flex items-center justify-between gap-3 border-t border-c10-sunken py-3 first:border-t-0">
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-sm font-medium text-c10-title">{r.nombre}</span>
                  <span className="text-xs text-c10-meta">{r.hora}</span>
                </span>
                <Chip tono={CHIP_LOG[r.tipo].tono}>{CHIP_LOG[r.tipo].text}</Chip>
              </li>
            ))}
          </ul>
        )}
      </div>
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
      <div className="min-h-[calc(100vh-64px)] bg-c10-canvas p-3 md:p-6">
        <div className={`flex min-h-[60vh] flex-col items-center justify-center gap-3.5 p-6 text-center ${TARJETA}`}>
          <div className="flex h-[72px] w-[72px] items-center justify-center rounded-[20px] bg-c10-sunken text-c10-meta">
            <Lock className="h-[34px] w-[34px]" />
          </div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-c10-title">No tienes acceso al kiosco facial</h1>
          <p className="text-base text-c10-secondary">Pide a tu administrador que te asigne el menú en Configuración › Menús.</p>
        </div>
      </div>
    );
  const pestana = (m: Mode, texto: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === m}
      onClick={() => setMode(m)}
      className={`h-full border-l border-c10-line px-3.5 text-sm transition-colors first:border-l-0 ${
        mode === m ? "bg-button-primary font-semibold text-white" : "bg-c10-surface font-medium text-c10-secondary hover:bg-c10-sunken hover:text-c10-title"
      }`}
    >
      {texto}
    </button>
  );
  return (
    <div className="min-h-[calc(100vh-64px)] bg-c10-canvas">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-4 p-3 md:px-6 md:pb-6 md:pt-5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-c10-title">Kiosco facial</h1>
          {puedeKiosko && puedeRegistro && (
            <div role="tablist" className="inline-flex h-10 overflow-hidden rounded-lg border border-c10-line">
              {pestana("kiosko", "Kiosco")}
              {pestana("registro", "Registrar rostros")}
            </div>
          )}
        </div>
        {/* Cada modo abre y cierra su propia cámara */}
        {mode === "kiosko" ? <Kiosko /> : <RegistroRostro />}
      </div>
    </div>
  );
}
