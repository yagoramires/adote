import { LinkSimple, PawPrint, X } from "@phosphor-icons/react";
import { useLayoutEffect, useRef } from "react";
import { toast } from "sonner";
import { FichaAnimal } from "@/components/publico/ficha-animal";
import type { AnimalPublico } from "@/lib/publico";
import { resumo } from "@/lib/textos";
import { cn } from "@/lib/utils";

// Tempos e curvas medidos no card de checkpoint do Parikrama (.reanimate/card/spec.md).
const SAIDA = "cubic-bezier(0.16, 1, 0.3, 1)";
const REVELA = "cubic-bezier(0.3, 0, 0.2, 1)";
const VOO = { duracao: 650, atraso: 200 };
// Na referência as transições CSS começam ~100 ms depois do clique; o voo é medido do clique.
const LATENCIA = 100;

export type PetDoCartao = { slug: string; nome: string; foto: string | null; animal?: AnimalPublico };

function Cantoneiras({ className }: { className?: string }) {
  const canto = "absolute size-3 border-caramelo";
  return (
    <span aria-hidden className={cn("pointer-events-none absolute -inset-1.5", className)}>
      <span className={cn(canto, "top-0 left-0 border-t-[1.5px] border-l-[1.5px]")} />
      <span className={cn(canto, "top-0 right-0 border-t-[1.5px] border-r-[1.5px]")} />
      <span className={cn(canto, "bottom-0 left-0 border-b-[1.5px] border-l-[1.5px]")} />
      <span className={cn(canto, "right-0 bottom-0 border-r-[1.5px] border-b-[1.5px]")} />
    </span>
  );
}

function Foto({ pet }: { pet: PetDoCartao }) {
  return pet.foto ? (
    // eslint-disable-next-line @next/next/no-img-element -- foto já comprimida no upload
    <img src={pet.foto} alt="" draggable={false} className="absolute inset-0 size-full object-cover" />
  ) : (
    <span className="absolute inset-0 grid place-items-center bg-menta">
      <PawPrint weight="duotone" className="size-1/3 text-folha-escura" />
    </span>
  );
}

// Quadro em pé ao lado do pet. Só existe enquanto o avatar está perto dele.
export function CartaoNoMundo({ pet, oculto, abrir }: { pet: PetDoCartao; oculto: boolean; abrir: (el: HTMLElement) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    ref.current?.animate(
      [{ opacity: 0, translate: "0 8px", filter: "blur(12px)" }, { opacity: 1, translate: "0 0", filter: "blur(0)" }],
      { duration: 680, easing: SAIDA, fill: "backwards" },
    );
  }, []);
  return (
    <button
      ref={ref}
      type="button"
      data-cartao={pet.slug}
      onClick={() => abrir(ref.current!)}
      aria-label={`Abrir a história de ${pet.nome}`}
      className={cn(
        "group relative block aspect-[396/705] h-[min(196px,24dvh)] cursor-pointer rounded-[2px] bg-folha-escura shadow-xl ring-1 ring-black/50",
        "transition-transform duration-300 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-caramelo",
        oculto && "invisible",
      )}
    >
      <span className="absolute inset-0 overflow-hidden rounded-[2px]">
        <Foto pet={pet} />
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2 pt-6 pb-2 text-left">
          <span className="block font-heading text-lg leading-tight text-white">{pet.nome}</span>
          <span className="text-[11px] tracking-wide text-white/80 uppercase">Ver história</span>
        </span>
      </span>
      <Cantoneiras />
    </button>
  );
}

