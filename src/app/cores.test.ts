import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync("src/app/globals.css", "utf8");

function bloco(seletor: string) {
  const ini = css.indexOf(`${seletor} {`);
  assert.ok(ini >= 0, `bloco ${seletor} não encontrado`);
  const corpo = css.slice(ini, css.indexOf("}", ini));
  return Object.fromEntries([...corpo.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

const raiz = bloco(":root");
const cor = (nome: string): string => {
  const v = raiz[nome];
  const ref = v?.match(/^var\((--[\w-]+)\)$/);
  return ref ? cor(ref[1]) : v;
};

// Contraste WCAG 2.1 entre duas cores #rrggbb.
function contraste(a: string, b: string) {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

test("textos e botões da paleta nova passam AA (4,5:1)", () => {
  for (const [frente, fundo] of [
    ["--primary-foreground", "--primary"],
    ["--caramelo-escuro", "--background"],
    ["--caramelo-escuro", "--card"],
    ["--foreground", "--background"],
    ["--muted-foreground", "--background"],
  ]) {
    const c = contraste(cor(frente), cor(fundo));
    assert.ok(c >= 4.5, `${frente} sobre ${fundo}: ${c.toFixed(2)}`);
  }
});

test("o quintal mantém DynaPuff, cantos de 16px e as cores antigas", () => {
  const ludico = bloco(".ludico");
  assert.equal(ludico["--font-titulo"], "var(--font-ludica)");
  assert.equal(ludico["--radius"], "1rem");
  assert.equal(ludico["--folha-escura"], "#1f4d38");
  assert.equal(ludico["--caramelo"], "#e3a04b");
});

test("títulos e hover do botão seguem o escopo (o quintal continua DynaPuff e verde)", () => {
  const regra = css.slice(css.indexOf("h1,\n  h2,\n  h3 {"), css.indexOf("}", css.indexOf("h1,\n  h2,\n  h3 {")));
  assert.match(regra, /font-family: var\(--font-titulo\)/);
  const botao = readFileSync("src/components/ui/button.tsx", "utf8");
  assert.doesNotMatch(botao, /hover:bg-\[#/, "hover do botão não pode ter cor fixa");
});
