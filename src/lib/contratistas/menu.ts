// Menú de Contratistas fijo en el front mientras no está en el catálogo de menús.
// Solo con NEXT_PUBLIC_CONTRATISTAS_MENU=1 (staging). Las keys son las que llevará
// el catálogo: al darlo de alta ahí, se borra este archivo y no cambia ninguna pantalla.
import type { MenuConfig, MenuModule } from "@/types/menu-types";

export const MENU_CONTRATISTAS_ACTIVO = process.env.NEXT_PUBLIC_CONTRATISTAS_MENU === "1";

const item = (key: string, label: string, href: string, order: number) =>
  ({ key: `contratistas_${key}`, label, type: "link", href, order }) as const;

export const MODULO_CONTRATISTAS: MenuModule = {
  id: "contratistas",
  key: "contratistas",
  label: "Contratistas",
  order: 900,
  columns: 2,
  sections: [
    {
      id: "contratistas_empresa",
      key: "contratistas_empresa",
      label: "Mi empresa",
      order: 1,
      column: 1,
      items: [
        item("mi_empresa", "Mi empresa", "/contratistas/mi-empresa", 1),
        item("configuracion", "Configuración", "/contratistas/configuracion", 2),
      ],
    },
    {
      id: "contratistas_relaciones",
      key: "contratistas_relaciones",
      label: "Relaciones",
      order: 2,
      column: 2,
      items: [
        item("clientes", "Clientes", "/contratistas/clientes", 1),
        item("contratistas", "Contratistas", "/contratistas/contratistas", 2),
        item("nuevo_contrato", "Nuevo contrato", "/contratistas/contratos/nuevo", 3),
      ],
    },
  ],
};

/** Agrega el módulo si la bandera está prendida y el catálogo aún no lo trae. */
export function conMenuContratistas(config: MenuConfig): MenuConfig {
  if (!MENU_CONTRATISTAS_ACTIVO || config.modules.some((m) => m.key === MODULO_CONTRATISTAS.key)) return config;
  return { ...config, modules: [...config.modules, MODULO_CONTRATISTAS] };
}
