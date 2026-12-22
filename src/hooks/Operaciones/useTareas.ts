import {
  TareaCreateResult,
  TareaDetail,
  TareaDiscardReason,
  TareaEvidence,
  TareaFiltersState,
  TareaFormValues,
  TareaOptions,
  TareaRequestValues,
  TareaRow,
  TareaWaitReason,
  TareaWriteResult,
  addTareaCommentSdk,
  completeTareaSdk,
  createTareaSdk,
  discardTareaSdk,
  getTareaOptionsSdk,
  getTareaSdk,
  listTareasSdk,
  pauseTareaSdk,
  reassignTareaSdk,
  resumeTareaSdk,
  startTareaSdk,
  updateTareaSdk,
} from "@/lib/tareas-sdk";
import { unwrap } from "@/hooks/Users/useUsers";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

export interface TareasPage {
  rows: TareaRow[];
  total: number;
}

const EMPTY_PAGE: TareasPage = { rows: [], total: 0 };

const EMPTY_OPTIONS: TareaOptions = {
  priorities: [],
  statuses: [],
  transitions: {},
  types: [],
  states: [],
  wait_reasons: [],
  discard_reasons: [],
  users: [],
  locations: [],
  areas: {},
  specialties: [],
  is_supervisor: false,
};

// Las ubicaciones del header (filters.locations) forman parte de la llave: al
// cambiarlas la lista se vuelve a pedir.
export const useTareas = (
  filters: TareaFiltersState,
  page: number,
  pageSize: number,
) => {
  const { data, isLoading, isFetching, error, refetch } = useQuery<TareasPage>({
    queryKey: ["tareas", filters, page, pageSize],
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    queryFn: async () =>
      unwrap(await listTareasSdk(filters, page, pageSize), EMPTY_PAGE),
  });
  return {
    tareas: data ?? EMPTY_PAGE,
    isLoading: isLoading || isFetching,
    error,
    refetch,
  };
};

// Tipos, motivos, ubicaciones, áreas, especialidades y responsables posibles:
// cambian poco.
export const useTareaOptions = () =>
  useQuery<TareaOptions>({
    queryKey: ["tareaOptions"],
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => unwrap(await getTareaOptionsSdk(), EMPTY_OPTIONS),
  });

export const useTarea = (id: string | null) =>
  useQuery<TareaDetail | null>({
    queryKey: ["tarea", id],
    enabled: !!id,
    refetchOnWindowFocus: false,
    queryFn: async () =>
      unwrap<{ tarea: TareaDetail | null }>(await getTareaSdk(id as string), {
        tarea: null,
      }).tarea,
  });

// Tras escribir se refresca la lista y el detalle abierto. Las escrituras lo
// hacen también si fallan (onSettled): un 409 casi siempre significa que alguien
// más cambió la tarea, y sin refrescar el panel seguiría con el `updated_at` y
// los botones viejos.
const useInvalidateTareas = () => {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["tareas"] });
    qc.invalidateQueries({ queryKey: ["tarea"] });
  };
};

export const useCreateTarea = () => {
  const invalidate = useInvalidateTareas();
  return useMutation({
    mutationFn: async (values: TareaFormValues | TareaRequestValues) =>
      unwrap<TareaCreateResult>(await createTareaSdk(values), {
        id: "",
        folio: "",
        updated_at: "",
      }),
    onSuccess: invalidate,
  });
};

/** Toda escritura sobre una tarea existente lleva la tarea y la versión (`updated_at`) que se leyó. */
export interface TareaWrite {
  id: string;
  updatedAt: string;
}

const EMPTY_WRITE: TareaWriteResult = {
  id: "",
  status: "asignada",
  updated_at: "",
};

const useTareaWrite = <V extends TareaWrite>(
  call: (vars: V) => Promise<unknown>,
) => {
  const invalidate = useInvalidateTareas();
  return useMutation({
    mutationFn: async (vars: V) =>
      unwrap<TareaWriteResult>(await call(vars), EMPTY_WRITE),
    onSettled: invalidate,
  });
};

export const useUpdateTarea = () =>
  useTareaWrite(
    (v: TareaWrite & { values: Partial<TareaFormValues> }) =>
      updateTareaSdk(v.id, v.updatedAt, v.values),
  );

export const useAddTareaComment = () =>
  useTareaWrite(
    (
      v: TareaWrite & {
        text: string;
        photos?: TareaEvidence[];
        files?: TareaEvidence[];
      },
    ) => addTareaCommentSdk(v.id, v.updatedAt, v.text, v.photos, v.files),
  );

// Una mutación por acción del ciclo de vida: cada una lleva sus datos y sus
// permisos. El comentario siempre es opcional.

export const useStartTarea = () =>
  useTareaWrite((v: TareaWrite & { comment?: string }) =>
    startTareaSdk(v.id, v.updatedAt, v.comment),
  );

export const usePauseTarea = () =>
  useTareaWrite(
    (
      v: TareaWrite & {
        waitReason: TareaWaitReason;
        /** AAAA-MM-DD, hoy o después. */
        nextReview: string;
        comment?: string;
      },
    ) =>
      pauseTareaSdk(v.id, v.updatedAt, {
        wait_reason: v.waitReason,
        next_review: v.nextReview,
        comment: v.comment,
      }),
  );

export const useResumeTarea = () =>
  useTareaWrite((v: TareaWrite & { comment?: string }) =>
    resumeTareaSdk(v.id, v.updatedAt, v.comment),
  );

export const useCompleteTarea = () =>
  useTareaWrite(
    (
      v: TareaWrite & {
        comment?: string;
        closingPhotos?: TareaEvidence[];
        /** El informe de una solicitud. */
        closingFiles?: TareaEvidence[];
      },
    ) =>
      completeTareaSdk(v.id, v.updatedAt, {
        comment: v.comment,
        closing_photos: v.closingPhotos,
        closing_files: v.closingFiles,
      }),
  );

export const useDiscardTarea = () =>
  useTareaWrite(
    (
      v: TareaWrite & {
        discardReason: TareaDiscardReason;
        justification: string;
      },
    ) =>
      discardTareaSdk(v.id, v.updatedAt, {
        discard_reason: v.discardReason,
        justification: v.justification,
      }),
  );

export const useReassignTarea = () =>
  useTareaWrite((v: TareaWrite & { responsible: number; comment?: string }) =>
    reassignTareaSdk(v.id, v.updatedAt, v.responsible, v.comment),
  );
