import { useEffect, useState } from "react";

// Caixa de fala de jogo: o texto aparece letra a letra. Tocar, Enter ou espaço
// completa a frase e depois avança. Esc ou "Pular" fecha.
export function Dialogo({ nome, falas, aoFechar }: { nome: string; falas: readonly string[]; aoFechar: () => void }) {
  const [pagina, setPagina] = useState(0);
  const [letras, setLetras] = useState(() =>
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches ? Infinity : 0);
  const texto = falas[pagina];
  const completo = letras >= texto.length;

  useEffect(() => {
    if (completo) return;
    const id = setTimeout(() => setLetras((n) => n + 1), 24);
    return () => clearTimeout(id);
  }, [letras, completo]);

  const avancar = () => {
    if (!completo) return setLetras(texto.length);
    if (pagina === falas.length - 1) return aoFechar();
    setPagina(pagina + 1);
    setLetras(0);
  };

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") aoFechar();
      else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        avancar();
      }
    };
    addEventListener("keydown", tecla);
    return () => removeEventListener("keydown", tecla);
  });

  return (
    <div role="dialog" aria-label={`Conversa com ${nome}`}
      className="fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 mx-auto max-w-xl animate-in fade-in slide-in-from-bottom-4 duration-300">
      <span className="absolute -top-4 left-5 z-10 rounded-lg border-[3px] border-folha-escura bg-caramelo px-3 py-0.5 font-heading text-lg text-white shadow-sm">
        {nome}
      </span>
      <button type="button" onClick={aoFechar}
        className="absolute -top-3 right-4 z-10 rounded-full border-2 border-folha-escura/70 bg-white px-3 py-0.5 text-xs font-semibold text-folha-escura hover:bg-menta focus-visible:ring-3 focus-visible:ring-caramelo focus-visible:outline-none">
        Pular
      </button>
      <button type="button" onClick={avancar} aria-label={completo ? (pagina === falas.length - 1 ? "Fechar conversa" : "Próxima fala") : "Mostrar a fala inteira"}
        className="relative block w-full cursor-pointer rounded-2xl border-4 border-folha-escura bg-[#fffdf6] p-1 text-left shadow-xl focus-visible:ring-3 focus-visible:ring-caramelo focus-visible:outline-none">
        <span className="block min-h-28 rounded-xl border-2 border-folha-escura/20 px-5 pt-6 pb-6 text-lg leading-snug font-semibold text-folha-escura">
          <span aria-hidden>{texto.slice(0, letras)}<span className="invisible">{texto.slice(letras)}</span></span>
          <span className="sr-only" aria-live="polite">{texto}</span>
        </span>
        {completo && <span aria-hidden className="absolute right-5 bottom-3 animate-bounce text-folha-escura">▼</span>}
      </button>
    </div>
  );
}
