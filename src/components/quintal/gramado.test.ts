import assert from "node:assert/strict";
import { test } from "node:test";
import { criarGrama, criarTerreno } from "./gramado.ts";
import { DIVISOES, INICIOS, LADO, MOINHO, piso, vagasDoCercado } from "./terreno.ts";

test("as raízes da grama e as patas seguem os mesmos triângulos do relevo", () => {
  const { geo, mapa } = criarTerreno();
  const { data, width, height } = mapa.image;
  assert.equal(width, DIVISOES + 1);
  assert.equal(height, DIVISOES + 1);
  assert.equal(data, geo.attributes.campo.array);
  const y = (i: number, j: number) => data[(j * width + i) * 4];

  for (const [x, z] of [...Object.values(INICIOS), ...vagasDoCercado(12), [MOINHO.x, MOINHO.z], [0.1, -1.3]]) {
    const u = (x / LADO + 0.5) * DIVISOES, v = (z / LADO + 0.5) * DIVISOES;
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const raiz = a + b <= 1
      ? (1 - a - b) * y(i, j) + a * y(i + 1, j) + b * y(i, j + 1)
      : (a + b - 1) * y(i + 1, j + 1) + (1 - a) * y(i, j + 1) + (1 - b) * y(i + 1, j);
    assert.ok(Math.abs(raiz - piso(x, z)) < 0.001, `x=${x} z=${z}`);
  }
});

test("a distribuição dos tufos permanece fixa ao remontar a cena", () => {
  const grama = criarGrama();
  assert.equal(grama.instanceCount, grama.attributes.tufo.count);
  assert.deepEqual(grama.attributes.tufo.array, criarGrama().attributes.tufo.array);
});
