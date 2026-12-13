import { test } from "node:test";
import assert from "node:assert/strict";
import { TAXAS, amortecer } from "./seguir.ts";

// Resposta a um degrau, a 60 Hz e a 144 Hz, contra a curva medida no Parikrama (a partir do início do movimento).
function degrau(t: number, hz: number) {
  const v = TAXAS.map(() => 0);
  for (let i = 0; i < Math.round(t * hz); i++) {
    let alvo = 1;
    TAXAS.forEach((taxa, k) => (alvo = v[k] = amortecer(v[k], alvo, taxa, 1 / hz)));
  }
  return v[v.length - 1];
}

test("segue a curva medida e não depende do FPS", () => {
  for (const [t, ref] of [[0.3, 0.116], [0.6, 0.382], [1.0, 0.691], [1.7, 0.917]]) {
    assert.ok(Math.abs(degrau(t, 60) - ref) < 0.02, `t=${t}: ${degrau(t, 60)} vs ${ref}`);
    assert.ok(Math.abs(degrau(t, 60) - degrau(t, 144)) < 0.015); // ≈10 ms, bem dentro dos ±80 ms
  }
});

test("a câmera acompanha do início ao repouso em até 80 ms da referência", () => {
  const marcos = [[0.1, 283], [0.25, 467], [0.5, 733], [0.75, 1117], [0.9, 1600], [0.98, 2450]];
  for (const hz of [60, 144]) {
    for (const [fracao, ms] of marcos) {
      let quadro = 0;
      while (quadro < 3 * hz && degrau(quadro / hz, hz) < fracao) quadro++;
      const erro = (1000 * quadro) / hz - ms;
      assert.ok(Math.abs(erro) <= 80, `${hz} Hz, ${fracao * 100}%: ${erro} ms`);
    }
  }
});
