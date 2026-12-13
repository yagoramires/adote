import assert from "node:assert/strict";
import { test } from "node:test";
import { aproximar, girar, ZOOM } from "./orbita.ts";

const perto = (a: readonly number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);

test("W anda para a frente da câmera em qualquer ângulo", () => {
  // Sem giro, a câmera fica ao sul do pet e W leva para o norte (-z).
  assert.ok(perto(girar(0, -1, 0), [0, -1]));
  // Com a câmera do outro lado, W leva para o sul.
  assert.ok(perto(girar(0, -1, Math.PI), [0, 1]));
  // A câmera e a frente continuam opostas depois de um quarto de volta.
  const [cx, cz] = girar(0, 4.6, Math.PI / 2), [fx, fz] = girar(0, -1, Math.PI / 2);
  assert.ok(perto([cx / 4.6, cz / 4.6], [-fx, -fz]));
});

test("o zoom multiplica a distância e para nos limites", () => {
  assert.equal(aproximar(1, 0.5), 0.5);
  assert.equal(aproximar(0.5, 0.1), ZOOM.min);
  assert.equal(aproximar(2, 3), ZOOM.max);
});
