import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { AnimationMixer, Box3, Group, LoopOnce, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { criarApoio } from "./apoio.ts";
import { medidasPet } from "./escala.ts";
import { fecharOlhos } from "./olhos.ts";
import { vagasDoCercado, orientarNoPiso, piso } from "./terreno.ts";

async function carregar(especie: "cao" | "gato") {
  const arquivo = especie === "cao" ? "Dog" : "Cat";
  const dados = readFileSync(`public/modelos/animais/${arquivo}.glb`);
  const { scene, animations } = await new GLTFLoader().parseAsync(
    dados.buffer.slice(dados.byteOffset, dados.byteOffset + dados.byteLength), "",
  );
  const { escala, x, y } = medidasPet(especie, "G");
  scene.scale.setScalar(escala);
  scene.rotation.y = -Math.PI / 2;
  scene.position.set(x, y, 0);
  return { scene, animations, mixer: new AnimationMixer(scene) };
}

for (const especie of ["cao", "gato"] as const) {
  test(`${especie} tem um olho de cada lado do rosto e ambos acompanham a cabeça`, async () => {
    const { scene, animations, mixer } = await carregar(especie);
    const cabeca = scene.getObjectByName("Bone003")!;
    const pele = scene.getObjectsByProperty("isSkinnedMesh", true).find(
      m => m instanceof SkinnedMesh && m.material.name === (especie === "cao" ? "Dog" : "Grey"),
    );
    assert.ok(pele instanceof SkinnedMesh);
    const uv = pele.geometry.getAttribute("_olho");
    const olhos = [new Box3(), new Box3()];
    const vertices: number[] = [];
    const p = new Vector3();
    for (let i = 0; i < uv.count; i++) {
      if (!uv.getZ(i) || Math.hypot(uv.getX(i), uv.getY(i)) > 1) continue;
      vertices.push(i);
      olhos[uv.getZ(i) > 0 ? 1 : 0].expandByPoint(p.fromBufferAttribute(pele.geometry.attributes.position, i));
    }
    assert.ok(olhos.every(o => !o.isEmpty()));
    assert.ok(!olhos[0].intersectsBox(olhos[1]));

    // Para cada ponto da íris, a posição relativa ao crânio deve permanecer constante.
    const repouso = new Map<number, Vector3>();
    for (const clipe of animations) {
      mixer.stopAllAction();
      mixer.clipAction(clipe).play();
      mixer.setTime(clipe.duration * 0.45);
      scene.updateMatrixWorld(true);
      for (const i of vertices) {
        cabeca.worldToLocal(pele.getVertexPosition(i, p).applyMatrix4(pele.matrixWorld));
        if (!repouso.has(i)) repouso.set(i, p.clone());
        assert.ok(p.distanceTo(repouso.get(i)!) < 0.001, clipe.name);
      }
    }
  });

  test(`${especie} mantém contato com o chão entre os quadros e só perde o apoio nos saltos`, async () => {
    const { scene, animations, mixer } = await carregar(especie);
    assert.equal(animations.length, 15);
    const caixa = new Box3();
    const falhas: string[] = [];
    for (const clipe of animations) {
      mixer.stopAllAction();
      const acao = mixer.clipAction(clipe).setLoop(LoopOnce, 1).play();
      acao.clampWhenFinished = true;
      let fundo = Infinity, topo = -Infinity;
      // Inclui o meio de cada intervalo de 1/60 s. A caixa precisa considerar a pele deformada.
      const passos = Math.round(clipe.duration * 120);
      for (let i = 0; i <= passos; i++) {
        mixer.setTime(i * clipe.duration / passos);
        scene.updateMatrixWorld(true);
        const altura = caixa.setFromObject(scene, true).min.y;
        fundo = Math.min(fundo, altura);
        topo = Math.max(topo, altura);
      }
      const salta = clipe.name === "Brincar" || clipe.name === "Pular";
      if (fundo < -0.001 || (salta ? topo < 0.04 : topo > 0.004)) {
        falhas.push(`${clipe.name} de ${(fundo * 1000).toFixed(1)} a ${(topo * 1000).toFixed(1)} mm`);
      }
    }
    assert.deepEqual(falhas, []);
  });
}

test("interromper uma pose baixa no meio do movimento não enterra o pet", async () => {
  const { scene, animations, mixer } = await carregar("cao");
  const caixa = new Box3();
  const apoiar = criarApoio(scene);
  const andar = mixer.clipAction(animations.find(c => c.name === "Walking")!);
  for (const nome of ["Rolar", "Sentar", "Deitar", "Patinha"]) {
    mixer.stopAllAction();
    const anterior = mixer.clipAction(animations.find(c => c.name === nome)!).play();
    anterior.time = 2;
    anterior.fadeOut(0.35);
    andar.reset().fadeIn(0.35).play();
    for (let i = 0; i < 21; i++) {
      mixer.update(1 / 60);
      apoiar(true, false);
      scene.updateMatrixWorld(true);
      const y = caixa.setFromObject(scene, true).min.y;
      assert.ok(y >= -0.001 && y <= 0.004, `${nome} → andar, quadro ${i}, apoio em ${y} m`);
    }
  }
});

test("ao rolar na clareira, o dorso se apoia no relevo mesmo longe do centro do pet", async () => {
  const { scene, animations, mixer } = await carregar("cao");
  const pai = new Group();
  pai.add(scene);
  const { altura } = medidasPet("cao", "G");
  const apoiar = criarApoio(scene, piso);
  mixer.clipAction(animations.find(c => c.name === "Rolar")!).play();
  const p = new Vector3();
  for (const [x, z, giro] of vagasDoCercado(12)) {
    pai.position.set(x, piso(x, z), z);
    pai.quaternion.copy(orientarNoPiso(x, z, altura * 0.4, giro));
    for (const t of [1.12, 1.7, 2.65, 4.2]) {
      mixer.setTime(t);
      apoiar(false, false);
      pai.updateMatrixWorld(true);
      let folga = Infinity;
      scene.traverse(m => {
        if (!(m instanceof SkinnedMesh)) return;
        for (let i = 0; i < m.geometry.attributes.position.count; i++) {
          m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld);
          folga = Math.min(folga, p.y - piso(p.x, p.z));
        }
      });
      assert.ok(folga >= 0 && folga <= 0.003, `Em (${x}, ${z}) aos ${t}s, folga de ${folga} m`);
    }
  }
});

test("o pet fecha os olhos para dormir e abre ao levantar", () => {
  assert.equal(fecharOlhos(1, 0, 1), 0);
  assert.equal(fecharOlhos(4, 0, 4), 1);
  assert.equal(fecharOlhos(9, 0, 9), 0);
});
