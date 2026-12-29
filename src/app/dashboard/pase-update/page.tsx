"use client";

import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
} from "@/components/ui/form";
import { toast } from "sonner";
import { useGetCatalogoPaseNoJwt, PermisoCertificacion } from "@/hooks/useGetCatologoPaseNoJwt";
import { Equipo, Vehiculo } from "@/lib/update-pass";
import { EntryPassModal2 } from "@/components/modals/add-pass-modal-2";
import { useUpdateAccessPass } from "@/hooks/useUpdatePass";
import { useHaySubidasEnCurso } from "@/hooks/useUploadImage";
import LoadImage, { Imagen } from "@/components/upload-Image";
import LoadFile from "@/components/upload-file";
import { Switch } from "@/components/ui/switch";
import { Check, Loader2, ArrowLeft } from "lucide-react";
import { useGetPdf } from "@/hooks/usetGetPdf";
import { descargarPdfPase } from "@/lib/download-pdf";
import Image from "next/image";
import { PaseVehiculosSection } from "@/components/pase-vehiculos-section";
import { PaseEquiposSection } from "@/components/pase-equipos-section";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { formatEquipos, formatVehiculos, imprimirYDescargarPDF, isHabilitado, isVehiculoHabilitado, normalizeText, prefijoToCountry } from "@/lib/utils";
import { getPdfMulti } from "@/lib/get-pdf-multi";
import Swal from "sweetalert2";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import AvisoPrivacidad from "@/components/modals/aviso-priv-eng";
import { useLogoPaseStore } from "@/store/useLogoPaseStore";
// import { API_ENDPOINTS } from "@/config/api";
import { getGoogleWalletPassUrl, getImgPassUrl } from "@/lib/endpoints";
import MiembrosPase, { Miembro } from "@/components/miembros-del-pase";
import PaseDetalleSoloLectura, { estatusSoloLectura } from "@/components/pase-detalle-solo-lectura";
import type { CountryCode } from "libphonenumber-js";
import PhoneInput from "react-phone-number-input";
import "react-phone-number-input/style.css";
import { useMenuStore } from "@/store/useGetMenuStore";
import { MapPin, CalendarDays, User, Users, QrCode, Download, Info } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import FirmaReglasAcceso, { FirmaValue } from "@/components/reglas-de-acceso";
const grupoEquipos = z
  .array(
    z.object({
      nombre: z.string().optional(),
      modelo: z.string().optional(),
      marca: z.string().optional(),
      color: z.string().optional(),
      tipo: z.string().optional(),
      serie: z.string().optional(),
    }),
  )
  .optional();

const grupoVehiculos = z
  .array(
    z.object({
      tipo: z.string().optional(),
      marca: z.string().optional(),
      modelo: z.string().optional(),
      estado: z.string().optional(),
      placas: z.string().optional(),
      color: z.string().optional(),
    }),
  )
  .optional();

const createSchema = (requireFoto: boolean, requireIden: boolean) =>
  z
    .object({
      grupo_equipos: grupoEquipos,
      grupo_vehiculos: grupoVehiculos,

      walkin_fotografia: z
        .array(
          z.object({
            file_url: z.string(),
            file_name: z.string(),
          }),
        )
        .default([]),

      walkin_identificacion: z
        .array(
          z.object({
            file_url: z.string(),
            file_name: z.string(),
          }),
        )
        .default([]),

      status_pase: z.string().optional(),
      folio: z.string().optional(),
      account_id: z.number().optional(),

      nombre: z.string().nullable().optional(),
      ubicacion: z.string().nullable().optional(),
      email: z.string().nullable().optional(),
      telefono: z.string().nullable().optional(),
      acompanantes: z.array(z.any()).optional().default([]),
      acepto_aviso_privacidad: z.boolean().refine((val) => val === true, {
        message: "Debes aceptar el aviso de privacidad",
      }),
    })
    .superRefine((data, ctx) => {
      if (
        requireFoto &&
        (!data.walkin_fotografia || data.walkin_fotografia.length === 0)
      ) {
        ctx.addIssue({
          path: ["walkin_fotografia"],
          message: "La fotografía es obligatoria",
          code: z.ZodIssueCode.custom,
        });
      }

      if (
        requireIden &&
        (!data.walkin_identificacion || data.walkin_identificacion.length === 0)
      ) {
        ctx.addIssue({
          path: ["walkin_identificacion"],
          message: "La identificación es obligatoria",
          code: z.ZodIssueCode.custom,
        });
      }
    });

export type formatData = z.infer<ReturnType<typeof createSchema>>;

export type PermisoCertificacionArchivos = {
  foto: Imagen[];
  documento: Imagen[];
};

