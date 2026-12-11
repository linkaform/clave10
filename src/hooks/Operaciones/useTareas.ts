import {
  TareaDetail,
  TareaEvidence,
  TareaFiltersState,
  TareaFormValues,
  TareaOptions,
  TareaRow,
  TareaStatus,
  addTareaCommentSdk,
  changeTareaStatusSdk,
  createTareaSdk,
  getTareaOptionsSdk,
  getTareaSdk,
  listTareasSdk,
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
  users: [],
};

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

// Prioridades, estatus, transiciones y responsables posibles: cambian poco.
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

// Tras escribir se refresca la lista y el detalle abierto. Las ediciones lo
// hacen también si fallan (onSettled): un 409/403 casi siempre significa que
// alguien más cambió la tarea, y sin refrescar el panel seguiría mostrando el
// estatus viejo con botones que ya no aplican.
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
    mutationFn: async (values: TareaFormValues) =>
      unwrap<{ id: string; folio: string }>(await createTareaSdk(values), {
        id: "",
        folio: "",
      }),
    onSuccess: invalidate,
  });
};

export const useUpdateTarea = () => {
  const invalidate = useInvalidateTareas();
  return useMutation({
    mutationFn: async ({
      id,
      values,
    }: {
      id: string;
      values: Partial<TareaFormValues>;
    }) => unwrap(await updateTareaSdk(id, values), {}),
    onSettled: invalidate,
  });
};

export const useChangeTareaStatus = () => {
  const invalidate = useInvalidateTareas();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: TareaStatus }) =>
      unwrap(await changeTareaStatusSdk(id, status), {}),
    onSettled: invalidate,
  });
};

export const useAddTareaComment = () => {
  const invalidate = useInvalidateTareas();
  return useMutation({
    mutationFn: async ({
      id,
      text,
      photos = [],
      files = [],
    }: {
      id: string;
      text: string;
      photos?: TareaEvidence[];
      files?: TareaEvidence[];
    }) => unwrap(await addTareaCommentSdk(id, text, photos, files), {}),
    onSettled: invalidate,
  });
};
