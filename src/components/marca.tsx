import { PawPrint } from "@phosphor-icons/react/dist/ssr";

export function Marca() {
  return (
    <span className="inline-flex items-center gap-2 font-heading text-2xl text-folha-escura">
      {/* No quintal (.ludico) a patinha continua caramelo e inclinada. */}
      <PawPrint weight="fill" className="size-6 text-foreground in-[.ludico]:size-7 in-[.ludico]:rotate-[-18deg] in-[.ludico]:text-caramelo" />
      Adote
    </span>
  );
}
