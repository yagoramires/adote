import { notFound } from "next/navigation";
import { Vitrine } from "@/components/quintal/vitrine";

// Vitrine dos modelos e clipes dos pets: ferramenta de desenvolvimento, fora do ar em produção.
export default function Pets() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="flex-1">
      <Vitrine />
    </main>
  );
}
