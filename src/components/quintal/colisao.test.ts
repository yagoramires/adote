import assert from "node:assert/strict";
import { test } from "node:test";
import { mover, obstaculos, RAIO_AVATAR, rota } from "./colisao.ts";
import { ARVORES, LOTES, ROCHAS } from "./distribuicao.ts";
import { pontoDeEncontro, VAGAS } from "./terreno.ts";
import { MOINHO, OBSTACULOS } from "./vila.ts";

const inicio = { x: 0, z: 4 };
const pedra = { x: 0, z: 0, raio: 0.8 };

test("uma passada longa não atravessa a pedra e o espaço livre depende do avatar", () => {
  for (const raio of Object.values(RAIO_AVATAR)) {
    const fim = mover(inicio, 0, -9, raio, [pedra]);
    assert.ok(Math.abs(fim.z - raio - pedra.raio) < 1e-8);
    assert.deepEqual(mover(fim, 0, -1, raio, [pedra]), fim);
    assert.ok(mover(fim, 0, 1, raio, [pedra]).z > fim.z);
  }
});

test("um impacto quase frontal não faz o pet andar de lado enquanto a tecla continua pressionada", () => {
  const raio = RAIO_AVATAR.cao;
  const contato = mover({ x: 0.005, z: 2 }, 0, -1, raio, [pedra]);
  let p = contato;
  for (let i = 0; i < 90; i++) p = mover(p, 0, -0.024, raio, [pedra]);
  assert.ok(Math.hypot(p.x - contato.x, p.z - contato.z) < 1e-8);
  assert.ok(Math.abs(Math.hypot(p.x, p.z) - raio - pedra.raio) < 1e-8);
});

test("o movimento diagonal desliza pela lateral e respeita o segundo obstáculo", () => {
  const raio = 0.2;
  const aoLado = { ...pedra, x: 1.6, z: 1 };
  const fim = mover({ x: 0, z: 1 }, 2, -1, raio, [pedra, aoLado]);
  assert.ok(Math.abs(fim.x - 0.6) < 1e-8);
  assert.equal(fim.z, 1);
});

test("troncos, rochas, moinho e casas têm colisão e o calçamento não interrompe a trilha", () => {
  const objetos = obstaculos([]);
  assert.ok(objetos.some(o => o.x === MOINHO.x && o.z === MOINHO.z && o.raio === MOINHO.raio));
  assert.ok(OBSTACULOS.every(o => objetos.includes(o)));
  for (const nome of [...ARVORES, ...ROCHAS]) {
    for (const { x, z } of LOTES.get(nome)!) {
      assert.ok(objetos.some(o => o.x === x && o.z === z && o.raio > 0));
    }
  }
  assert.deepEqual(mover(inicio, 0, -4, RAIO_AVATAR.cao, objetos), { x: 0, z: 0 });
});

test("um clique além do obstáculo gera um desvio e um clique dentro para na borda", () => {
  const raio = RAIO_AVATAR.cao;
  const alvo = { x: 0, z: -2 };
  const pontos = rota(inicio, alvo, raio, [pedra]);
  assert.ok(pontos.length > 1);
  assert.deepEqual(pontos.at(-1), alvo);
  const [borda] = rota(inicio, pedra, raio, [pedra]);
  assert.ok(borda.z >= raio + pedra.raio && borda.z < raio + pedra.raio + 0.05);
});

test("os dois avatares chegam a todas as vagas ocupadas sem atravessar os pets nem o cenário", () => {
  const pets = (["cao", "gato"] as const).flatMap(especie =>
    VAGAS[especie].map(([x, z, giro]) => ({ especie, x, z, giro, porte: "G" as const })));
  const objetos = obstaculos(pets);
  for (const raio of Object.values(RAIO_AVATAR)) {
    for (const pet of pets) {
      const [x, z] = pontoDeEncontro(pet.x, pet.z, pet.giro);
      let p = inicio;
      for (const q of rota(p, { x, z }, raio, objetos)) {
        const fim = mover(p, q.x - p.x, q.z - p.z, raio, objetos);
        assert.ok(Math.hypot(fim.x - q.x, fim.z - q.z) < 1e-6);
        p = fim;
      }
      assert.ok(Math.hypot(p.x - x, p.z - z) < 1e-6);
    }
  }
});
