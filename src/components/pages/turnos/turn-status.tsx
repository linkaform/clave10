"use client"
import { CloseShiftModal } from "@/components/modals/close-shift-modal";
import { StartShiftModal } from "@/components/modals/start-shift-modal";
import TakePhotoGuard from "@/components/modals/take-photo-guard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { capitalizeOnlyFirstLetter } from "@/lib/utils";
import React, { Dispatch, SetStateAction, useEffect, useState } from "react";
import Image from "next/image";
import { ViewPhotoGuard } from "@/components/modals/view-photo-guard";
import DeletePhotoGuard from "@/components/modals/eliminar-photo-guard";
import useAuthStore from "@/store/useAuthStore";
import { prefetchDeviceLocation } from "@/lib/geolocation";
import { Imagen } from "@/components/upload-Image";

const TurnStatus = ({
	shift,
	evidencia,
	setEvidencia,
	identificacion,
	setIdentificacion,
	nombreSuplente,
	forceOpenStartPhoto,
	setForceOpenStartPhoto
  }: {
	shift: any;
	evidencia: Imagen[];
	setEvidencia: Dispatch<SetStateAction<Imagen[]>>;
	identificacion: Imagen[];
	setIdentificacion: Dispatch<SetStateAction<Imagen[]>>;
	nombreSuplente: string;
	forceOpenStartPhoto: boolean;
	setForceOpenStartPhoto: Dispatch<SetStateAction<boolean>>;
  }) => {
  
  	const [currentDateTime, setCurrentDateTime] = useState(shift?.guard.status_turn =="Turno Abierto"? shift?.guard.checkin_date: shift?.guard.checkout_date);
  	const turno =  capitalizeOnlyFirstLetter(shift?.guard.status_turn?? "")
	const checkin_id = shift?.booth_status?.checkin_id
	const configException = !!shift?.guard?.config_exception
	const { userIdSoter} = useAuthStore()
	const isUserActiveTurn = userIdSoter==shift?.guard.user_id && shift?.guard.status_turn =="Turno Abierto"
	const [openStartShift, setOpenStartShift] = useState(false)
	const [openCloseShift, setOpenCloseShift] = useState(false);

	const [openClosePhotoModal, setOpenClosePhotoModal] = useState(false);
	const [openStartPhotoModal, setOpenStartPhotoModal] = useState(false);

	const [openStartView, setOpenStartView] = useState(false);
	const [openCloseView, setOpenCloseView] = useState(false);

	const [openDeletePhoto, setOpenDeletePhoto] = useState(false);
	// Roles seleccionados al tomar la foto de inicio / cierre de turno
	const [rolesInicio, setRolesInicio] = useState<string[]>([]);
	const [rolesCierre, setRolesCierre] = useState<string[]>([]);
	console.log(rolesCierre)
	const location = shift?.location?.name?? "";
	const area = shift?.location?.area?? ""

	useEffect(() => {
	if (shift?.guard.status_turn === "Turno Abierto" && shift?.guard.checkin_date) {
		setCurrentDateTime(shift?.guard.checkin_date);
	} else if (shift?.guard.checkout_date) {
		setCurrentDateTime(shift?.guard.checkout_date);
	}
	}, [shift?.guard.status_turn, shift?.guard.checkin_date, shift?.guard.checkout_date]);

	const [formattedDate, formattedTime] = (() => {
	if (!currentDateTime || typeof currentDateTime !== "string") return ["", ""];
	const [date, time24] = currentDateTime.split(" ");
	if (!time24) return [date, ""];

	const [hh, mm] = time24.split(":");
	let hours = parseInt(hh, 10);
	const ampm = hours >= 12 ? "PM" : "AM";
	hours = hours % 12 || 12;

	return [date, `${String(hours).padStart(2, "0")}:${mm} ${ampm}`];
	})();


	console.log("currentDateTime",formattedDate, formattedTime)


	useEffect(() => {
	if (openClosePhotoModal === true && identificacion && identificacion.length > 0) {
		setTimeout(() => {
			setOpenCloseShift(true);
		}, 800);
	}
	}, [openClosePhotoModal, identificacion]);

	useEffect(() => {
		if (openStartPhotoModal === true && evidencia && evidencia.length > 0) {
			setTimeout(() => {
				setOpenStartShift(true);
			}, 800);
		}
	}, [openStartPhotoModal, evidencia]);

	// Pide la ubicación (y el permiso) al empezar el flujo de inicio de turno,
	// no al confirmar: así ya está lista cuando se manda el check-in.
	useEffect(() => {
		if (openStartPhotoModal || openStartShift) prefetchDeviceLocation();
	}, [openStartPhotoModal, openStartShift]);

	useEffect(() => {
		if (forceOpenStartPhoto) {
			setOpenStartPhotoModal(true);  
			setForceOpenStartPhoto(false);
		}
	}, [forceOpenStartPhoto, setForceOpenStartPhoto]);
	
	useEffect(()=>{
		console.log("userNameSoter", userIdSoter,isUserActiveTurn)
		if(shift?.guard?.start_turn_image?.length>0 && isUserActiveTurn)
			setEvidencia(shift?.guard?.start_turn_image)
		if(shift?.guard?.end_turn_image  && isUserActiveTurn)
			setIdentificacion(shift?.guard?.end_turn_image?.length)
	
	},[shift?.guard?.start_turn_image, shift?.guard?.end_turn_image, setEvidencia, setIdentificacion, shift?.booth_status?.guard_on_dutty, userIdSoter, shift?.guard?.user_id, isUserActiveTurn])
	const rolesParaCierre =
	Array.isArray(shift?.guard?.roles) && shift.guard.roles.length > 0
		? shift.guard.roles
		: rolesInicio;
  return (
    <div className="flex items-center flex-col md:flex-row justify-between md:mb-3">
      <div className="flex mb-3 lg:mb-0">
        <div className="flex flex-col">
			<p className="font-bold text-2xl">Detalles del turno</p>
			<div className="flex flex-col sm:flex-row gap-10 mt-2">

				<div
					className={`
						relative w-32 h-32 mx-auto flex flex-col items-center justify-center border-2 border-dashed
						${turno=="Turno abierto" ? "border-gray-300 bg-gray-100 cursor-not-allowed shadow-none opacity-50" : "border-gray-400 cursor-pointer shadow-[0_2px_8px_rgba(0,0,0,0.2)]"}
					`}
					onClick={() => {
						if(evidencia.length>0 || shift?.guard?.start_turn_image?.[0]?.file_url ){
							setOpenStartView(true);
						}else {
							if (turno=="Turno cerrado"){
								setOpenStartPhotoModal(true);
							}
						}
					}}
					>
					{Array.isArray(evidencia) && evidencia.length > 0 && turno=="Turno cerrado" && isUserActiveTurn&& (
						<button
							onClick={(e) => {
								e.stopPropagation();
								setOpenDeletePhoto(true)
							}}
							className="absolute top-1 right-1 bg-red-600 text-white rounded-sm px-1.5 shadow hover:bg-red-600"
							title="Eliminar imagen"
						>
						x
						</button>
					)}

					<Image
					width={112}
					height={96}
					className="w-28 h-24 object-contain"
					src={isUserActiveTurn? (evidencia[0]?.file_url || shift?.guard?.start_turn_image[0]?.file_url ||"/nouser.svg"):"/nouser.svg"}
					alt="Inicio de turno"
					/>
					<span className="text-xs text-center text-gray-600">
					Inicio de turno
					</span>
				</div>

				<DeletePhotoGuard setEvidencia={setEvidencia } open={openDeletePhoto} setOpen={setOpenDeletePhoto}>
				</DeletePhotoGuard>

				<TakePhotoGuard
					title="Tomar Fotografía"
					descripcion="Capture una fotografía de su uniforme completo antes de iniciar su turno."
					evidencia={evidencia}
					setEvidencia={setEvidencia}
					roles={rolesInicio}
					setRoles={setRolesInicio}
					modo="inicio"
					open={openStartPhotoModal}
					setOpen={setOpenStartPhotoModal}
					onSkip={() => setOpenStartShift(true)}
				>
				</TakePhotoGuard>

				<ViewPhotoGuard  evidencia={isUserActiveTurn? (evidencia || shift?.guard?.start_turn_image ||[]):[]} open={openStartView} setOpen={setOpenStartView}>
				</ViewPhotoGuard>

				<ViewPhotoGuard evidencia={identificacion}  open={openCloseView} setOpen={setOpenCloseView}>
				</ViewPhotoGuard>
				
				{/* <div
					className={`
						relative w-32 h-32 mx-auto flex flex-col items-center justify-center border-2 border-dashed
						${turno=="Turno abierto" ? "border-gray-400 cursor-pointer shadow-[0_2px_8px_rgba(0,0,0,0.2)]" : "border-gray-300 bg-gray-100 cursor-not-allowed shadow-none opacity-50"}
					`}
					onClick={() => {
						if(identificacion.length>0){
							setOpenCloseView(true);
						}else{
							if (turno=="Turno abierto"){
								setOpenClosePhotoModal(true);
							}
						}
					}}
					>
					{Array.isArray(identificacion) && identificacion.length > 0 && turno=="Turno abierto" && (
						<button
						onClick={(e) => {
							e.stopPropagation();
							setIdentificacion([]);
						}}
						className="absolute top-1 right-1 bg-red-600 text-white rounded-sm px-1.5 shadow hover:bg-red-600"
						title="Eliminar imagen"
						>
						x
						</button>
					)}

					<Image
						width={112}
						height={96}
						className="w-28 h-24 object-contain"
						src={identificacion?.[0]?.file_url  || shift?.guard?.end_turn_image?.[0]?.file_url || "/nouser.svg"}
						alt="Cierre de turno"
					/>
					<span className="text-xs text-center text-gray-600">
						Cierre de turno
					</span>
				</div> */}

				<TakePhotoGuard
					title="Tomar Fotografía"
					descripcion="Capture una fotografía de su uniforme completo antes de cerrar su turno."
					evidencia={identificacion}
					setEvidencia={setIdentificacion}
					setRoles={setRolesCierre}
					roles={rolesParaCierre} 
					modo="cierre"
					open={openClosePhotoModal}
					setOpen={setOpenClosePhotoModal}
					onSkip={() => setOpenCloseShift(true)}
				>
				</TakePhotoGuard>

				<div className="flex flex-col sm:flex-row justify-between sm:gap-10 sm:gap-y-10 items-center">
					<div>
						<p>Fecha:</p>
						<p className="mt-1">{formattedDate}</p>
					</div>

					<div>
						<p>Hora:</p>
						<p className="mt-1">{formattedTime}</p>
					</div>

					<div>
				
						<p>Estatus del Turno:</p>
						<Badge
						className={`text-white text-md  ${
						shift?.guard?.status_turn === "Turno Cerrado"
							? "bg-red-600 hover:bg-red-600"
							: "bg-green-600 hover:bg-green-600"
						}`}
						>
						{turno}
						</Badge>
					</div>
				</div>
			</div>
        </div>
      </div>

	  <div className="flex flex-col items-end">
	  	{!configException && shift?.guard?.status_turn !== "Turno Abierto" && (
			<Button
				className="w-[520px] md:w-[300px] bg-blue-600 hover:bg-blue-700"
				disabled={area === ""}
				onClick={() => {
				if (!evidencia || evidencia.length === 0) {
					setOpenStartPhotoModal(true); // Foto de inicio faltante
				} else {
					setOpenStartShift(true); // Abrir modal de iniciar turno
				}
				}}
			>
				Iniciar Turno
			</Button>
		)}

		<StartShiftModal title="Confirmación" evidencia={evidencia} roles={rolesInicio} open= {openStartShift} setOpen={setOpenStartShift} nombreSuplente={nombreSuplente} checkin_id={checkin_id}>
		</StartShiftModal>
       
		{!configException && shift?.guard?.status_turn !== "Turno Cerrado" && (
            <Button className="w-[520px] md:w-[300px] bg-red-600 hover:bg-red-700" disabled ={area==""?true:false  }
			onClick={() => {
				if (!identificacion || identificacion.length === 0) {
					setOpenClosePhotoModal(true);
				} else {
					setOpenCloseShift(true);
				}
				}}>
            Cerrar Turno
            </Button>
        )}

     	<CloseShiftModal title="Confirmación" shift={shift} area={area} location={location} identificacion={identificacion} roles={rolesParaCierre} open={openCloseShift} setOpen={setOpenCloseShift} checkin_id={checkin_id} onClosed={() => setIdentificacion([])}>
      	</CloseShiftModal>

		<>
			{shift?.booth_status?.status=="No Disponible" && shift?.guard?.status_turn === "Turno Cerrado" ?
			<div className="text-red-500 break-all ml-2">
				* Fuerce el cierre de la caseta para iniciar turno
			</div>
			:null}
		</>

		{area==""?
		<div className="text-red-500">
			Selecciona una caseta para iniciar turno
		</div>
		:null}
		
		{shift?.guard?.status_turn == "Turno Cerrado" &&(evidencia?.length ?? 0) === 0?
		<div className="text-red-500">
			Tomate una fotografía para iniciar turno.
		</div>
		:null}

		{shift?.guard?.status_turn == "Turno Abierto" && (identificacion?.length ?? 0) === 0?
		<div className="text-red-500">
			Tomate una fotografía para cerrar turno.
		</div>
		:null}


	  </div>
    </div>
  );
};

export default TurnStatus;