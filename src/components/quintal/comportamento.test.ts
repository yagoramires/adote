import assert from "node:assert/strict";
import { test } from "node:test";
import { proximaAcao, pontoNaClareira, sementeira } from "./comportamento.ts";
import { obstaculosFixos } from "./colisao.ts";
import { andavel, CERCADO, LONGE_DO_CERCADO, vagasDoCercado } from "./terreno.ts";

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

test("os passeios ficam na clareira e evitam os outros pets", () => {
  const sorte = sementeira(3);
  for (const [x, z] of vagasDoCercado(12)) {
    const vizinho = { x: x + 1, z };
    assert.ok(pontoNaClareira(sorte, { x, z }, []));
    for (let i = 0; i < 100; i++) {
      const alvo = pontoNaClareira(sorte, { x, z }, [vizinho]);
      if (!alvo) continue;
      assert.ok(andavel(alvo.x, alvo.z));
      assert.ok(Math.hypot(alvo.x - x, alvo.z - z) <= 1.1);
      assert.ok(Math.hypot(alvo.x - vizinho.x, alvo.z - vizinho.z) >= 1.2);
    }
  }
});

test("os figurantes passeiam fora do cercado sem esbarrar em árvores e rochas", () => {
  const sorte = sementeira(5);
  const fixos = obstaculosFixos();
  for (const [x, z] of LONGE_DO_CERCADO) {
    assert.ok(Math.abs(x) > CERCADO.lado || z > CERCADO.frente, "a vaga fica fora do cercado");
    for (let i = 0; i < 100; i++) {
      const alvo = pontoNaClareira(sorte, { x, z }, []);
      assert.ok(alvo, "fora do cercado ainda acha para onde andar");
      assert.ok(andavel(alvo.x, alvo.z));
      assert.ok(Math.hypot(alvo.x - x, alvo.z - z) <= 1.1);
      assert.ok(fixos.every((o) => Math.hypot(o.x - alvo.x, o.z - alvo.z) > o.raio + 0.5));
    }
  }
});