// Mesmo quadro dos pets, na porta de cada casa. É um <a> comum porque o
// <Html> do drei monta outra raiz React, sem o contexto do roteador.
// foco: posição horizontal do bicho na foto, já que o card é bem mais estreito que ela.
export function CartaoCasa({ titulo, chamada, href, foto, foco }: { titulo: string; chamada: string; href: string; foto: string; foco: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    ref.current?.animate(
      [{ opacity: 0, translate: "0 8px", filter: "blur(12px)" }, { opacity: 1, translate: "0 0", filter: "blur(0)" }],
      { duration: 680, easing: SAIDA, fill: "backwards" },
    );
  }, []);
  return (
    <a
      ref={ref}
      href={href}
      data-casa={href}
      className={cn(
        "group relative block aspect-[396/705] h-[min(270px,34dvh)] rounded-[2px] bg-folha-escura shadow-xl ring-1 ring-black/50",
        "transition-transform duration-300 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-caramelo",
      )}
    >
      <span className="absolute inset-0 overflow-hidden rounded-[2px]">
        {/* eslint-disable-next-line @next/next/no-img-element -- o <Html> do drei fica fora do next/image */}
        <img src={foto} alt="" draggable={false} style={{ objectPosition: `${foco} 50%` }} className="absolute inset-0 size-full object-cover" />
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2 pt-6 pb-2 text-left">
          <span className="block font-heading text-lg leading-tight text-white">{titulo}</span>
          <span className="text-[11px] tracking-wide text-white/80 uppercase">{chamada}</span>
        </span>
      </span>
      <Cantoneiras />
    </a>
  );
}

const vidro ="inline-flex h-11 items-center gap-2 rounded-full border border-caramelo/80 bg-[rgba(14,16,22,.4)] px-4 text-sm text-white shadow-[inset_0_1px_.5px_rgba(255,255,255,.5)] backdrop-blur-md transition-colors hover:bg-[rgba(14,16,22,.6)] focus-visible:ring-3 focus-visible:ring-caramelo focus-visible:outline-none";

