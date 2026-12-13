import { notFound } from "next/navigation";
import { Playground } from "./playground";

// Playground do cadastro com o visual 3D: ferramenta de desenvolvimento, fora do ar em produção.
export default function Cadastro() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Playground />;
}
