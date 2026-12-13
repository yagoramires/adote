import { Painel } from "./painel";

// Painel só existe depois do login (no navegador): não há casca estática para validar.
export const instant = false;

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <Painel>{children}</Painel>;
}
