/* eslint-disable react-hooks/exhaustive-deps */
"use client";

import Link from "next/link";
import { AlertTriangle, DoorOpen, Package, Route, ShieldAlert, Wrench } from "lucide-react";
import { useGetMenus } from "@/hooks/useGetMenus";
import type { MenuConfig, MenuItem } from "@/types/menu-types";

const normaliza = (texto?: string) =>
	(texto ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Opción "Reportes › Reportes Concesionados" del menú del usuario. Su key sale
// del catálogo de Menús de LinkaForm, así que se reconoce por la liga o el nombre.
const esMenuReporteConcesionados = (item: MenuItem) => {
	const nombre = normaliza(`${item.key} ${item.label}`);
	return (
		normaliza(item.href).includes("reporte_concesionados") ||
		(nombre.includes("reporte") && nombre.includes("concesionad"))
	);
};

const tieneMenu = (menuConfig: MenuConfig | null, coincide: (item: MenuItem) => boolean) =>
	!!menuConfig?.modules?.some((modulo) =>
		modulo.sections?.some((seccion) => seccion.items?.some(coincide)),
	);

type Reporte = {
	name: string;
	path: string;
	icon?: React.ReactNode;
	description: string;
	enabled: boolean;
	// Si se define, la tarjeta solo sale cuando el usuario tiene esa opción en su menú.
	menu?: (item: MenuItem) => boolean;
};

const REPORTS: Reporte[] = [
	{
		name: "Reporte de Asistencias",
		path: "/dashboard/reportes/reporte_asistencias",
		icon: <AlertTriangle className="w-8 h-8 text-yellow-500" />,
		description: "Gestión de asistencias.",
		enabled: true,
	},
	{
		name: "Reporte de Artículos Concesionados",
		path: "/dashboard/reportes/reporte_concesionados",
		icon: <Package className="w-8 h-8 text-blue-500" />,
		description: "Préstamos, devoluciones y cierres forzados.",
		enabled: true,
		menu: esMenuReporteConcesionados,
	},
	{
		name: "Reporte de Fallas",
		path: "/dashboard/reportes/reporte_fallas",
		icon: <Wrench className="w-8 h-8 text-red-500" />,
		description: "Fallas abiertas y resueltas por área, objeto y responsable.",
		enabled: true,
	},
	{
		name: "Reporte de Accesos",
		path: "/dashboard/reportes/reporte_accesos",
		icon: <DoorOpen className="w-8 h-8 text-green-600" />,
		description: "Entradas y salidas de visitas, contratistas, transportistas y empleados.",
		enabled: true,
	},
	{
		name: "Reporte de Incidencias",
		path: "/dashboard/reportes/reporte_incidencias",
		icon: <ShieldAlert className="w-8 h-8 text-orange-500" />,
		description: "Incidencias por lugar, tipo, gravedad y afectación patrimonial.",
		enabled: true,
	},
	{
		name: "Reporte de Rondines",
		path: "/dashboard/reportes/reporte_rondines",
		icon: <Route className="w-8 h-8 text-purple-600" />,
		description: "Recorridos de los guardias, puntos revisados e incidencias encontradas.",
		enabled: true,
	},
];

const ReportsListPage = () => {
	const { menuConfig } = useGetMenus();
	// Mientras carga el menú no se muestran los reportes que dependen de él.
	const reportes = REPORTS.filter((r) => !r.menu || tieneMenu(menuConfig, r.menu));

	return (
		<div className="h-screen mt-8 flex flex-col items-center">
			<h1 className="text-3xl font-bold mb-8">Reportes</h1>
			<div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full max-w-6xl">
				{reportes.map((report) =>
					report.enabled ? (
						<Link
							key={report.name}
							href={report.path}
							className="flex items-center gap-4 p-6 bg-white rounded-lg shadow hover:shadow-lg transition cursor-pointer border border-gray-200 hover:bg-gray-50"
						>
							<div>{report.icon}</div>
							<div>
								<div className="font-semibold text-lg">{report.name}</div>
								<div className="text-gray-500 text-sm">
									{report.description}
								</div>
							</div>
						</Link>
					) : (
						<div
							key={report.name}
							className="flex items-center gap-4 p-6 bg-gray-100 rounded-lg border border-gray-200 opacity-60 cursor-not-allowed"
						>
							<div>{report.icon}</div>
							<div>
								<div className="font-semibold text-lg text-gray-400">
									{report.name}
								</div>
								<div className="text-gray-400 text-sm">
									{report.description}
								</div>
							</div>
						</div>
					)
				)}
			</div>
		</div>
	);
};

export default ReportsListPage;