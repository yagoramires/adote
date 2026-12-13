import { Cat, Dog } from "@phosphor-icons/react/dist/ssr";

/** Colinas do sítio: a assinatura visual de todas as telas, até o mundo 3D existir. */
export function Horizonte({ bicho = "cachorro" }: { bicho?: "cachorro" | "gato" }) {
  const Bicho = bicho === "gato" ? Cat : Dog;
  return (
    <div aria-hidden className="pointer-events-none relative mt-auto h-40 w-full overflow-hidden sm:h-56">
      <svg viewBox="0 0 1440 240" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <path d="M0 120 C 240 40, 420 60, 640 110 S 1100 50, 1440 90 L1440 240 L0 240Z" fill="var(--menta)" />
        <path d="M0 170 C 300 110, 520 150, 760 140 S 1180 100, 1440 150 L1440 240 L0 240Z" fill="#8fc59c" />
        <path d="M0 205 C 260 175, 640 200, 900 190 S 1260 170, 1440 195 L1440 240 L0 240Z" fill="var(--folha)" />
      </svg>
      <Bicho
        weight="fill"
        className="absolute bottom-[42%] left-[68%] size-10 -scale-x-100 text-caramelo drop-shadow-sm sm:size-14"
      />
    </div>
  );
}
