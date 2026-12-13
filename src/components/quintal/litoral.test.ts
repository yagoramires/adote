import assert from "node:assert/strict";
import { test } from "node:test";
import { criarIlhas } from "./ilhas.ts";
import { criarOndas } from "./oceano.ts";
import { andavel, AREIA, INICIOS, MOINHO, piso, RAIO } from "./terreno.ts";

test("as ilhas são uma malha válida e ficam fora da área de passeio", () => {
  const geo = criarIlhas();
  const pos = geo.attributes.position.array;
  const indices = geo.index!.array;
  assert.ok(pos.every(Number.isFinite));
  assert.ok(indices.every(i => i < pos.length / 3));
  for (let i = 0; i < pos.length; i += 3) {
    if (pos[i + 1] > 0) assert.ok(!andavel(pos[i], pos[i + 2]), `${pos[i]},${pos[i + 2]}`);
  }
});

test("as ondas se repetem sem emenda e os pontos de partida são em terra", () => {
  const { data, width } = criarOndas().image;
  assert.ok(data);
  // Cada componente usa frequências inteiras: a primeira e a última coluna se continuam.
  const salto = (y: number) => Math.abs(data[(y * width) * 4] - data[(y * width + width - 1) * 4]);
  assert.ok(salto(17) < 40 && salto(140) < 40);
  for (const [x, z] of Object.values(INICIOS)) assert.ok(andavel(x, z), `${x},${z}`);
});

test("a ilha tem raio de 42 m e o moinho se apoia no alto da montanha", () => {
  assert.equal(RAIO, 42);
  assert.ok(piso(...INICIOS.praia) < AREIA);
  const { x, z, raio } = MOINHO;
  const cume = piso(x, z);
  assert.ok(Math.abs(cume - MOINHO.cota) < 0.01);
  assert.ok(cume > piso(...INICIOS.vale) + 3 && cume < piso(...INICIOS.vale) + 4);
  for (let i = 0; i < 16; i++) {
    const angulo = i * Math.PI / 8;
    assert.ok(Math.abs(piso(x + raio * Math.cos(angulo), z + raio * Math.sin(angulo)) - cume) < 0.04);
  }
});
