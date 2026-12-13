import { notFound } from "next/navigation";
import { FichaAnimal } from "@/components/publico/ficha-animal";
import { Modal } from "@/components/publico/modal";
import { animalPorSlug } from "@/lib/publico";


// Página por animal renderiza na hora (dados vêm do cache com tag "publico").
export const instant = false;

export default async function AnimalModal({ params }: PageProps<"/animal/[slug]">) {
  const animal = await animalPorSlug((await params).slug);
  if (!animal) notFound();
  return (
    <Modal>
      <FichaAnimal animal={animal} />
    </Modal>
  );
}