// O quadro voa do card no mundo até o centro (FLIP) e volta ao fechar.
export function HistoriaPet({ pet, origem, aoSair, aoFechar }: {
  pet: PetDoCartao;
  origem: HTMLElement;
  aoSair: () => void;
  aoFechar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const fundo = useRef<HTMLDivElement>(null);
  const quadro = useRef<HTMLDivElement>(null);
  const moldura = useRef<HTMLSpanElement>(null);
  const conteudo = useRef<HTMLDivElement>(null);
  const barra = useRef<HTMLDivElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const sub = useRef<HTMLParagraphElement>(null);
  const controles = useRef<HTMLDivElement>(null);
  const fechando = useRef(false);

  // O card do mundo é vertical e o quadro final é largo: em vez de escalar
  // (o que esticaria a foto), o voo anima as quatro bordas do retângulo.
  const bordas = (r: DOMRect) => ({ top: `${r.top}px`, right: `${innerWidth - r.right}px`, bottom: `${innerHeight - r.bottom}px`, left: `${r.left}px` });
  const noCard = () => bordas(origem.getBoundingClientRect());
  const noCentro = () => bordas(quadro.current!.getBoundingClientRect());

  useLayoutEffect(() => {
    // Em desenvolvimento o React roda o efeito duas vezes: a segunda mediria o
    // quadro já preso no card pela primeira animação e cancelaria o voo.
    if (dialogo.current!.open) return;
    dialogo.current!.showModal();
    const animar = (el: Element | null, quadros: Keyframe[], opcoes: KeyframeAnimationOptions) =>
      el?.animate(quadros, { fill: "backwards", ...opcoes });
    animar(fundo.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: LATENCIA + 120, easing: "ease-out" });
    animar(quadro.current, [noCard(), noCentro()], { duration: VOO.duracao, delay: VOO.atraso, easing: "ease-in-out" });
    // A ficha entra quando o quadro pousa, como o vídeo na referência.
    animar(conteudo.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 380, delay: VOO.atraso + VOO.duracao, easing: REVELA });
    animar(barra.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 520, delay: LATENCIA + 160, easing: "ease-out" });
    animar(barra.current, [{ transform: "translateY(8px)" }, { transform: "none" }], { duration: 640, delay: LATENCIA + 160, easing: SAIDA });
    for (const [el, atraso, desfoque] of [[titulo.current, 160, true], [sub.current, 300, true], [controles.current, 360, false]] as const) {
      animar(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 560, delay: LATENCIA + atraso, easing: SAIDA });
      animar(el, [{ translate: "0 6.4px", filter: desfoque ? "blur(12px)" : "none" }, { translate: "0 0", filter: "none" }], { duration: 680, delay: LATENCIA + atraso, easing: SAIDA });
    }
    // origem e as bordas são estáveis enquanto o quadro está aberto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function fechar() {
    if (fechando.current) return;
    fechando.current = true;
    aoSair();
    const sumir = (el: Element | null, duracao: number, atraso = 0) =>
      el?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: duracao, delay: atraso, easing: "ease-in", fill: "forwards" });
    for (const el of [titulo.current, sub.current, controles.current]) {
      sumir(el, 140);
      el?.animate([{ translate: "0 0", filter: "none" }, { translate: "0 6.4px", filter: "blur(12px)" }], { duration: 160, easing: "ease-in", fill: "forwards" });
    }
    sumir(barra.current, 240);
    barra.current?.animate([{ transform: "none" }, { transform: "translateY(8px)" }], { duration: 300, easing: "ease-in", fill: "forwards" });
    sumir(moldura.current, 140);
    sumir(conteudo.current, 300, 140);
    sumir(fundo.current, 300, 550);
    const volta = quadro.current!.animate([noCentro(), noCard()], {
      duration: VOO.duracao, delay: VOO.atraso, easing: "ease-in-out", fill: "forwards",
    });
    volta.finished.then(() => {
      dialogo.current?.close();
      aoFechar();
    });
  }

  async function copiarLink() {
    await navigator.clipboard.writeText(new URL(`/animal/${pet.slug}`, location.origin).toString());
    toast.success("Link copiado.");
  }

  const a = pet.animal;
  return (
    <dialog
      ref={dialogo}
      data-historia=""
      role="dialog"
      aria-labelledby="historia-titulo"
      onCancel={(e) => { e.preventDefault(); fechar(); }}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none overflow-hidden bg-transparent p-0 text-white backdrop:bg-transparent"
    >
      <div ref={fundo} className="absolute inset-0 bg-[#0b0c10]/55" onClick={fechar} />

      <div
          ref={quadro}
          data-historia-quadro=""
          className="absolute inset-x-3 top-3 bottom-[80px] rounded-[2px] bg-folha-escura shadow-2xl ring-1 ring-black/60 sm:inset-x-[max(51px,calc((100%-1100px)/2))] sm:top-[6dvh] sm:bottom-[90px]"
        >
          <div className="absolute inset-0 overflow-hidden rounded-[2px]">
            <Foto pet={pet} />
            <div ref={conteudo} className="absolute inset-0 overflow-y-auto overscroll-contain bg-background p-4 text-foreground sm:p-8">
              {a ? (
                <FichaAnimal animal={a} />
              ) : (
                <p className="font-heading text-3xl">{pet.nome}</p>
              )}
            </div>
          </div>
          <span ref={moldura} aria-hidden className="pointer-events-none absolute -inset-2"><Cantoneiras /></span>
      </div>

      <div ref={barra} data-historia-barra="" className="absolute inset-x-4 bottom-[22.5px] flex items-end justify-between gap-3 sm:inset-x-[51px]">
        <div className="min-w-0">
          <h2 ref={titulo} data-historia-titulo="" id="historia-titulo" className="truncate font-heading text-2xl leading-tight text-white sm:text-[27px]">
            {pet.nome}
          </h2>
          {a && <p ref={sub} className="truncate text-xs tracking-wide text-white/70 uppercase">{resumo(a)}</p>}
        </div>
        <div ref={controles} className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={copiarLink} className={vidro}>
            <LinkSimple className="size-4" /><span className="hidden sm:inline">Copiar link</span>
          </button>
          <button type="button" onClick={fechar} className={vidro} autoFocus>
            <X className="size-4" /><span className="hidden sm:inline">Fechar</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
