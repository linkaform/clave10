"use client";

/**
 * Caseta: empleado de contratista leído con su QR (2612-1869). Acomodo:
 * credencial a la izquierda y 4 tarjetas en 2x2 a la derecha, con lo propio del
 * contratista: estatus y motivos, documentos, contratos con su vigencia,
 * últimos accesos y equipos autorizados del contrato.
 *
 * Ingreso y salida van en la barra de arriba, como con los visitantes
 * (`AccionesEmpleado`); "Autorizar con motivo" va dentro del recuadro de
 * acceso denegado. El back vuelve a validar al registrar la entrada.
 *
 * 2612-1864: si solo faltan documentos, el guardia puede autorizar la entrada
 * con un motivo, bajo su responsabilidad; queda como comentario en la bitácora.
 */
import React, { type ReactNode } from "react";
import Image from "next/image";
import {
	Building2,
	CheckCircle2,
	Clock,
	DoorOpen,
	FileCheck2,
	FileText,
	Hash,
	Loader2,
	LogIn,
	ShieldCheck,
	Wrench,
	XCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { QrCaseta } from "@/types/contratistas";

type Empleado = Extract<QrCaseta, { es_empleado: true }>;

const COLOR_ESTATUS: Record<string, string> = {
	Aceptado: "text-green-700",
	Vencido: "text-red-600",
	Rechazado: "text-red-600",
	"Por revisar": "text-amber-700",
};

function Widget({ titulo, icono, children }: { titulo: string; icono: ReactNode; children: ReactNode }) {
	return (
		<div className="flex flex-col w-full h-full bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
			<div className="flex items-center gap-2 px-4 py-3 bg-gray-50/80 border-b border-gray-100">
				<div className="p-1.5 bg-white rounded-md shadow-sm border border-gray-100">{icono}</div>
				<h2 className="text-sm font-semibold text-gray-700 tracking-tight">{titulo}</h2>
			</div>
			<div className="flex-1 px-4 py-3 text-sm">{children}</div>
		</div>
	);
}

function Vacio({ texto }: { texto: string }) {
	return <p className="text-gray-400 text-sm">{texto}</p>;
}

/**
 * Alto que queda de la ventana desde donde empieza el bloque, para que la
 * credencial y las tarjetas lleguen hasta abajo sin dejar hueco. Solo desde
 * 1024 px; en pantallas angostas todo va en una columna y crece con su contenido.
 */
function useAltoRestante<T extends HTMLElement>() {
	const ref = React.useRef<T>(null);
	const [alto, setAlto] = React.useState<number | undefined>(undefined);
	React.useLayoutEffect(() => {
		const medir = () => {
			const el = ref.current;
			if (!el || window.innerWidth < 1024) {
				setAlto(undefined);
				return;
			}
			const top = el.getBoundingClientRect().top + window.scrollY;
			setAlto(Math.max(0, window.innerHeight - top));
		};
		medir();
		window.addEventListener("resize", medir);
		return () => window.removeEventListener("resize", medir);
	}, []);
	return [ref, alto] as const;
}

interface ContratistaAccesoProps {
	data: Empleado;
	/** El guardia autoriza la entrada con un motivo (solo si faltan documentos). */
	onAutorizar: (motivo: string) => void;
	loading: boolean;
}

export function ContratistaAcceso({ data, onAutorizar, loading }: ContratistaAccesoProps) {
	const { empleado, permitido, autorizable, motivos, tipo_movimiento } = data;
	const esSalida = tipo_movimiento === "Salida";
	const [bloqueRef, alto] = useAltoRestante<HTMLDivElement>();
	const equipos = (data.contratos ?? []).flatMap((c) =>
		(c.equipos ?? []).map((e) => ({ ...e, contrato: c.folio })),
	);

	return (
		<div
			ref={bloqueRef}
			style={alto ? { minHeight: alto } : undefined}
			className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-4 p-4"
		>
			{/* Credencial */}
			<div className="flex flex-col">
				<div className="w-full h-full bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
					<div className="flex justify-between items-center px-5 py-3 bg-slate-50 border-b">
						{data.es_contratista ? (
							<Badge className="bg-violet-100 text-violet-800 border-none hover:bg-violet-100">Contratista</Badge>
						) : (
							<span />
						)}
						<Badge
							className={`border-none ${esSalida ? "bg-red-100 text-red-700 hover:bg-red-100" : "bg-green-100 text-green-700 hover:bg-green-100"}`}
						>
							{tipo_movimiento}
						</Badge>
					</div>
					<div className="p-5 flex flex-col items-center gap-3">
						<div className="relative w-32 h-32 rounded-2xl overflow-hidden border-2 border-slate-100 shadow-sm">
							<Image src={empleado.foto?.file_url || "/nouser.svg"} alt="Foto" fill className="object-cover" />
						</div>
						<h2 className="text-2xl font-extrabold text-slate-900 text-center leading-tight">{empleado.nombre}</h2>
						<div className="flex flex-col items-center gap-1 text-sm text-slate-500">
							<span className="flex items-center gap-2">
								<Building2 className="w-4 h-4" />
								{empleado.empresa?.razon_social || "Empresa propia"}
							</span>
							{empleado.folio ? (
								<span className="flex items-center gap-2">
									<Hash className="w-4 h-4" />
									{empleado.folio}
								</span>
							) : null}
						</div>
						{esSalida ? (
							<div className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-center text-slate-700 font-semibold">
								El empleado está dentro. Registra su salida.
							</div>
						) : permitido ? (
							<div className="w-full rounded-lg bg-green-600 p-3 flex items-center justify-center gap-2 text-white font-bold">
								<CheckCircle2 className="w-5 h-5" /> Acceso permitido
							</div>
						) : (
							<div className="w-full rounded-lg bg-red-600 p-3 text-white">
								<div className="flex items-center justify-center gap-2 font-bold">
									<XCircle className="w-5 h-5" /> Acceso denegado
								</div>
								<ul className="mt-2 list-disc pl-6 space-y-1 text-sm">
									{motivos.map((m, i) => (
										<li key={`${i}-${m}`}>{m}</li>
									))}
								</ul>
								{autorizable ? (
									<div className="mt-3 pt-3 border-t border-white/30 flex flex-col gap-2">
										<span className="text-xs text-red-100">Solo faltan documentos</span>
										<AutorizarConMotivo data={data} onAutorizar={onAutorizar} loading={loading} />
									</div>
								) : null}
							</div>
						)}
					</div>
				</div>
			</div>

			{/* Documentos, contratos, últimos accesos y activos: 2x2 del alto de la credencial */}
			<div className="grid grid-cols-1 md:grid-cols-2 md:grid-rows-2 gap-4">
				<Widget titulo="Documentos" icono={<FileCheck2 className="w-4 h-4 text-gray-600" />}>
					{data.documentos?.length ? (
						<ul className="divide-y divide-gray-100">
							{data.documentos.map((d) => (
								<li key={d.id} className="flex justify-between gap-3 py-1.5">
									<span className="text-gray-700">{d.nombre}</span>
									<span className={`${COLOR_ESTATUS[d.estatus] ?? "text-gray-500"} text-right`}>
										{d.estatus}
										{d.vigencia_fin ? <span className="block text-xs text-gray-400">hasta {d.vigencia_fin}</span> : null}
									</span>
								</li>
							))}
						</ul>
					) : (
						<Vacio texto="Sin documentos cargados" />
					)}
				</Widget>
				<Widget titulo="Contratos" icono={<FileText className="w-4 h-4 text-gray-600" />}>
					{data.contratos?.length ? (
						<ul className="divide-y divide-gray-100">
							{data.contratos.map((c) => (
								<li key={c.id} className="py-1.5 flex justify-between gap-3">
									<span className="text-gray-700">{c.folio}</span>
									<span className="text-gray-500">{c.fin ? `hasta ${c.fin}` : ""}</span>
								</li>
							))}
						</ul>
					) : (
						<Vacio texto="Sin contrato vigente" />
					)}
				</Widget>
				<Widget titulo="Últimos Accesos" icono={<Clock className="w-4 h-4 text-gray-600" />}>
					{data.ultimos_accesos?.length ? (
						<ul className="divide-y divide-gray-100">
							{data.ultimos_accesos.map((a, i) => (
								<li key={`${a.folio}-${i}`} className="py-1.5">
									<span className="text-gray-700">Entrada {a.entrada ?? "—"}</span>
									<span className="block text-xs text-gray-500">
										Salida {a.salida ?? "—"}
										{a.duracion ? ` · ${a.duracion}` : ""}
									</span>
								</li>
							))}
						</ul>
					) : (
						<Vacio texto="Sin accesos registrados" />
					)}
				</Widget>
				<Widget titulo="Activos del contrato" icono={<Wrench className="w-4 h-4 text-gray-600" />}>
					{equipos.length ? (
						<ul className="divide-y divide-gray-100">
							{equipos.map((e, i) => (
								<li key={`${e.id}-${i}`} className="py-1.5 flex justify-between gap-3">
									<span className="text-gray-700">
										{e.nombre}
										<span className="block text-xs text-gray-400">{e.clase} · {e.contrato}</span>
										{(e.activos ?? []).map((a) => (
											<span key={a.id} className="mt-1.5 flex items-center gap-2">
												{a.foto_url ? (
													// eslint-disable-next-line @next/next/no-img-element
													<img src={a.foto_url} alt={`Foto de ${a.nombre}`} className="size-10 shrink-0 rounded-md border border-gray-200 object-cover" />
												) : (
													<span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-gray-100 text-gray-400"><Wrench className="w-4 h-4" /></span>
												)}
												<span className="min-w-0">
													<span className="block text-sm">{a.nombre}</span>
													<span className="block text-xs text-gray-400">{[a.marca, a.modelo, a.serie].filter(Boolean).join(" · ")}</span>
													{a.pendientes.length > 0 && (
														<span className="block text-xs text-amber-700" title={a.pendientes.join(", ")}>
															Le falta: {a.pendientes.slice(0, 2).join(", ")}{a.pendientes.length > 2 ? ` y ${a.pendientes.length - 2} más` : ""}
														</span>
													)}
												</span>
											</span>
										))}
									</span>
									<span className="text-gray-500">x{e.cantidad}</span>
								</li>
							))}
						</ul>
					) : (
						<Vacio texto="El contrato no autoriza activos" />
					)}
				</Widget>
			</div>
		</div>
	);
}

interface AccionesProps {
	data: Empleado;
	onEntrada: () => void;
	onSalida: () => void;
	loading: boolean;
}

/**
 * Botones del empleado de contratista en la barra de la caseta. "Autorizar con
 * motivo" vive en el recuadro de acceso denegado (`AutorizarConMotivo`).
 */
export function AccionesEmpleado({ data, onEntrada, onSalida, loading }: AccionesProps) {
	if (data.tipo_movimiento === "Salida") {
		return (
			<Button className="bg-red-500 hover:bg-red-600 text-white" onClick={onSalida} disabled={loading}>
				{loading ? <Loader2 className="animate-spin" /> : <DoorOpen />}
				Registrar Salida
			</Button>
		);
	}

	return (
		<Button className="bg-green-600 hover:bg-green-700" onClick={onEntrada} disabled={loading || !data.permitido}>
			{loading ? <Loader2 className="animate-spin" /> : <LogIn />}
			Registrar Ingreso
		</Button>
	);
}

interface AutorizarProps {
	data: Empleado;
	onAutorizar: (motivo: string) => void;
	loading: boolean;
}

/** 2612-1864: botón y diálogo para autorizar la entrada con motivo. */
function AutorizarConMotivo({ data, onAutorizar, loading }: AutorizarProps) {
	const { empleado, motivos } = data;
	const pendientes = data.motivos_documentos ?? motivos;
	const [abierto, setAbierto] = React.useState(false);
	const [motivo, setMotivo] = React.useState("");
	const [error, setError] = React.useState("");

	const abrir = () => {
		setMotivo("");
		setError("");
		setAbierto(true);
	};
	const autorizar = () => {
		const texto = motivo.trim();
		if (!texto) {
			setError("Escribe el motivo de la autorización.");
			return;
		}
		setAbierto(false);
		onAutorizar(texto);
	};

	return (
		<>
			<Button
				variant="outline"
				className="w-full border-amber-300 bg-white text-amber-800 hover:bg-amber-50"
				onClick={abrir}
				disabled={loading}
			>
				{loading ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
				Autorizar con motivo
			</Button>
			<Dialog open={abierto} onOpenChange={setAbierto}>
				<DialogContent className="max-w-md">
					<DialogHeader>
						<DialogTitle>Autorizar entrada de {empleado.nombre}</DialogTitle>
						<DialogDescription asChild>
							<div className="text-sm text-slate-600">
								Pendiente:
								<ul className="mt-1 list-disc pl-5">
									{pendientes.map((m, i) => (
										<li key={`${i}-${m}`}>{m}</li>
									))}
								</ul>
							</div>
						</DialogDescription>
					</DialogHeader>
					<div className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
						La entrada queda registrada bajo tu responsabilidad, con tu nombre y el motivo, en la bitácora.
					</div>
					<div className="flex flex-col gap-1">
						<label htmlFor="motivo-autorizacion" className="text-sm text-slate-600">
							Motivo (obligatorio)
						</label>
						<Textarea
							id="motivo-autorizacion"
							maxLength={500}
							value={motivo}
							onChange={(e) => {
								setMotivo(e.target.value);
								if (error) setError("");
							}}
							placeholder="Viene a descargar; renueva su licencia esta semana"
						/>
						{error ? <span className="text-sm text-red-600">{error}</span> : null}
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={() => setAbierto(false)}>
							Cancelar
						</Button>
						<Button className="bg-green-600 hover:bg-green-700" onClick={autorizar} disabled={loading}>
							Autorizar y registrar ingreso
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	);
}
