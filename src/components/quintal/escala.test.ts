import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { AnimationMixer, Box3, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { ARVORES, GRAMAS, LOTES } from "./distribuicao.ts";
import { ALTURA_OMBROS, medidasPet } from "./escala.ts";
import { vagasDoCercado, andavel, piso, pontoDeEncontro } from "./terreno.ts";

test("a escala progride por porte e respeita a altura de cada espécie", () => {
  for (const especie of ["cao", "gato"] as const) {
    const alturas = ALTURA_OMBROS[especie];
    assert.ok(alturas.P < alturas.M && alturas.M < alturas.G);
  }
  assert.ok(ALTURA_OMBROS.gato.G < ALTURA_OMBROS.cao.M);
});

test("mesmo com a cauda levantada, o gato G é menor que o cão M nos dois clipes", async () => {
  async function medir(especie: "cao" | "gato", porte: "G" | "M") {
    const nome = especie === "cao" ? "Dog" : "Cat";
    const dados = readFileSync(`public/modelos/animais/${nome}.glb`);
    const gltf = await new GLTFLoader().parseAsync(dados.buffer.slice(dados.byteOffset, dados.byteOffset + dados.byteLength), "");
    const modelo = gltf.scene;
    const { escala, y } = medidasPet(especie, porte);
    modelo.scale.setScalar(escala);
    modelo.position.y = y;
    const mixer = new AnimationMixer(modelo);
    const menor = new Vector3(Infinity, Infinity, Infinity);
    const maior = new Vector3();
    for (const nomeClipe of ["Idle", "Walking"]) {
      const clipe = gltf.animations.find(a => a.name === nomeClipe);
      assert.ok(clipe);
      mixer.stopAllAction();
      mixer.clipAction(clipe).play();
      for (let i = 0; i < 12; i++) {
        mixer.setTime((i / 12) * clipe.duration);
        modelo.updateMatrixWorld(true);
        const caixa = new Box3().setFromObject(modelo, true);
        const tamanho = caixa.getSize(new Vector3());
        menor.min(tamanho);
        maior.max(tamanho);
        if (nomeClipe === "Idle") assert.ok(Math.abs(caixa.min.y) < 0.01);
      }
    }
    return { menor, maior };
  }

  const gato = (await medir("gato", "G")).maior;
  const cao = (await medir("cao", "M")).menor;
  assert.ok(gato.x < cao.x && gato.y < cao.y && gato.z < cao.z);
  assert.ok(gato.y < 0.47 && cao.y > 0.6 && cao.y < 0.7);
});

test("a natureza usa só os 23 modelos escolhidos, com medidas em metros", () => {
  const arquivos = readdirSync("public/modelos/natureza").filter(f => f.endsWith(".gltf"));
  assert.equal(LOTES.size, 23);
  const escolhidos = arquivos.filter(f =>
    !f.startsWith("Mushroom_") && (!f.startsWith("Pebble_Square_") || f === "Pebble_Square_2.gltf") &&
    (!f.startsWith("RockPath_Square_") || f === "RockPath_Square_Small_1.gltf"));
  assert.deepEqual(escolhidos.sort(), [...LOTES.keys()].map(n => n + ".gltf").sort());
  for (const [nome, pontos] of LOTES) {
    assert.ok(pontos.length > 0);
    for (const { tamanho } of pontos) {
      assert.ok(tamanho > 0);
      if (ARVORES.includes(nome)) assert.ok(tamanho >= 6 && tamanho <= 11);
      if (GRAMAS.includes(nome)) assert.ok(tamanho <= 0.4);
      if (nome.startsWith("Pebble_")) assert.ok(tamanho <= 0.12);
      if (nome.startsWith("RockPath_")) assert.ok(tamanho <= 1.2);
    }
  }
});

test("as vagas ficam em terra e têm espaço para o avatar se aproximar", () => {
  for (const [x, z, giro] of vagasDoCercado(12)) {
    assert.ok(andavel(x, z));
    assert.ok(andavel(...pontoDeEncontro(x, z, giro)));
    assert.ok(Math.abs(piso(x, z - 0.5) - piso(x, z + 0.5)) < 0.4);
  }
});
