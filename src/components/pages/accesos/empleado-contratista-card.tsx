import React from "react";
import Image from "next/image";
import { Building2, CheckCircle2, DoorOpen, Hash, Loader2, LogIn, ShieldCheck, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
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

interface Props {
	data: Empleado;
	onEntrada: () => void;
	/** El guardia autoriza la entrada con un motivo (solo si faltan documentos). */
	onAutorizar: (motivo: string) => void;
	onSalida: () => void;
	loading: boolean;
}

/**
 * Caseta: empleado de contratista leído con su QR. Muestra si puede entrar
 * hoy y por qué no (requerimientos limitantes, veto, suspensión, contrato).
 * El back vuelve a validar al registrar la entrada.
 *
 * 2612-1864: si solo faltan documentos, el guardia puede autorizar la entrada
 * con un motivo, bajo su responsabilidad; queda como comentario en la bitácora.
 */
const EmpleadoContratistaCard: React.FC<Props> = ({ data, onEntrada, onAutorizar, onSalida, loading }) => {
	const { empleado, permitido, autorizable, motivos, tipo_movimiento } = data;
	const esSalida = tipo_movimiento === "Salida";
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
		<Card className="w-full max-w-xl mx-auto border-none shadow-lg bg-white overflow-hidden">
			<CardHeader className="bg-slate-50 border-b p-6">
				<div className="flex justify-between items-center text-slate-500 text-sm font-medium">
					<span className="flex items-center gap-2">
						<Hash className="w-4 h-4" />
						{empleado.folio ? <>Empleado: <span className="text-slate-900">{empleado.folio}</span></> : "Empleado de contratista"}
					</span>
					<span className="flex items-center gap-2">
						<Building2 className="w-4 h-4" />
						<span className="text-slate-900">{empleado.empresa?.razon_social || "Empresa propia"}</span>
					</span>
				</div>
			</CardHeader>
			<CardContent className="p-6 flex flex-col items-center gap-5">
				<div className="relative w-32 h-32 rounded-2xl overflow-hidden border-2 border-slate-100 shadow-sm">
					<Image src={empleado.foto?.file_url || "/nouser.svg"} alt="Foto" fill className="object-cover" />
				</div>
				<h2 className="text-2xl font-extrabold text-slate-900 text-center">{empleado.nombre}</h2>

				{esSalida ? (
					<div className="w-full rounded-lg border border-slate-200 bg-slate-50 p-4 text-center text-slate-700 font-semibold">
						El empleado está dentro. Registra su salida.
					</div>
				) : permitido ? (
					<div className="w-full rounded-lg bg-green-600 p-4 flex items-center justify-center gap-2 text-white text-lg font-bold">
						<CheckCircle2 className="w-6 h-6" /> Acceso permitido
					</div>
				) : (
					<div className="w-full rounded-lg bg-red-600 p-4 text-white">
						<div className="flex items-center justify-center gap-2 text-lg font-bold">
							<XCircle className="w-6 h-6" /> Acceso denegado
						</div>
						<ul className="mt-3 list-disc pl-6 space-y-1 text-sm">
							{motivos.map((m, i) => (
								<li key={`${i}-${m}`}>{m}</li>
							))}
						</ul>
					</div>
				)}

				{esSalida ? (
					<Button className="bg-red-500 hover:bg-red-600 text-white" onClick={onSalida} disabled={loading}>
						{loading ? <Loader2 className="animate-spin" /> : <DoorOpen />}
						Registrar Salida
					</Button>
				) : (
					<div className="flex flex-col items-center gap-3">
						<Button className="bg-green-600 hover:bg-green-700" onClick={onEntrada} disabled={loading || !permitido}>
							{loading ? <Loader2 className="animate-spin" /> : <LogIn />}
							Registrar Ingreso
						</Button>
						{!permitido && autorizable ? (
							<Button
								variant="outline"
								className="border-amber-500 bg-amber-50 text-amber-800 hover:bg-amber-100"
								onClick={abrir}
								disabled={loading}
							>
								<ShieldCheck />
								Autorizar con motivo
							</Button>
						) : null}
					</div>
				)}
			</CardContent>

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
		</Card>
	);
};

export default EmpleadoContratistaCard;
