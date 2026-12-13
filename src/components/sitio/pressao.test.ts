import assert from "node:assert/strict";
import { test } from "node:test";
import { Object3D } from "three";
import { criarPressao } from "./pressao.ts";
import { piso } from "./terreno.ts";

function pata(x: number, z: number, altura = 0) {
  const osso = new Object3D();
  osso.position.set(x, piso(x, z) + altura, z);
  return osso;
}

test("uma pata no ar não amassa o capim e as pegadas cruzam a borda do mapa local", () => {
  const p = criarPressao([]);
  const { data, width } = p.uniformes.uMarcas.value.image;
  assert.ok(data);
  p.atualizar(0, [pata(0, 0, 0.1)], "cao");
  assert.ok(data.every(v => v === 0));
  p.atualizar(0, [pata(0, 0)], "cao");
  assert.equal(data[0], 255);
  assert.equal(data[width - 1], 255);
  assert.equal(data[data.length - 1], 255);
  assert.equal(data[width / 2], 0);
  p.liberar();
});

test("a grama volta no mesmo tempo a 30 e 144 fps e continua baixa sob os objetos", () => {
  for (const fps of [30, 144]) {
    const p = criarPressao([{ x: 0, z: 0, raio: 0.6 }]);
    const { data, width } = p.uniformes.uFixos.value.image;
    assert.ok(data);
    const centro = width / 2 * (width + 1);
    const marcas = p.uniformes.uMarcas.value.image.data;
    assert.ok(marcas);
    p.atualizar(0, [pata(0, 0)], "gato");
    for (let i = 0; i < fps / 2; i++) p.atualizar(1 / fps, [], "gato");
    assert.ok(Math.abs(marcas[0] - 161) <= 1);
    p.atualizar(1, [], "gato");
    assert.ok(marcas.every(v => v === 0));
    assert.equal(data[centro], 255);
    assert.equal(data[centro + 20], 0);
    p.liberar();
  }
});
