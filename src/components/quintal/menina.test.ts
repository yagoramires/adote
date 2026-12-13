import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { AnimationMixer, Box3, Mesh, MeshStandardMaterial, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

// Gerado por scripts/menina.py.
const dados = readFileSync("public/modelos/pessoas/Menina.glb");
const json = JSON.parse(dados.subarray(20, 20 + dados.readUInt32LE(12)).toString());

async function carregar() {
  // No Node não há decodificador de imagem: a malha e o esqueleto carregam sem as texturas.
  const sem = structuredClone(json);
  delete sem.images;
  delete sem.textures;
  delete sem.samplers;
  for (const material of sem.materials) {
    delete material.pbrMetallicRoughness.baseColorTexture;
  }
  const conteudo = JSON.stringify(sem);
  const texto = Buffer.from(conteudo.padEnd(Math.ceil(conteudo.length / 4) * 4, " "));
  const bin = dados.subarray(20 + dados.readUInt32LE(12));
  const cab = Buffer.alloc(20);
  cab.write("glTF", 0); cab.writeUInt32LE(2, 4); cab.writeUInt32LE(20 + texto.length + bin.length, 8);
  cab.writeUInt32LE(texto.length, 12); cab.write("JSON", 16);
  const glb = Buffer.concat([cab, texto, bin]);
  return new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), "");
}

test("menina traz as duas roupas, a flor e os clipes de NPC", async () => {
  const { scene, animations } = await carregar();
  for (const nome of ["Cabeca", "Corpo", "Pernas", "Saia", "Short", "Pes", "Flor"]) {
    assert.ok(scene.getObjectByName(nome), `falta ${nome}`);
  }
  assert.deepEqual(animations.map(a => a.name).sort(), ["Idle", "Idle_Neutral", "Interact", "Run", "Walk", "Wave"]);
  const altura = new Box3().setFromObject(scene).getSize(new Vector3()).y;
  assert.ok(altura > 1.6 && altura < 1.95, `altura ${altura}`);
  scene.traverse(o => {
    if (!(o instanceof Mesh)) return;
    const m = o.material as MeshStandardMaterial;
    assert.equal(m.metalness, 0, `${m.name} metálico`);
  });
  for (const nome of ["Rosto", "Cabelo", "Roupa", "SaiaFloral", "Short"]) {
    const m = json.materials.find((x: { name: string }) => x.name === nome);
    assert.ok(m?.pbrMetallicRoughness.baseColorTexture, `${nome} sem textura`);
  }
});

test("o cós acompanha o tronco e a barra da saia acompanha as duas pernas", async () => {
  const { scene } = await carregar();
  const saia = scene.getObjectByName("Saia")!;
  const malha = saia instanceof SkinnedMesh ? saia : saia.children.find(o => o instanceof SkinnedMesh);
  assert.ok(malha instanceof SkinnedMesh);
  assert.equal(malha.material.name, "SaiaFloral");

  const { uv, skinIndex, skinWeight } = malha.geometry.attributes;
  const cos = new Set<string>();
  const barra = new Set<string>();
  for (let i = 0; i < uv.count; i++) {
    // A textura é aplicada de cima para baixo no GLB.
    const v = uv.getY(i);
    if (v > 0.1 && v < 0.9) continue;
    for (let j = 0; j < 4; j++) {
      if (skinWeight.getComponent(i, j) < 0.05) continue;
      const osso = malha.skeleton.bones[skinIndex.getComponent(i, j)];
      (v < 0.5 ? cos : barra).add(osso.name);
    }
  }
  assert.ok(cos.has("Body") && cos.has("Abdomen"));
  assert.ok(barra.has("UpperLegL") && barra.has("UpperLegR"));
});

test("as sandálias mantêm contato com o chão na caminhada e têm fase aérea na corrida", async () => {
  const { scene, animations } = await carregar();
  const sola = scene.getObjectByName("Pes")!.children.find(
    o => o instanceof SkinnedMesh && o.material.name === "Sandalia",
  );
  assert.ok(sola instanceof SkinnedMesh);
  const mixer = new AnimationMixer(scene);
  const p = new Vector3();
  for (const nome of ["Walk", "Run"]) {
    const clipe = animations.find(a => a.name === nome)!;
    mixer.stopAllAction();
    mixer.clipAction(clipe).play();
    const alturas: number[] = [];
    for (let t = 0; t < clipe.duration; t += 1 / 48) {
      mixer.setTime(t);
      scene.updateMatrixWorld(true);
      let apoio = Infinity;
      for (let i = 0; i < sola.geometry.attributes.position.count; i++) {
        sola.getVertexPosition(i, p).applyMatrix4(sola.matrixWorld);
        apoio = Math.min(apoio, p.y);
      }
      alturas.push(apoio);
    }
    assert.ok(Math.min(...alturas) >= -0.005, `pé atravessou o chão em ${nome}`);
    assert.ok(Math.min(...alturas) < 0.005, `faltou apoio em ${nome}`);
    if (nome === "Walk") assert.ok(Math.max(...alturas) < 0.005, "flutuou ao andar");
    if (nome === "Run") assert.ok(Math.max(...alturas) > 0.02, "faltou impulso ao correr");
  }
});

test("o rosto usa a área da textura e se move inteiro com a cabeça", async () => {
  const { scene } = await carregar();
  const rosto = scene.getObjectByName("Cabeca")!.children.find(
    o => o instanceof SkinnedMesh && o.material.name === "Rosto",
  ) as SkinnedMesh | undefined;
  assert.ok(rosto, "malha do rosto ausente");
  const { uv, skinIndex, skinWeight } = rosto.geometry.attributes;
  const head = rosto.skeleton.bones.findIndex(b => b.name === "Head");
  assert.ok(head >= 0);
  const lados = new Set<number>();
  for (let i = 0; i < uv.count; i++) {
    assert.equal(skinIndex.getX(i), head);
    assert.equal(skinWeight.getX(i), 1);
    // Um UV vazio ou constante deixaria a pele sem os olhos pintados.
    if (Math.abs(uv.getY(i) - 0.43) < 0.06 && Math.abs(Math.abs(uv.getX(i) - 0.5) - 0.18) < 0.06) {
      lados.add(Math.sign(uv.getX(i) - 0.5));
    }
  }
  assert.equal(lados.size, 2, "o UV deve cobrir os dois olhos");
});

test("a flor acompanha a cabeça durante o aceno", async () => {
  const { scene, animations } = await carregar();
  const mixer = new AnimationMixer(scene);
  mixer.clipAction(animations.find(a => a.name === "Wave")!).play();
  const flor = scene.getObjectByName("Flor")!.children[0] as SkinnedMesh;
  const cabeca = scene.getObjectByName("Head")!;
  const distancias: number[] = [];
  for (let t = 0; t < 2; t += 0.25) {
    mixer.setTime(t);
    scene.updateMatrixWorld(true);
    const p = new Vector3();
    flor.applyBoneTransform(0, p.fromBufferAttribute(flor.geometry.attributes.position, 0)).applyMatrix4(flor.matrixWorld);
    distancias.push(p.distanceTo(cabeca.getWorldPosition(new Vector3())));
  }
  assert.ok(Math.max(...distancias) - Math.min(...distancias) < 0.002, `flor descola: ${distancias}`);
});
