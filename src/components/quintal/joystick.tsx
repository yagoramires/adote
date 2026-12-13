import { useRef, useState, type PointerEvent } from "react";
import { cn } from "@/lib/utils";

export type Vetor = React.RefObject<{ x: number; y: number }>;

const CURSO = 32; // px que o botão percorre do centro até a borda

// Controle analógico para telas de toque. x para a direita, y para baixo, no máximo 1.
export function Joystick({ aoMover, className }: { aoMover: (x: number, y: number) => void; className?: string }) {
  const base = useRef<HTMLDivElement>(null);
  const [botao, setBotao] = useState<[number, number]>([0, 0]);
  const mover = (e: PointerEvent) => {
    const r = base.current!.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / CURSO, y = (e.clientY - r.top - r.height / 2) / CURSO;
    const forca = Math.hypot(x, y);
    if (forca > 1) [x, y] = [x / forca, y / forca];
    aoMover(x, y);
    setBotao([x, y]);
  };
  const soltar = () => {
    aoMover(0, 0);
    setBotao([0, 0]);
  };
  return (
    <div
      ref={base}
      aria-hidden
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); mover(e); }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && mover(e)}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      className={cn("size-28 touch-none rounded-full border border-white/60 bg-black/25 shadow-sm backdrop-blur-sm select-none", className)}
    >
      <span
        className="absolute top-1/2 left-1/2 -mt-6 -ml-6 size-12 rounded-full bg-white/90 shadow-md"
        style={{ translate: `${botao[0] * CURSO}px ${botao[1] * CURSO}px` }}
      />
    </div>
  );
}
