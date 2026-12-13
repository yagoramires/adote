import assert from "node:assert/strict";
import { test } from "node:test";
import { CASINHA, proximaAcao, pontoNoCercado, sementeira } from "./comportamento.ts";
import { CERCADO } from "./terreno.ts";

test("os pets variam as ações e não repetem a anterior", () => {
  const sorte = sementeira(7);
  for (const especie of ["cao", "gato"] as const) {
    const vistas = new Set<string>();
    let anterior;
    for (let i = 0; i < 400; i++) {
      const acao = proximaAcao(especie, false, anterior, sorte());
      if (anterior !== "Andar") assert.notEqual(acao, anterior);
      vistas.add((anterior = acao));
    }
    assert.ok(vistas.size >= 10, `${especie}: ${[...vistas]}`);
    assert.ok(proximaAcao(especie, true, undefined, 0) !== "Andar");
  }
});

test("os destinos ficam dentro do cercadinho e fora da casinha", () => {
  const sorte = sementeira(3);
  for (let i = 0; i < 300; i++) {
    const { x, z } = pontoNoCercado(sorte, [{ x: 0, z: 0 }]);
    assert.ok(Math.abs(x) < CERCADO.largura / 2 - 0.5 && Math.abs(z) < CERCADO.fundo / 2 - 0.5);
    assert.ok(Math.hypot(x - CASINHA.x, z - CASINHA.z) >= CASINHA.raio);
  }
});