function PermisoCertificacionCard({
  permiso,
  archivos,
  onFotoChange,
  onDocumentoChange,
  accountId,
}: {
  permiso: PermisoCertificacion;
  archivos: PermisoCertificacionArchivos;
  onFotoChange: Dispatch<SetStateAction<Imagen[]>>;
  onDocumentoChange: Dispatch<SetStateAction<Imagen[]>>;
  accountId?: number;
}) {
  const [modoCarga, setModoCarga] = useState<"imagen" | "documento">("imagen");
  // Cambiar de modo a media subida desmonta el campo y permitiría subir otra
  // foto encima: la última en terminar borraría a la otra.
  const haySubidas = useHaySubidasEnCurso();
  const vigenciaTexto = [permiso.vigencia_certificado, permiso.vigencia_certificado_en]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-slate-800">{permiso.nombre_permiso}</p>
          {vigenciaTexto && (
            <p className="text-xs text-slate-500 mt-1">Vigencia: {vigenciaTexto}</p>
          )}
          {(permiso.requerimientos_pase?.length ?? 0) > 0 && (
            <ul className="mt-2 space-y-1">
              {permiso.requerimientos_pase!.map((req, i) => (
                <li key={i} className="text-xs text-slate-600 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" />
                  {req}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex items-center gap-2 mr-4 mb-5">
          <span className={`text-xs font-medium ${modoCarga === "imagen" ? "text-blue-600" : "text-slate-400"}`}>
            Imagen
          </span>
          <Switch
            checked={modoCarga === "documento"}
            disabled={haySubidas}
            onCheckedChange={(checked) => setModoCarga(checked ? "documento" : "imagen")}
            className="data-[state=checked]:bg-blue-600 data-[state=unchecked]:bg-slate-200"
          />
          <span className={`text-xs font-medium ${modoCarga === "documento" ? "text-blue-600" : "text-slate-400"}`}>
            Documento
          </span>
        </div>
        <div className="sm:w-56 shrink-0">
          {modoCarga === "imagen" ? (
            <LoadImage
              id={`permiso-${permiso.nombre_permiso}-foto`}
              titulo="Imagen"
              imgArray={archivos.foto}
              setImg={onFotoChange}
              showWebcamOption={true}
              facingMode="environment"
              accountId={accountId}
            />
          ) : (
            <LoadFile
              id={`permiso-${permiso.nombre_permiso}-documento`}
              titulo="Documento"
              docArray={archivos.documento}
              setDocs={onDocumentoChange}
              limit={10}
            />
          )}
        </div>
      </div>
    </div>
  );
}

const PaseUpdate = () => {
  const [id, setUserId] = useState("");
  const [showIneIden, setShowIneIden] = useState<string[] | undefined>([]);
  const [account_id, setAccount_id] = useState<number>(0);
  const [enablePdf, setEnablePdf] = useState(false);
  const [enableInfo, setEnableInfo] = useState(false);
  const { data: responsePdf } = useGetPdf(account_id, id, enablePdf);
  const { updatePassMutation, isLoadingUpdate } = useUpdateAccessPass();
  const haySubidas = useHaySubidasEnCurso();
  const {
    data: dataCatalogos,
    isLoading: loadingDataCatalogos,
    error,
    refetch: refetchDataCatalogos,
  } = useGetCatalogoPaseNoJwt(account_id, id, enableInfo);
  const setLogoUrl = useLogoPaseStore((s) => s.setLogoUrl);
  const [isSuccess, setIsSuccess] = useState(false);
  const [modalData, setModalData] = useState<any>(null);
  const [urlImgPass, setUrlImgPass] = useState<string>("");
  const [urlGooglePass, setUrlGooglePass] = useState<string>("");
  const [loadingImgPass, setLoadingImgPass] = useState(false);
  const downloadUrl = responsePdf?.response?.data?.data?.download_url;
  const showFoto = showIneIden?.includes("foto") ?? false;
  const showIden = showIneIden?.includes("iden") ?? false;
  const requireFoto =
    showFoto && isHabilitado(dataCatalogos?.pass_selected?.habilitar_fotografia);
  const requireIden =
    showIden && isHabilitado(dataCatalogos?.pass_selected?.habilitar_identificacion);
  const [miembrosAcompanantes, setMiembrosAcompanantes] = useState<Miembro[]>([]);
  const [permisosCertificacionesFiles, setPermisosCertificacionesFiles] = useState<
    Record<string, PermisoCertificacionArchivos>
  >({});
  const handlePermisoArchivoChange = (
    nombrePermiso: string,
    campo: keyof PermisoCertificacionArchivos,
    action: SetStateAction<Imagen[]>,
  ) => {
    setPermisosCertificacionesFiles((prev) => {
      const current = prev[nombrePermiso] ?? { foto: [], documento: [] };
      const next = typeof action === "function" ? action(current[campo]) : action;
      return { ...prev, [nombrePermiso]: { ...current, [campo]: next } };
    });
  };

  // El catálogo puede traer permisos duplicados (mismo nombre_permiso exacto
  // repetido) — se deduplica aquí, quedándose con la primera aparición, para
  // no romper el key de React ni el estado de archivos (que se indexa por
  // nombre_permiso, así que dos entradas iguales compartirían slot).
  const permisosCertificacionesUnicos = useMemo(() => {
    const vistos = new Set<string>();
    return (dataCatalogos?.permisos_certificaciones ?? []).filter((p) => {
      if (vistos.has(p.nombre_permiso)) return false;
      vistos.add(p.nombre_permiso);
      return true;
    });
  }, [dataCatalogos?.permisos_certificaciones]);

  const [ocrFotoResult, setOcrFotoResult] = useState<any>(null);
  const [ocrIdenResult, setOcrIdenResult] = useState<any>(null);
  const { grupoRequisitos } = useMenuStore();
  const [defaultCountry, setDefaultCountry] = useState<CountryCode>("MX");
  // const [copiedPadre, setCopiedPadre] = useState(false);

  // Estos tres solo se editan cuando el pase está "en proceso" Y o bien es un
  // pase vinculado (pertenece a un pase padre, o sea trae link_padre), o bien
  // todavía no tiene nombre: un pase sin nombre está por completar y no se
  // puede activar así, de modo que el invitado tiene que poder capturarlo.
  // En cualquier otro caso se sigue mostrando el texto normal.
  const [nombrePaseEdit, setNombrePaseEdit] = useState("");
  const [emailPaseEdit, setEmailPaseEdit] = useState("");
  const [telefonoPaseEdit, setTelefonoPaseEdit] = useState("");
  const puedeEditarDatosPase =
    Boolean(dataCatalogos?.pass_selected?.link_padre) ||
    !dataCatalogos?.pass_selected?.nombre?.trim();

  // Pase individual: no pertenece a un pase padre ni tiene pases hijos
  // (acompañantes). Ahí no aplica la nota "El acompañante trae:".
  const esPaseIndividual =
    !dataCatalogos?.pass_selected?.url_padre &&
    !dataCatalogos?.pass_selected?.link_padre &&
    (dataCatalogos?.pass_selected?.acompanantes_grupo?.length ?? 0) === 0;

  useEffect(() => {
    if (dataCatalogos?.pass_selected) {
      setNombrePaseEdit(dataCatalogos.pass_selected.nombre || "");
      setEmailPaseEdit(dataCatalogos.pass_selected.email || "");
      setTelefonoPaseEdit(dataCatalogos.pass_selected.telefono || "");
    }
  }, [dataCatalogos]);

  // Si la cuenta trae su propio logo, HeaderPase (en el layout de esta ruta)
  // lo muestra en vez del logo default de Clave10. Se limpia al desmontar
  // para que no se quede pegado si se navega a otra ruta que use el mismo
  // layout (registro-ingreso/reset) sin haber recibido su propio logo.
  useEffect(() => {
    setLogoUrl(dataCatalogos?.logotipo_pase?.file_url || null);
    return () => setLogoUrl(null);
  }, [dataCatalogos?.logotipo_pase?.file_url, setLogoUrl]);

  useEffect(() => {
    if (!dataCatalogos?.pass_selected?.ubicacion?.length || !grupoRequisitos?.length) return;

    const ubicacionNombre = dataCatalogos.pass_selected.ubicacion[0] ?? "";

    const requisito = grupoRequisitos.find(
      (r) => normalizeText(r.ubicacion) === normalizeText(ubicacionNombre)
    );

    if (requisito?.prefijo_telefonico) {
      const country = prefijoToCountry[String(requisito.prefijo_telefonico)] ?? "MX";
      setDefaultCountry(country as CountryCode);
    } else {
      setDefaultCountry("MX");
    }
  }, [dataCatalogos, grupoRequisitos]);

  // El OCR puede llegar con distinta profundidad de anidación según el
  // endpoint: a veces el objeto real vive en response.data.data (persona),
  // otras veces directo en response.data como array (identificación).
  // Probamos varias rutas candidatas y nos quedamos con la primera que
  // exista; si resulta ser un array, tomamos su primer elemento.
  const unwrapOcrResult = (result: any) => {
    const candidates = [
      result?.response?.data?.data,
      result?.response?.data,
      result?.data?.data,
      result?.data,
      result,
    ];
    const found = candidates.find((c) => c !== undefined && c !== null);
    if (!found) return null;
    return Array.isArray(found) ? (found[0] ?? null) : found;
  };

  const handleOcrFotografia = (result: any) => {
    setOcrFotoResult(unwrapOcrResult(result));
  };
  const handleOcrIdentificacion = (result: any) => {
    setOcrIdenResult(unwrapOcrResult(result));
  };

  const [errorFotografia, setErrorFotografia] = useState("");
  const [errorIdentificacion, setErrorIdentificacion] = useState("");

  const [equipos, setEquipos] = useState<Equipo[]>([]);
  const [vehicles, setVehiculos] = useState<Vehiculo[]>([]);
  // Nota informativa que declara el propio acompañante: qué trae consigo
  // ("vehiculo"/"equipo"), solo para que el guardia lo tenga como referencia.
  const [equipoVehiculoAcompanante, setEquipoVehiculoAcompanante] = useState<string[]>([]);

  const [mostrarAviso, setMostrarAviso] = useState(false);
  const [radioSelected, setRadioSelected] = useState("3 meses");

  // --- NUEVO: paso intermedio de "Reglas de acceso + Firma" ---
  // Cuando el pase trae documento y/o video de condiciones de servicio, al
  // dar "Siguiente" en el primer paso ya no se abre el modal de confirmación
  // directo: primero se muestra esta pantalla (contenido de reglas + firma
  // obligatoria) y hasta que se firme se puede continuar al modal.
  const [mostrarFirmaReglas, setMostrarFirmaReglas] = useState(false);
  const [pendingFormattedData, setPendingFormattedData] = useState<any>(null);
  const [firmaReglasAcceso, setFirmaReglasAcceso] = useState<FirmaValue>({
    file_url: "",
    file_name: "",
  });

  // --- Navegación tipo "ancla": abrir Aviso de Privacidad empuja una entrada
  // al historial del navegador. Así, si el usuario presiona "atrás", en vez
  // de salir de la página, se dispara `popstate` y solo cerramos el overlay
  // actual (regresando a la vista del pase).
  useEffect(() => {
    const handlePopState = () => {
      setMostrarAviso(false);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const openAviso = () => {
    window.history.pushState({ modal: "aviso-privacidad" }, "");
    setMostrarAviso(true);
  };

  const closeAviso = () => {
    // Quitamos la entrada del historial que empujamos al abrir, para que
    // "atrás"/"adelante" se mantengan consistentes sin importar si el
    // usuario cerró con el botón de "atrás" del navegador o con la UI.
    window.history.back();
  };

  // AvisoPrivacidad recibe `setMostrarAviso` como si fuera un
  // Dispatch<SetStateAction<boolean>> normal. Este wrapper intercepta esas
  // llamadas (tanto setMostrarAviso(true) como setMostrarAviso(false)) y las
  // redirige a openAviso/closeAviso, sin tener que tocar el componente
  // AvisoPrivacidad por dentro.
  const setMostrarAvisoConHistory: Dispatch<SetStateAction<boolean>> = (value) => {
    const next = typeof value === "function"
      ? (value as (prev: boolean) => boolean)(mostrarAviso)
      : value;
    if (next) {
      openAviso();
    } else {
      closeAviso();
    }
  };

  const formSchema = useMemo(
    () => createSchema(requireFoto, requireIden),
    [requireFoto, requireIden],
  );

  const vehiculoHabilitado = isVehiculoHabilitado(dataCatalogos?.pass_selected?.habilitar_vehiculo);

  // Detecta si la nota "El acompañante trae:" cambió respecto a lo ya
  // guardado, para poder habilitar el botón "Actualizar" del pase activo
  // aunque no se hayan agregado vehículos/equipos con detalle.
  const equipoVehiculoAcompananteCambio =
    JSON.stringify([...equipoVehiculoAcompanante].sort()) !==
    JSON.stringify([...(dataCatalogos?.pass_selected?.equipo_vehiculo_acompanante ?? [])].sort());

  // "Reglas de acceso" tiene dos fuentes independientes que regresa el
  // backend: el PDF (documento_de_condiciones_de_servicio, llega como array
  // [{file_name, file_url}]) y un video (url_de_condiciones_de_servicio,
  // que es un link de YouTube, no un archivo de video directo).
  const reglasAccesoPdfUrl =
    dataCatalogos?.documento_de_condiciones_de_servicio?.[0]?.file_url || "";
  // El texto de "descripción" (condiciones de servicio) a veces llega como
  // una plantilla genérica con placeholders sin llenar en el CMS, como
  // "[FECHA]". Lo reemplazamos aquí por la fecha de hoy en vez de requerir
  // que alguien edite el texto manualmente cada día.
  const hoyFormateado = new Date().toLocaleDateString("es-MX", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const reglasAccesoDescripcion = (
    dataCatalogos?.desc_condiciones_servicio || ""
  ).replace(/\[FECHA\]/gi, hoyFormateado);

  // Los navegadores no pueden mostrar .doc/.docx/.ppt/.xls directo en un
  // <iframe> (solo PDFs). Para esos casos, envolvemos la URL con el visor
  // de Google Docs, que sí sabe renderizarlos (requiere que el archivo sea
  // accesible públicamente por URL, como es el caso de Backblaze aquí).
  // Google Docs Viewer (docs.google.com/gview) manda X-Frame-Options:
  // sameorigin y rechaza mostrarse dentro de nuestro <iframe>. El visor de
  // Office Online de Microsoft sí permite embeberse y soporta los mismos
  // formatos (doc, docx, xls, ppt, etc.) a partir de una URL pública.
  const getDocumentViewerUrl = (url: string): string => {
    if (!url) return url;
    const isPdf = url.toLowerCase().split("?")[0].endsWith(".pdf");
    if (isPdf) return url;
    return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`;
  };

  const reglasAccesoPdfViewerUrl = getDocumentViewerUrl(reglasAccesoPdfUrl);
  const reglasAccesoVideoUrlRaw = dataCatalogos?.url_de_condiciones_de_servicio || "";

  // Convierte un link de YouTube (watch?v=... o youtu.be/...) a su URL de
  // embed, para poder mostrarlo en un <iframe>. Si no es de YouTube (o no
  // se puede parsear), regresa la URL tal cual por si ya es un embed válido.
  const getYoutubeEmbedUrl = (url: string): string => {
    try {
      const u = new URL(url);
      let videoId = "";
      if (u.hostname.includes("youtu.be")) {
        videoId = u.pathname.slice(1);
      } else if (u.hostname.includes("youtube.com")) {
        videoId = u.searchParams.get("v") || "";
      }
      return videoId ? `https://www.youtube.com/embed/${videoId}` : url;
    } catch {
      return url;
    }
  };

  const reglasAccesoVideoUrl = reglasAccesoVideoUrlRaw
    ? getYoutubeEmbedUrl(reglasAccesoVideoUrlRaw)
    : "";

  // Si el pase no trae ni documento ni video, no hay nada que "leer y
  // firmar" — el flujo se salta el paso intermedio directo al modal.
  const tieneReglasDeAcceso = Boolean(reglasAccesoPdfUrl || reglasAccesoVideoUrl);

  useEffect(() => {
    if (dataCatalogos) {
      setEquipos(dataCatalogos.pass_selected?.grupo_equipos ?? []);
      setVehiculos(dataCatalogos.pass_selected?.grupo_vehiculos ?? []);
      setEquipoVehiculoAcompanante(dataCatalogos.pass_selected?.equipo_vehiculo_acompanante ?? []);
    }
  }, [dataCatalogos]);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      grupo_vehiculos: [],
      grupo_equipos: [],
      status_pase: "Activo",
      walkin_fotografia: [],
      walkin_identificacion: [],
      folio: "",
      account_id: 0,
      nombre: "",
      ubicacion: "",
      email: "",
      telefono: "",
      acepto_aviso_privacidad: false,
      acompanantes:[]
    },
  });

  useEffect(() => {
    form.trigger();
  }, [form, requireFoto, requireIden]);

  const onDescargarPNG = async (imgUrl: string) => {
    try {
      const response = await fetch(imgUrl);
      if (!response.ok) throw new Error("No se pudo obtener la imagen");

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = url;
      a.download = "pase.png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("¡Pase descargado correctamente!");
    } catch (error) {
      toast.error("Error al descargar la imagen: " + error);
    }
  };

  const handleDescargarAcompanante = async (m: Miembro) => {
    const record_id = m.id; // viene de a.qr_code en el mapeo de acompanantes_grupo
    if (!record_id) {
      toast.error("No hay pase disponible para este acompañante", {
        style: { background: "#dc2626", color: "#fff", border: "none" },
      });
      return;
    }
    try {
      toast.loading("Obteniendo pase del acompañante...", {
        style: { background: "#fff", color: "#000", border: "1px solid #e5e7eb" },
      });
      const data = await getImgPassUrl(account_id, record_id);
      const url = data?.response?.data || "";
      if (url) {
        await onDescargarPNG(url);
      } else {
        toast.error("No hay pase disponible", {
          style: { background: "#dc2626", color: "#fff", border: "none" },
        });
      }
      toast.dismiss();
    } catch (error) {
      console.log(error);
      toast.error("Error al obtener el pase del acompañante", {
        style: { background: "#dc2626", color: "#fff", border: "none" },
      });
      toast.dismiss();
    } finally {
      // setLoadingImgAcompananteId(null);
    }
  };

  // Mismo servicio usado en accesos/page.tsx cuando el ingreso trae
  // acompañantes: get_pdf_multi regresa un solo PDF ya mergeado (titular +
  // acompañantes), armado de forma asíncrona por el backend (hasta ~2 min).
  const imprimirPaseMultiple = async (recordIds: string[]) => {
    const respuesta = await getPdfMulti(recordIds, account_id);
    const data = respuesta.response?.data;
    if (!data) throw new Error("No se pudo obtener el PDF combinado");
    if ("error" in data) throw new Error(data.error);
    if ("status_code" in data) throw new Error(data.data || "No hay registros para ser descargados.");
    await imprimirYDescargarPDF(data.path);
  };

  const handleClickImgButton = async () => {
    const record_id = dataCatalogos?.pass_selected?._id;
    const acompanantesGrupo = dataCatalogos?.pass_selected?.acompanantes_grupo ?? [];
    const idsAcompanantes = acompanantesGrupo
      .map((a) => a.qr_code)
      .filter((qr): qr is string => !!qr);
    // Solo se usa el PDF combinado si TODOS los acompañantes tienen un
    // qr_code real (= _id de Mongo); si falta alguno, se cae al flujo normal
    // (PNG del titular) en vez de mandar un record_id inválido a get_pdf_multi.
    const tieneAcompanantesDescargables =
      acompanantesGrupo.length > 0 && idsAcompanantes.length === acompanantesGrupo.length;

    if (tieneAcompanantesDescargables && record_id) {
      setLoadingImgPass(true);
      Swal.fire({
        title: "Preparando documento",
        html: "Generando PDF con acompañantes, esto puede tardar hasta 2 minutos...",
        allowOutsideClick: false,
        allowEscapeKey: false,
        didOpen: () => Swal.showLoading(),
      });
      try {
        await imprimirPaseMultiple([record_id, ...idsAcompanantes]);
      } catch (error) {
        toast.error(`Error al obtener el documento: ${error}`, {
          style: { background: "#dc2626", color: "#fff", border: "none" },
        });
      } finally {
        Swal.close();
        setLoadingImgPass(false);
      }
      return;
    }

    const passImg = dataCatalogos?.pass_selected?.pdf_to_img;
    if (urlImgPass) {
      onDescargarPNG(urlImgPass);
      return;
    } else if (passImg) {
      onDescargarPNG(passImg[0].file_url);
      return;
    }
    if (!record_id) {
      toast.error("No hay pase disponible", {
        style: {
          background: "#dc2626",
          color: "#fff",
          border: "none",
        },
      });
      return;
    }
    try {
      setLoadingImgPass(true);
      toast.loading("Obteniendo tu pase...", {
        style: {
          background: "#000",
          color: "#fff",
          border: "none",
        },
      });
      const data = await getImgPassUrl(account_id, record_id);
      const url = data?.response?.data || "";
      if (url) {
        setUrlImgPass(url);
        onDescargarPNG(url);
        setLoadingImgPass(false);
      } else {
        toast.error("No hay pase disponible", {
          style: {
            background: "#dc2626",
            color: "#fff",
            border: "none",
          },
        });
      }
      toast.dismiss();
      setLoadingImgPass(false);
    } catch (error) {
      console.log(error);
      toast.error("Error al obtener pase", {
        style: {
          background: "#dc2626",
          color: "#fff",
          border: "none",
        },
      });
      toast.dismiss();
      setLoadingImgPass(false);
    }
  };

  useEffect(() => {
    if (error) {
      toast.error(error.message, {
        style: {
          background: "#dc2626",
          color: "#fff",
          border: "none",
        },
      });
    }
  }, [error]);

  const handleClickGoogleButton = async () => {
    const record_id = dataCatalogos?.pass_selected?._id;
    const google_pass_url =
      dataCatalogos?.pass_selected?.google_wallet_pass_url;

    if (google_pass_url || urlGooglePass) {
      window.open(google_pass_url || urlGooglePass, "_blank");
      return;
    }

    if (!record_id) {
      toast.error("No hay pase disponible", {
        style: {
          background: "#dc2626",
          color: "#fff",
          border: "none",
        },
      });
      return;
    }
    try {
      toast.loading("Obteniendo tu pase...", {
        style: {
          background: "#000",
          color: "#fff",
          border: "none",
        },
      });
      const data = await getGoogleWalletPassUrl(account_id, record_id);
      const url = data?.response?.data?.google_wallet_url || "";
      if (url) {
        setUrlGooglePass(url);
        window.open(url, "_blank");
      } else {
        toast.error("No hay pase disponible", {
          style: {
            background: "#dc2626",
            color: "#fff",
            border: "none",
          },
        });
      }
      toast.dismiss();
    } catch (error) {
      console.log(error);
      toast.error("Error al obtener pase", {
        style: {
          background: "#dc2626",
          color: "#fff",
          border: "none",
        },
      });
      toast.dismiss();
    }
  };

  const normalizeImageField = (value: unknown): Imagen[] | undefined => {
    if (!value) return undefined;
    if (Array.isArray(value)) return value.length > 0 ? value : undefined;
    if (typeof value === "string" && value.trim() !== "") {
      return [{ file_url: value, file_name: "foto" }];
    }
    return undefined;
  };

  // Se ejecuta al dar "Siguiente" en el primer paso. Arma el payload igual
  // que antes; la diferencia es que, si el pase tiene reglas de acceso
  // (documento y/o video), en vez de abrir el modal de confirmación directo
  // se guarda el payload en `pendingFormattedData` y se muestra el paso de
  // firma. El modal solo se abre una vez que esa firma se complete.
  const onSubmit = (data: z.infer<typeof formSchema>) => {
    // Sin nombre el pase no se puede activar, se pide antes de continuar.
    if (puedeEditarDatosPase && !nombrePaseEdit.trim()) {
      toast.error("Escribe el nombre del visitante para continuar");
      return;
    }
    const formattedData = {
      grupo_vehiculos: vehicles,
      grupo_equipos: equipos,
      equipo_vehiculo_acompanante: equipoVehiculoAcompanante,
      status_pase: data.status_pase || "",
      walkin_fotografia: data.walkin_fotografia ?? [],
      walkin_identificacion: data.walkin_identificacion ?? [],
      folio: id,
      account_id: account_id,
      nombre: nombrePaseEdit || dataCatalogos?.pass_selected?.nombre || "",
      ubicacion: dataCatalogos?.pass_selected?.ubicacion || [],
      email: emailPaseEdit || dataCatalogos?.pass_selected?.email || "",
      // "telefono" es para que el modal de confirmación lo pueda mostrar;
      // "telefono_pase" es la key que espera el backend en el submit.
      telefono: telefonoPaseEdit || dataCatalogos?.pass_selected?.telefono || "",
      telefono_pase: telefonoPaseEdit || dataCatalogos?.pass_selected?.telefono || "",
      acepto_aviso_privacidad: data.acepto_aviso_privacidad,
      conservar_datos_por: radioSelected,
      permisos_certificaciones: permisosCertificacionesUnicos.map((p) => ({
        nombre_del_permiso: p.nombre_permiso,
        foto: permisosCertificacionesFiles[p.nombre_permiso]?.foto ?? [],
        documento: permisosCertificacionesFiles[p.nombre_permiso]?.documento ?? [],
      })),
      acompanantes:dataCatalogos?.pass_selected?.acompanantes,
      acompanantes_grupo: miembrosAcompanantes.map((m) => ({
        qr_code:m.id,
        nombre: m.nombre,
        email: m.email,
        telefono: m.telefono,
        // m.foto / m.identificacion ya vienen como Imagen[] (normalizeImageField
        // los arma así al leer dataCatalogos) — antes se re-envolvían como si
        // m.foto fuera un string de URL, mandando el arreglo completo como
        // file_url (por eso <Image> tronaba con "missing required src").
        foto: m.foto ?? [],
        identificacion: m.identificacion ?? [],
      })),
    };

    if (tieneReglasDeAcceso) {
      setPendingFormattedData(formattedData);
      setFirmaReglasAcceso({ file_url: "", file_name: "" });
      setMostrarFirmaReglas(true);
      return;
    }

    setModalData(formattedData);
    setIsSuccess(true);
  };

  // Se ejecuta al dar "Siguiente" en el nuevo paso de Reglas de acceso +
  // Firma, una vez que la firma ya está lista. Toma el payload que se dejó
  // pendiente en el primer paso, le agrega firma_reglas_de_acceso, y recién
  // ahí abre el modal de confirmación.
  const handleContinuarConFirma = () => {
    if (!firmaReglasAcceso.file_url) return;
    setModalData({
      ...pendingFormattedData,
      firma_reglas_de_acceso: firmaReglasAcceso,
    });
    setMostrarFirmaReglas(false);
    setIsSuccess(true);
  };

  // Actualiza solo grupo_vehiculos/grupo_equipos, directo al servicio
  // update_pass — a diferencia del flujo de "completar pase" (onSubmit),
  // este botón no abre el modal de confirmación ni manda el resto de los
  // campos del pase.
  const handleActualizarVehiculosEquipos = () => {
    updatePassMutation.mutate(
      {
        access_pass: {
          grupo_vehiculos: vehicles,
          grupo_equipos: equipos,
          equipo_vehiculo_acompanante: equipoVehiculoAcompanante,
        },
        id,
        account_id,
      },
      {
        onSuccess: () => {
          // Ya se guardaron — vaciar el colapse para que no se vuelvan a
          // mandar como si fueran nuevos en el siguiente "Actualizar".
          setVehiculos([]);
          setEquipos([]);
          // useGetCatalogoPaseNoJwt queda enabled:false después de la carga
          // inicial (ver el efecto que hace setEnableInfo(false)) —
          // invalidateQueries no fuerza refetch en una query deshabilitada,
          // por eso "ya registrados" no se actualizaba. refetch() sí ignora
          // enabled y trae los datos frescos.
          refetchDataCatalogos();
        },
      },
    );
  };

  useEffect(() => {
    if (form.formState.errors) {
      console.log("error", form.formState.errors);
    }
  }, [form.formState.errors]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const valores = window.location.search;
      const urlParams = new URLSearchParams(valores);
      const docsRaw = urlParams.get("docs") ?? "";
      const docs = docsRaw.replace(/[^a-zA-Z-]/g, "");
      setShowIneIden(docs.split("-").filter(Boolean));
      const getId= urlParams.get("id") ?? ""
      setUserId(getId);
      let acc = parseInt(urlParams.get("user") ?? "") || 0;
      if (!acc) {
        acc = Number(window.localStorage.getItem("userId_soter"));
      }
      setAccount_id(acc);
      setEnableInfo(true);
    }
  }, []);

  useEffect(() => {
    if (id && account_id && enableInfo) {
      setEnableInfo(false);
    }
  }, [id, account_id, enableInfo]);

  useEffect(() => {
    if (dataCatalogos?.pass_selected) {
      const grupo = dataCatalogos?.pass_selected?.acompanantes_grupo ?? [];

      const rows: Miembro[] = grupo.map((a) => ({
        id: a.qr_code || (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`),
        nombre: a.nombre_acompanante ?? "",
        email: a.email_acompanante ?? "",
        telefono: a.telefono_acompanante ?? "",
        estatus: a.estatus ?? "",
        foto: normalizeImageField(a.foto),
        identificacion: normalizeImageField(a.identificacion),
        link: a.link ?? "",
        url_hijo: a.url_hijo ?? "",
      }));

      setMiembrosAcompanantes(rows);

      // Foto/identificación que el pase ya trae (p. ej. un acompañante al que se
      // las cargaron al crear el pase): se precargan para no pedirlas de nuevo.
      // Solo si el campo está vacío, para no pisar lo que el visitante ya subió.
      const precargar = (campo: "walkin_fotografia" | "walkin_identificacion", valor: unknown) => {
        const archivos = (normalizeImageField(valor) ?? [])
          .filter((a) => a.file_url)
          .map((a) => ({ file_url: a.file_url!, file_name: a.file_name ?? "" }));
        if (archivos.length && !(form.getValues(campo)?.length)) {
          form.setValue(campo, archivos, { shouldValidate: true });
        }
      };
      precargar("walkin_fotografia", dataCatalogos.pass_selected.foto);
      precargar("walkin_identificacion", dataCatalogos.pass_selected.identificacion);
    }
  }, [dataCatalogos]);

  useEffect(() => {
    // El back ya no duplica grupo_vehiculos/grupo_equipos en update_pass, así
    // que se puede precargar directo lo que el pase ya trae en la lista
    // editable (con el formato correcto, que difiere del shape crudo).
    // Siempre resetea (con ?? [] si no hay datos) — si solo se llamara
    // setEquipos/setVehiculos cuando el campo viene con datos, un refetch
    // sin grupo_equipos/grupo_vehiculos dejaría el estado anterior pegado.
    if (dataCatalogos?.pass_selected?.estatus === "activo") {
      setEquipos(formatEquipos(dataCatalogos.pass_selected.grupo_equipos ?? []));
      setVehiculos(formatVehiculos(dataCatalogos.pass_selected.grupo_vehiculos ?? []));
    }
  }, [dataCatalogos?.pass_selected]);

  useEffect(() => {
    if (errorFotografia === "-" && errorIdentificacion === "-") {
      setIsSuccess(true);
    } else {
      setIsSuccess(false);
    }
  }, [errorFotografia, errorIdentificacion]);

  useEffect(() => {
    if (downloadUrl) {
      onDescargarPDF(downloadUrl);
      setEnablePdf(false);
      toast.success("¡PDF descargado correctamente!");
    }
  }, [downloadUrl]);

  async function onDescargarPDF(download_url: string) {
    try {
      await descargarPdfPase(download_url);
    } catch (error) {
      toast.error("Error al descargar el PDF: " + error);
    }
  }

  if (loadingDataCatalogos) {
    return (
      <div className="flex justify-center items-center mt-10">
        <div role="status" className="flex flex-col items-center text-center">
          <span className="font-bold text-3xl text-slate-800">
            Cargando tu pase de entrada...
          </span>
          <div className="flex justify-center items-center">
            <svg
              aria-hidden="true"
              className="mt-10 w-20 h-20 text-gray-200 animate-spin dark:text-gray-600 fill-blue-600"
              viewBox="0 0 100 101"
              fill="none"
              xmlns="http://www.w3.org/2000/svg">
              <path
                d="M100 50.5908C100 78.2051 77.6142 100.591 50 100.591C22.3858 100.591 0 78.2051 0 50.5908C0 22.9766 22.3858 0.59082 50 0.59082C77.6142 0.59082 100 22.9766 100 50.5908ZM9.08144 50.5908C9.08144 73.1895 27.4013 91.5094 50 91.5094C72.5987 91.5094 90.9186 73.1895 90.9186 50.5908C90.9186 27.9921 72.5987 9.67226 50 9.67226C27.4013 9.67226 9.08144 27.9921 9.08144 50.5908Z"
                fill="currentColor"
              />
              <path
                d="M93.9676 39.0409C96.393 38.4038 97.8624 35.9116 97.0079 33.5539C95.2932 28.8227 92.871 24.3692 89.8167 20.348C85.8452 15.1192 80.8826 10.7238 75.2124 7.41289C69.5422 4.10194 63.2754 1.94025 56.7698 1.05124C51.7666 0.367541 46.6976 0.446843 41.7345 1.27873C39.2613 1.69328 37.813 4.19778 38.4501 6.62326C39.0873 9.04874 41.5694 10.4717 44.0505 10.1071C47.8511 9.54855 51.7191 9.52689 55.5402 10.0491C60.8642 10.7766 65.9928 12.5457 70.6331 15.2552C75.2735 17.9648 79.3347 21.5619 82.5849 25.841C84.9175 28.9121 86.7997 32.2913 88.1811 35.8758C89.083 38.2158 91.5421 39.6781 93.9676 39.0409Z"
                fill="currentFill"
              />
            </svg>
          </div>
        </div>
      </div>
    );
  }

  const closeModal = () => {
    setErrorFotografia("");
    setErrorIdentificacion("");
    setIsSuccess(false); // Reinicia el estado para que el modal no se quede abierto.
  };

  if (mostrarAviso) {
    return (
      <AvisoPrivacidad
        setMostrarAviso={setMostrarAvisoConHistory}
        radioSelected={radioSelected}
        setRadioSelected={setRadioSelected}
        empresa={dataCatalogos?.empresa?.nombre}
        direccion={dataCatalogos?.ubicaciones?.[0]?.address}
        correo={dataCatalogos?.empresa?.email}
        telefono={dataCatalogos?.empresa?.telefono}
      />
    );
  }

  // --- NUEVO: paso intermedio de Reglas de acceso + Firma obligatoria ---
  // Se muestra al dar "Siguiente" en el primer paso, solo si el pase trae
  // documento y/o video de condiciones de servicio. El botón "Siguiente" de
  // aquí queda deshabilitado hasta que exista una firma válida.
  if (mostrarFirmaReglas) {
    return (
      <div className="flex flex-col min-h-screen bg-gray-50 items-center">
        {/* Contenido con scroll propio, dejando espacio fijo abajo para el botón */}
        <div className="w-full flex-1 overflow-y-auto px-4 py-6 pb-28 flex justify-center">
          <div className="w-full max-w-3xl text-left mx-auto">
            <button
              type="button"
              onClick={() => setMostrarFirmaReglas(false)}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 mb-4 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Volver
            </button>

            <div className="mb-2 text-left">
              <h1 className="font-bold text-2xl text-slate-800 text-center">Reglas de acceso</h1>
              <p className="text-sm text-slate-500 mt-1 text-left">
                Debes leer y firmar el documento para poder continuar.
              </p>
            </div>

            {reglasAccesoDescripcion && (
              <p className="text-sm text-slate-600 mt-4 mb-4 whitespace-pre-line text-left">
                {reglasAccesoDescripcion}
              </p>
            )}

            <div className="flex flex-col gap-6 mt-6 mb-6">
              {reglasAccesoPdfUrl && (
                <div>
                  <p className="text-sm font-semibold text-slate-600 mb-2 text-left">Documento</p>
                  <div className="w-full h-[60vh] rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm">
                    <iframe
                      src={reglasAccesoPdfViewerUrl}
                      className="w-full h-full"
                      title="Documento de reglas de acceso"
                    />
                  </div>
                </div>
              )}

              {reglasAccesoVideoUrl && (
                <div>
                  <p className="text-sm font-semibold text-slate-600 mb-2 text-left">Video</p>
                  <div className="w-full aspect-video rounded-2xl overflow-hidden border border-slate-200 bg-black shadow-sm">
                    <iframe
                      src={reglasAccesoVideoUrl}
                      className="w-full h-full"
                      title="Video de reglas de acceso"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5">
              <FirmaReglasAcceso onFirmaChange={setFirmaReglasAcceso} />
            </div>
          </div>
        </div>

        {/* Botón fijo abajo, con su propio fondo y margen respecto al borde */}
        <div className="w-full sticky bottom-0 left-0 right-0 bg-white border-t border-slate-200 px-4 py-4 pb-6 shadow-[0_-4px_12px_rgba(0,0,0,0.05)] flex justify-center">
          <div className="w-full max-w-3xl flex justify-center mx-auto">
            <Button
              className="bg-blue-500 hover:bg-blue-600 text-white w-full sm:w-1/2 disabled:opacity-40 disabled:cursor-not-allowed"
              variant="secondary"
              type="button"
              disabled={!firmaReglasAcceso.file_url}
              onClick={handleContinuarConFirma}
          >
            Siguiente
          </Button>
          </div>
        </div>
      </div>
    );
  }

const pasePadreBadge = (dataCatalogos?.pass_selected?.url_padre || dataCatalogos?.pass_selected?.link_padre) && (() => {
  const activo = dataCatalogos.pass_selected.estatus_pase_padre?.toLowerCase() === "activo";

  return (
    <div className={`relative overflow-hidden rounded-2xl border px-4 py-3.5 shadow-sm ${
      activo
        ? "border-green-200 bg-gradient-to-r from-green-50 to-emerald-50"
        : "border-blue-200 bg-gradient-to-r from-blue-50 to-sky-50"
    }`}>
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide bg-slate-900 text-white">
              <Users size={12} className={activo ? "text-green-400" : "text-blue-400"} />
              Pase de acompañante
            </span>
          </div>
          <p className="text-slate-800 text-sm font-semibold mb-1">
            Este pase pertenece a un grupo con pase padre
          </p>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-slate-700 text-xs font-semibold">Estatus del pase padre:</span>
            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide text-white ${
              activo ? "bg-green-600" : "bg-blue-600"
            }`}>
              {dataCatalogos.pass_selected.estatus_pase_padre || "—"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
})();

  return (
    <div className="p-8">
      <EntryPassModal2
        title={"Confirmación"}
        data={modalData}
        isSuccess={isSuccess}
        setIsSuccess={setIsSuccess}
        onClose={closeModal}
        passData={dataCatalogos}
        parentUserId={account_id}
      />
      {dataCatalogos?.pass_selected?.estatus == "proceso" ? (
        <div className="max-w-5xl mx-auto px-4 py-6 space-y-6 pt-0">
          <h1 className="font-bold text-2xl text-center text-slate-800">
            Pase De Entrada
          </h1>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
            <div className="flex gap-2">
              <p className="font-bold text-slate-800 whitespace-nowrap">
                Nombre:
              </p>
              {puedeEditarDatosPase ? (
                <input
                  type="text"
                  value={nombrePaseEdit}
                  onChange={(e) => setNombrePaseEdit(e.target.value)}
                  className="text-slate-800 bg-white border border-gray-200 rounded-lg px-2 py-1 text-sm w-full max-w-xs outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400"
                />
              ) : (
                <p className="text-slate-800">
                  {dataCatalogos?.pass_selected?.nombre}
                </p>
              )}
            </div>

            <div className="flex gap-2">
              <p className="font-bold text-slate-800 whitespace-nowrap">
                Email:
              </p>
              {puedeEditarDatosPase ? (
                <input
                  type="email"
                  value={emailPaseEdit}
                  onChange={(e) => setEmailPaseEdit(e.target.value)}
                  className="text-slate-800 bg-white border border-gray-200 rounded-lg px-2 py-1 text-sm w-full max-w-xs outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400"
                />
              ) : (
                <p className="text-slate-800 break-words">
                  {dataCatalogos?.pass_selected?.email}
                </p>
              )}
            </div>

            {(dataCatalogos?.pass_selected?.telefono || puedeEditarDatosPase) && (
              <div className="flex gap-2">
                <p className="font-bold text-slate-800 whitespace-nowrap">
                  Teléfono:
                </p>
                {puedeEditarDatosPase ? (
                  <div className="w-full max-w-xs bg-white border border-gray-200 rounded-lg px-2 py-1 focus-within:ring-2 focus-within:ring-blue-100 focus-within:border-blue-400">
                    <PhoneInput
                      defaultCountry={defaultCountry}
                      international
                      value={telefonoPaseEdit}
                      onChange={(value) => setTelefonoPaseEdit(value || "")}
                      className="w-full [&_.PhoneInputInput]:bg-transparent [&_.PhoneInputInput]:border-none [&_.PhoneInputInput]:outline-none [&_.PhoneInputInput]:text-sm [&_.PhoneInputInput]:text-slate-800 [&_.PhoneInputInput]:w-full"
                    />
                  </div>
                ) : (
                  <p className="text-slate-800">
                    {dataCatalogos?.pass_selected?.telefono}
                  </p>
                )}
              </div>
            )}

            <div className="flex gap-2">
              <p className="font-bold text-slate-800 whitespace-nowrap">
                Visita a:
              </p>
              <p className="text-slate-800 break-words">
                {dataCatalogos?.pass_selected?.visita_a?.[0]?.nombre || ""}
              </p>
            </div>

            <div className="flex gap-2">
              <p className="font-bold text-slate-800 whitespace-nowrap">
                Ubicación:
              </p>
              <div className="relative group break-words text-slate-800">
                {dataCatalogos?.pass_selected?.ubicacion[0]}
                {dataCatalogos?.pass_selected?.ubicacion.length > 1 && (
                  <span className="text-blue-600 cursor-pointer ml-1 underline relative">
                    +{dataCatalogos?.pass_selected?.ubicacion.length - 1}
                    <span className="absolute left-0 top-full z-10 mt-1 hidden w-max max-w-xs rounded bg-gray-800 px-2 py-1 text-sm text-white shadow-lg group-hover:block">
                      {dataCatalogos?.pass_selected?.ubicacion
                        .slice(1)
                        .map((ubic: string, idx: number) => (
                          <span key={idx} className="block">{ubic}</span>
                        ))}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="h-px bg-gradient-to-r from-transparent via-gray-200 to-transparent" />

          {requireFoto ? (
            <div className="flex items-start gap-2 rounded-lg bg-blue-50 border border-blue-100 px-3 py-2">
              <Info className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
              <p className="text-xs text-blue-700">
                <span className="font-semibold">Recomendación para la fotografia: </span>
                El rostro del titular debe verse con claridad y con vestimenta adecuada. Evita fotos con el torso descubierto o con prendas que dificulten identificarte.
              </p>
            </div>
          ) : requireIden ? (
            <div className="flex items-start gap-2 rounded-lg bg-blue-50 border border-blue-100 px-3 py-2">
              <Info className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
              <p className="text-xs text-blue-700">
                <span className="font-semibold">Recomendación para la identificación: </span>
                La imagen debe verse legible y completa, sin reflejos, dobleces ni partes cubiertas que impidan leer los datos del documento.
              </p>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {showFoto && (
              <Controller
                control={form.control}
                name="walkin_fotografia"
                render={({ field, fieldState }) => (
                  <div className="flex gap-1">
                    {requireFoto && <span className="text-red-500 mt-1">*</span>}
                    <div className="w-full">
                      <LoadImage
                        id="fotografia"
                        titulo={"Fotografía"}
                        showWebcamOption={true}
                        imgArray={field.value || []}
                        setImg={field.onChange}
                        facingMode="user"
                        tipoOcr="persona"
                        accountId={account_id || undefined}
                        onClear={() => setOcrFotoResult(null)}
                        onOcrResult={handleOcrFotografia}
                        ocrResultChildren={
                          ocrFotoResult ? (
                            <div className={`flex items-center gap-2 rounded-lg px-3 py-2 border text-xs ${
                              ocrFotoResult.es_persona
                                ? "bg-green-50 border-green-200 text-green-700"
                                : "bg-amber-50 border-amber-200 text-amber-700"
                            }`}>
                              {ocrFotoResult.es_persona ? (
                                <><span className="text-green-500 text-base">✓</span>
                                <span>Se detectó una persona en la foto</span></>
                              ) : (
                                <><span className="text-amber-500 text-base">⚠</span>
                                <span>No detectamos claramente un rostro — puedes continuar, pero verifica que la foto se vea bien</span></>
                              )}
                            </div>
                          ) : null
                        }
                      />

                      {fieldState.error && form.formState.isSubmitted && (
                          <span className="text-red-500 text-xs mt-1 block">
                            {fieldState.error.message}
                          </span>
                      )}
                    </div>
                  </div>
                )}
              />
            )}

            {showIden && (
              <Controller
                control={form.control}
                name="walkin_identificacion"
                render={({ field, fieldState }) => (
                  <div className="flex gap-1">
                    {requireIden && <span className="text-red-500 mt-1">*</span>}
                    <div className="w-full">
                      <LoadImage
                        id="identificacion"
                        titulo={"Identificación"}
                        imgArray={field.value || []}
                        setImg={field.onChange}
                        showWebcamOption={true}
                        facingMode="environment"
                        tipoOcr="id"
                        accountId={account_id || undefined}
                        onClear={() => setOcrIdenResult(null)}
                        onOcrResult={handleOcrIdentificacion}
                        ocrResultChildren={
                        ocrIdenResult ? (() => {
                        const iden = Array.isArray(ocrIdenResult) ? ocrIdenResult[0] : ocrIdenResult;

                        const tipoDocumento = iden.tipo_documento?.trim();
                        const esId = Boolean(tipoDocumento);
                          return (
                            <div className="flex flex-col gap-1">
                             <div className={`flex items-center gap-2 rounded-lg px-3 py-2 border text-xs ${
                                esId ? "bg-green-50 border-green-200 text-green-700" : "bg-amber-50 border-amber-200 text-amber-700"
                              }`}>
                                {esId ? (
                                  <><span className="text-green-500 text-base">✓</span>
                                  <span>Identificación detectada — <strong>{tipoDocumento}</strong></span></>
                                ) : (
                                  <><span className="text-amber-500 text-base">⚠</span>
                                  <span>No pudimos confirmar el tipo de documento — puedes continuar, pero revisa que la imagen sea legible</span></>
                                )}
                              </div>
                            </div>
                          );
                        })() : null
                      }
                      />
                      {fieldState.error && form.formState.isSubmitted && (
                        <span className="text-red-500 text-xs mt-1 block">
                          {fieldState.error.message}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              />
            )}
          </div>

          
          {pasePadreBadge}

          {(dataCatalogos?.pass_selected?.acompanantes_grupo?.length ?? 0) > 0 && (() => {
            const activo = dataCatalogos?.pass_selected?.estatus?.toLowerCase() === "activo";

            return (
              <div className={`relative overflow-hidden rounded-2xl border px-4 py-3.5 shadow-sm ${
                activo
                  ? "border-green-200 bg-gradient-to-r from-green-50 to-emerald-50"
                  : "border-blue-200 bg-gradient-to-r from-blue-50 to-sky-50"
              }`}>
                <div className="flex items-center gap-3 mb-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide bg-slate-900 text-white">
                        <Users size={12} className={activo ? "text-green-400" : "text-blue-400"} />
                        Pase con acompañantes
                      </span>
                    </div>
                    <p className={`text-xs font-medium ${activo ? "text-green-700" : "text-blue-700"}`}>
                      Este pase es un pase con acompañantes, a continuación puedes editar la información de cada uno
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-500 mb-3 italic">
                  Completa la información de los acompañantes en caso de tener los datos disponibles.
                </p>

                <MiembrosPase
                  miembros={miembrosAcompanantes}
                  setMiembros={setMiembrosAcompanantes}
                  rowErrors={{}}
                  setRowErrors={() => {}}
                  useIA
                  onDownload={(m) => handleDescargarAcompanante(m)}
                  defaultCountry={defaultCountry}
                  modo="completar"
                />
              </div>
            );
          })()}
          <div className="h-px bg-gradient-to-r from-transparent via-gray-200 to-transparent" />


          {!esPaseIndividual && (

          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-700">El acompañante trae:</p>
            <p className="text-xs text-slate-400">
              Solo como nota para el guardia — no reemplaza el detalle de vehículos/equipos de abajo.
            </p>
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="equipo-vehiculo-vehiculo"
                  checked={equipoVehiculoAcompanante.includes("vehiculo")}
                  onCheckedChange={(checked) =>
                    setEquipoVehiculoAcompanante((prev) =>
                      checked ? [...prev, "vehiculo"] : prev.filter((v) => v !== "vehiculo")
                    )
                  }
                />
                <Label htmlFor="equipo-vehiculo-vehiculo" className="text-sm text-slate-600">
                  Vehículo
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="equipo-vehiculo-equipo"
                  checked={equipoVehiculoAcompanante.includes("equipo")}
                  onCheckedChange={(checked) =>
                    setEquipoVehiculoAcompanante((prev) =>
                      checked ? [...prev, "equipo"] : prev.filter((v) => v !== "equipo")
                    )
                  }
                />
                <Label htmlFor="equipo-vehiculo-equipo" className="text-sm text-slate-600">
                  Equipo
                </Label>
              </div>
            </div>
          </div>

          )}


          {vehiculoHabilitado && (
            <PaseVehiculosSection
              vehicles={vehicles}
              setVehiculos={setVehiculos}
              account_id={account_id}
            />
          )}
          <PaseEquiposSection
            equipos={equipos}
            setEquipos={setEquipos}
            userId={account_id}
          />


          {dataCatalogos?.pass_selected?.walkin?.toLowerCase() === "no" &&
            permisosCertificacionesUnicos.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-bold text-lg text-slate-800">Permisos y certificaciones</h2>
              {permisosCertificacionesUnicos.map((permiso) => (
                <PermisoCertificacionCard
                  key={permiso.nombre_permiso}
                  permiso={permiso}
                  archivos={
                    permisosCertificacionesFiles[permiso.nombre_permiso] ?? {
                      foto: [],
                      documento: [],
                    }
                  }
                  onFotoChange={(action) =>
                    handlePermisoArchivoChange(permiso.nombre_permiso, "foto", action)
                  }
                  onDocumentoChange={(action) =>
                    handlePermisoArchivoChange(permiso.nombre_permiso, "documento", action)
                  }
                  accountId={account_id}
                />
              ))}
            </div>
          )}



          <div className="h-px bg-gradient-to-r from-transparent via-gray-200 to-transparent" />

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField
                control={form.control}
                name="acepto_aviso_privacidad"
                render={({ field , fieldState}) => (
                  <FormItem>
                    <FormControl>
                      <div className="flex items-center gap-2">
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          id="aviso"
                        />
                        <Label
                          htmlFor="aviso"
                          className="text-sm text-slate-500">
                          <span className="text-red-500 mr-1">*</span>
                          He leído y acepto el{" "}
                          <button
                            type="button"
                            onClick={openAviso}
                            className="text-blue-600 underline hover:text-blue-800">
                            aviso de privacidad
                          </button>
                        </Label>
                      </div>
                    </FormControl>
                    {fieldState.error && form.formState.isSubmitted && (
                      <span className="text-red-500 text-xs mt-1 block">
                        {fieldState.error.message}
                      </span>
                    )}
                  </FormItem>
                )}
              />

              <div className="flex justify-center">
                <Button
                  className="bg-blue-500 hover:bg-blue-600 text-white w-full sm:w-1/2"
                  variant="secondary"
                  type="submit"
                  disabled={haySubidas}>
                  {haySubidas ? "Subiendo archivos..." : "Siguiente"}
                </Button>
              </div>
            </form>
          </Form>
        </div>
      ) : (
        <>
         {dataCatalogos?.pass_selected?.estatus == "activo" ||
          dataCatalogos?.pass_selected?.estatus == "vencido" ? (
            <>
              <div className="flex flex-col items-center justify-start gap-3 max-w-2xl mx-auto pb-10">

                {/* HERO: solo nombre */}
                <div className="w-full text-center ">
                  <h1 className="font-extrabold text-3xl text-slate-900 tracking-tight">
                    {dataCatalogos?.pass_selected?.nombre}
                  </h1>
                  <p className="text-slate-400 text-sm mt-1">Pase de entrada · {dataCatalogos?.pass_selected?.tipo_de_pase || "Visita General"}</p>
                </div>

                {/* CARD: info de visita en grid 2 columnas */}
                <div className="w-full bg-white border border-slate-200 rounded-2xl shadow-sm p-5">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-4">

                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
                        <Check size={15} className="text-blue-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase font-semibold text-slate-400 tracking-wide">Estatus</p>
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide text-white ${
                          dataCatalogos?.pass_selected?.estatus === "activo"
                            ? "bg-green-600"
                            : "bg-gray-500"
                        }`}>
                          {dataCatalogos?.pass_selected?.estatus === "activo" ? "Activo" : "Vencido"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
                        <User size={15} className="text-blue-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase font-semibold text-slate-400 tracking-wide">Visita a</p>
                        <p className="text-sm text-slate-800 font-medium break-words">
                          {dataCatalogos?.pass_selected?.visita_a?.[0]?.nombre || "—"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
                        <MapPin size={15} className="text-blue-600" />
                      </div>
                      <div className="relative group min-w-0">
                        <p className="text-[11px] uppercase font-semibold text-slate-400 tracking-wide">Ubicación</p>
                        <p className="text-sm text-slate-800 font-medium break-words">
                          {dataCatalogos?.pass_selected?.ubicacion[0]}
                          {dataCatalogos?.pass_selected?.ubicacion.length > 1 && (
                            <span className="text-blue-600 cursor-pointer ml-1.5 underline text-xs font-semibold">
                              +{dataCatalogos?.pass_selected?.ubicacion.length - 1} más
                              <span className="absolute left-0 top-full z-10 mt-1 hidden w-max max-w-xs rounded-lg bg-slate-800 px-3 py-2 text-xs text-white shadow-lg group-hover:block">
                                {dataCatalogos?.pass_selected?.ubicacion
                                  .slice(1)
                                  .map((ubic: string, idx: number) => (
                                    <span key={idx} className="block py-0.5">{ubic}</span>
                                  ))}
                              </span>
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
                        <CalendarDays size={15} className="text-blue-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase font-semibold text-slate-400 tracking-wide">Fecha de expedición</p>
                        <p className="text-sm text-slate-800 font-medium">
                          {dataCatalogos?.pass_selected?.fecha_de_expedicion}
                        </p>
                      </div>
                    </div>

                  </div>
                </div>

                {/* TICKET: QR con estilo boleto (bordes con muescas simuladas) */}
                <div className="w-full relative">
                  <div className="bg-white border border-slate-200 rounded-2xl shadow-md px-6 py-8 flex flex-col items-center relative overflow-hidden">
                    {/* muescas laterales simulando ticket */}
                    <div className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-slate-50 border border-slate-200" />
                    <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-6 h-6 rounded-full bg-slate-50 border border-slate-200" />

                    <div className="flex items-center gap-1.5 text-slate-400 text-xs font-semibold uppercase tracking-wide mb-4">
                      <QrCode size={14} />
                      <span>Código de acceso</span>
                    </div>

                    <div className="p-3 bg-white rounded-xl border-2 border-slate-100">
                      <Image
                        width={220}
                        height={220}
                        src={dataCatalogos?.pass_selected?.qr_pase?.[0]?.file_url ?? "/nouser.svg"}
                        alt="Código QR del pase"
                        className="w-52 h-52 object-contain rounded-lg"
                      />
                    </div>

                    <p className="text-[11px] text-slate-400 mt-3">Muestra este código en el acceso</p>
                  </div>
                </div>

                {/* ACCIONES: wallet + descargar */}
                <div className="w-full flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-center">
                  <button
                    type="button"
                    onClick={handleClickGoogleButton}
                    className="flex items-center justify-center rounded-xl overflow-hidden hover:opacity-90 transition-opacity">
                    <Image
                      src="/esES_add_to_google_wallet_add-wallet-badge.png"
                      alt="Add to Google Wallet"
                      width={160}
                      height={44}
                      className="h-11 w-auto"
                    />
                  </button>

                  <Button
                    className="h-11 px-6 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl shadow-sm flex items-center gap-2"
                    type="button"
                    onClick={() => handleClickImgButton()}
                    disabled={loadingImgPass}>
                    {!loadingImgPass ? (
                      <>
                        <Download size={16} />
                        Descargar pase(s)
                      </>
                    ) : (
                      <>
                        <Loader2 className="animate-spin" size={16} />
                        Descargando...
                      </>
                    )}
                  </Button>
                </div>

                {/* Ver/agregar vehículo/equipo — colapsado por default */}
                {!loadingDataCatalogos && dataCatalogos?.pass_selected?.estatus === "activo" && (
                  <div className="w-full bg-white border border-slate-200 rounded-2xl px-4">
                    <Accordion type="single" collapsible className="w-full">
                      <AccordionItem value="agregar-vehiculo-equipo" className="border-b-0">
                        <AccordionTrigger className="text-sm font-semibold text-slate-700">
                          Ver y agregar equipos o vehículos
                        </AccordionTrigger>
                        <AccordionContent>
                          <div className="w-full flex flex-col gap-6">

                            {!esPaseIndividual && (
                            <div className="flex items-center gap-6">
                              <div className="flex items-center gap-2">
                                <Checkbox
                                  id="equipo-vehiculo-vehiculo-activo"
                                  checked={equipoVehiculoAcompanante.includes("vehiculo")}
                                  onCheckedChange={(checked) =>
                                    setEquipoVehiculoAcompanante((prev) =>
                                      checked ? [...prev, "vehiculo"] : prev.filter((v) => v !== "vehiculo")
                                    )
                                  }
                                />
                                <Label htmlFor="equipo-vehiculo-vehiculo-activo" className="text-sm text-slate-600">
                                  Trae vehículo
                                </Label>
                              </div>
                              <div className="flex items-center gap-2">
                                <Checkbox
                                  id="equipo-vehiculo-equipo-activo"
                                  checked={equipoVehiculoAcompanante.includes("equipo")}
                                  onCheckedChange={(checked) =>
                                    setEquipoVehiculoAcompanante((prev) =>
                                      checked ? [...prev, "equipo"] : prev.filter((v) => v !== "equipo")
                                    )
                                  }
                                />
                                <Label htmlFor="equipo-vehiculo-equipo-activo" className="text-sm text-slate-600">
                                  Trae equipo
                                </Label>
                              </div>
                            </div>
                            )}
                            {vehiculoHabilitado && (
                              <PaseVehiculosSection
                                vehicles={vehicles}
                                setVehiculos={setVehiculos}
                                account_id={account_id}
                              />
                            )}
                            <PaseEquiposSection
                              equipos={equipos}
                              setEquipos={setEquipos}
                              userId={account_id}
                            />
                          </div>

                          <div className="flex flex-col items-center gap-1.5 mt-4">
                            <Button
                              className="w-full sm:w-1/2 h-11 bg-slate-900 hover:bg-slate-800 rounded-xl font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                              type="button"
                              disabled={
                                (vehicles.length === 0 && equipos.length === 0 && !equipoVehiculoAcompananteCambio) ||
                                isLoadingUpdate ||
                                haySubidas
                              }
                              onClick={handleActualizarVehiculosEquipos}>
                              {haySubidas ? "Subiendo archivos..." : isLoadingUpdate ? "Actualizando..." : "Actualizar"}
                            </Button>
                            {vehicles.length === 0 && equipos.length === 0 && !equipoVehiculoAcompananteCambio && (
                              <p className="text-xs text-slate-400">
                                Debes agregar al menos un registro para habilitar el botón.
                              </p>
                            )}
                          </div>
                        </AccordionContent>
                      </AccordionItem>
                    </Accordion>
                  </div>
                )}

                {/* BADGE: pase hijo vinculado a un padre */}
                <div className="w-full">
                  {pasePadreBadge}
                </div>
                {/* BLOQUE: este ES el pase padre, mostrar acompañantes */}
                {(dataCatalogos?.pass_selected?.acompanantes_grupo?.length ?? 0) > 0 && (() => {
                  const activo = dataCatalogos?.pass_selected?.estatus?.toLowerCase() === "activo";
                  return (
                    <div className="w-full">
                      <div className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 mb-3 shadow-sm border-2 ${
                        activo
                          ? "bg-gradient-to-r from-green-50 to-emerald-50 border-green-300"
                          : "bg-gradient-to-r from-blue-50 to-sky-50 border-blue-300"
                      }`}>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 mb-1.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-slate-800 text-white">
                              <Users size={11} className={activo ? "text-green-400" : "text-blue-400"} />
                              Pase con Acompañantes
                            </span>
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide text-white ${
                              activo ? "bg-green-600" : "bg-blue-600"
                            }`}>
                              {dataCatalogos?.pass_selected?.estatus || "—"}
                            </span>
                          </div>
                          <p className={`text-xs font-medium ${activo ? "text-green-700" : "text-blue-700"}`}>
                            {activo
                              ? "Este es un pase con acompañantes activo — a continuación los miembros de su grupo."
                              : "Este pase con acompañantes está en proceso — a continuación los miembros de su grupo."}
                          </p>
                        </div>
                      </div>
                      <MiembrosPase
                        miembros={miembrosAcompanantes}
                        setMiembros={setMiembrosAcompanantes}
                        rowErrors={{}}
                        setRowErrors={() => {}}
                        useIA
                        onDownload={(m) => handleDescargarAcompanante(m)}
                        defaultCountry={defaultCountry}
                        modo="ver"
                        showArrow ={true} 
                      />
                    </div>
                  );
                })()}

                {loadingDataCatalogos && (
                  <div className="flex justify-center items-center h-screen">
                    <div className="w-24 h-24 border-8 border-gray-300 border-t-blue-500 rounded-full animate-spin"></div>
                  </div>
                )}
              </div>
            </>
          ) : dataCatalogos?.pass_selected &&
            estatusSoloLectura(dataCatalogos.pass_selected.estatus) ? (
            <PaseDetalleSoloLectura
              pase={dataCatalogos.pass_selected}
              miembros={miembrosAcompanantes}
              pasePadreBadge={pasePadreBadge}
              defaultCountry={defaultCountry}
            />
          ) : null}
        </>
      )}
    </div>
  );
};
export default PaseUpdate;