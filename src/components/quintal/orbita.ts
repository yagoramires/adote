import { useMemo, useRef, type MouseEvent, type PointerEvent } from "react";

// Pixels percorridos acima dos quais o gesto é giro, não clique.
const ARRASTO = 6;
const SENSIBILIDADE = 0.006; // radianos por pixel
export const ZOOM = { min: 0.45, max: 3.4 }; // fração da distância padrão da câmera

export type Orbita = React.RefObject<{ giro: number; zoom: number }>;

// Gira o vetor (x, z) do plano do chão pelo ângulo da câmera em torno do eixo Y.
export function girar(x: number, z: number, angulo: number) {
  const c = Math.cos(angulo), s = Math.sin(angulo);
  return [c * x + s * z, c * z - s * x] as const;
}

export function aproximar(zoom: number, fator: number) {
  return Math.min(ZOOM.max, Math.max(ZOOM.min, zoom * fator));
}

// Arrastar gira, a rodinha e a pinça (trackpad ou dois dedos) aproximam.
// Depois de um gesto, o soltar não vira clique no chão nem num pet.
export function useOrbita() {
  const orbita = useRef({ giro: 0, zoom: 1 });
  const dedos = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef({ percorrido: 0, ativo: false });

  const controles = useMemo(() => {
    const distancia = () => {
      const [a, b] = [...dedos.current.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const soltar = (e: PointerEvent) => { dedos.current.delete(e.pointerId); };
    function rodinha(e: WheelEvent) {
      e.preventDefault(); // sem isso a página rola ou o navegador amplia tudo
      orbita.current.zoom = aproximar(orbita.current.zoom, Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0012)));
    }
    return {
      onPointerDown: (e: PointerEvent) => {
        // Ponteiro primário = nada mais apertado; limpa quem soltou fora do quintal (senão o próximo clique é engolido)
        if (e.isPrimary) dedos.current.clear();
        if (dedos.current.size === 0) gesto.current = { percorrido: 0, ativo: false };
        dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (dedos.current.size > 1) gesto.current.ativo = true;
      },
      onPointerMove: (e: PointerEvent) => {
        const antes = dedos.current.get(e.pointerId);
        if (!antes || !e.buttons) return;
        const dx = e.clientX - antes.x, dy = e.clientY - antes.y;
        if (dedos.current.size === 2) {
          const anterior = distancia();
          dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          orbita.current.zoom = aproximar(orbita.current.zoom, anterior / Math.max(1, distancia()));
          return;
        }
        dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        gesto.current.percorrido += Math.hypot(dx, dy);
        if (gesto.current.percorrido > ARRASTO) gesto.current.ativo = true;
        orbita.current.giro -= dx * SENSIBILIDADE;
      },
      onPointerUp: soltar,
      onPointerCancel: soltar,
      onClickCapture: (e: MouseEvent) => { if (gesto.current.ativo) e.stopPropagation(); },
      // Rodinha nativa: o onWheel do React é passivo e não deixa cancelar a rolagem.
      ref: (el: HTMLDivElement | null) => {
        el?.addEventListener("wheel", rodinha, { passive: false });
        return () => el?.removeEventListener("wheel", rodinha);
      },
    };
  }, []);
  return { orbita, controles };
}
