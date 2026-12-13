import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { CLAREIRAS, FAZENDA, FAZENDA_MODELOS, MOINHO, OBSTACULOS, PECAS, escalaFazenda } from "./vila.ts";
import { andavel, distanciaTrilha, pontoDeEncontro, VAGAS, INICIOS } from "./terreno.ts";

test("cada peça usada na vila e na fazenda existe em public/modelos", () => {
  for (const nome of PECAS.keys()) assert.ok(existsSync(`public/modelos/vila/${nome}.gltf`), nome);
  for (const nome of Object.keys(FAZENDA_MODELOS)) assert.ok(existsSync(`public/modelos/fazenda/${nome}.fbx`), nome);
  assert.equal(readdirSync("public/modelos/vila").filter((f) => f.endsWith(".gltf")).length, 161);
});

test("a fazenda entra em escala real (metros)", () => {
  const alturas = Object.fromEntries(Object.keys(FAZENDA_MODELOS).map((n) => {
    const nome = n as keyof typeof FAZENDA_MODELOS;
    return [nome, FAZENDA_MODELOS[nome].fbx[1] * escalaFazenda(nome)];
  }));
  assert.ok(alturas.TowerWindmill > 11 && alturas.TowerWindmill < 20);
  assert.ok(alturas.OpenBarn > 5 && alturas.OpenBarn < 9);
  assert.ok(alturas.WaterTower > 7 && alturas.WaterTower < 13);
  assert.ok(alturas.ChickenCoop > 1.2 && alturas.ChickenCoop < 2.5);
  assert.ok(alturas.Well > 1.6 && alturas.Well < 3);
  // Moinho, celeiro, caixa d'água, poço, galinheiro e as casinhas dos dois cercadinhos.
  assert.equal(FAZENDA.length, 7);
  assert.ok(FAZENDA.some((c) => c.nome === "TowerWindmill" && c.x === MOINHO.x && c.z === MOINHO.z));
});

test("as construções ficam em terra, longe das trilhas, das vagas e dos pontos de partida", () => {
  // Folga mínima: o corpo de um cão G (0,3 m) na vaga e o avatar (0,55 m) no encontro.
  const livres = [...VAGAS.cao, ...VAGAS.gato].flatMap(([x, z, giro]) => [[x, z, 0.3], [...pontoDeEncontro(x, z, giro), 0.55]]);
  livres.push(...Object.values(INICIOS).map(([x, z]) => [x, z, 1]));
  for (const o of OBSTACULOS) {
    assert.ok(andavel(o.x, o.z), `${o.x},${o.z}`);
    for (const [x, z, folga] of livres) assert.ok(Math.hypot(o.x - x, o.z - z) > o.raio + folga, `${o.x},${o.z} perto de ${x},${z}`);
    // O moinho já era o fim da trilha dos cães; o resto não pode cortar caminho.
    if (Math.hypot(o.x - MOINHO.x, o.z - MOINHO.z) > 3) assert.ok(distanciaTrilha(o.x, o.z) > o.raio + 1.5, `${o.x},${o.z} na trilha`);
  }
  assert.ok(CLAREIRAS.length >= OBSTACULOS.length / 20);
});
