import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Box3, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { pelagemDe, prepararPelo } from "./pelagem.ts";

test("o cadastro escolhe a pelagem dos pets na clareira", () => {
  assert.equal(pelagemDe("cao", "thor", "Caramelo").nome, "caramelo");
  assert.equal(pelagemDe("cao", "amora", "Tigrado").nome, "rajado");
  assert.equal(pelagemDe("gato", "frajola", "Frajola").nome, "frajola");
  assert.equal(pelagemDe("gato", "pipoca", "Tricolor").nome, "tricolor");
  assert.equal(pelagemDe("gato", "luna", "Branco").nome, "branco");
  assert.equal(pelagemDe("gato", "mingau", " branco ").nome, "branco");
});

test("pets sem pelagem reconhecida mantêm o visual estável por slug", () => {
  assert.equal(pelagemDe("gato", "lili", "Outra"), pelagemDe("gato", "lili"));
  assert.equal(pelagemDe("cao", "luke", ""), pelagemDe("cao", "luke"));
});

test("os olhos ficam alinhados e as costuras entre materiais de pelo são contínuas", async () => {
  for (const nome of ["Dog", "Cat"]) {
    const dados = readFileSync(`public/modelos/animais/${nome}.glb`);
    const { scene } = await new GLTFLoader().parseAsync(dados.buffer.slice(dados.byteOffset, dados.byteOffset + dados.byteLength), "");
    prepararPelo(scene);
    const olhos = new Box3();
    const materiais = new Set<string>();
    let costuras = 0;
    const vertices = new Map<string, { material: string; normal: Vector3; pelo: Vector3 }>();
    scene.traverse(m => {
      if (!(m instanceof SkinnedMesh) || Array.isArray(m.material)) return;
      const material = m.material.name;
      materiais.add(material);
      if (!["Dog", "Grey", "White"].includes(material)) return;
      const { position, normal, aPelo, _olho, _apoio, color } = m.geometry.attributes;
      assert.equal(aPelo.count, position.count);
      assert.equal(_olho.count, position.count);
      assert.equal(_apoio.count, position.count);
      assert.equal(color.count, position.count);
      for (let i = 0; i < position.count; i++) {
        const pelo = new Vector3().fromBufferAttribute(aPelo, i);
        if (_olho.getZ(i) && Math.hypot(_olho.getX(i), _olho.getY(i)) < 0.65) olhos.expandByPoint(pelo);
        const chave = new Vector3().fromBufferAttribute(position, i).toArray().join();
        const n = new Vector3().fromBufferAttribute(normal, i);
        const outro = vertices.get(chave);
        if (outro && outro.material !== material) {
          costuras++;
          assert.ok(outro.normal.distanceTo(n) < 1e-5);
          assert.ok(outro.pelo.equals(pelo));
        }
        vertices.set(chave, { material, normal: n, pelo });
      }
    });
    if (materiais.has("Grey") && materiais.has("White")) assert.ok(costuras > 0);
    if (nome === "Cat") assert.ok(materiais.has("Pink"));
    const centro = olhos.getCenter(new Vector3());
    // Altura do olho em OLHO_IA (scripts/pets.py).
    assert.ok(Math.abs(centro.y - (nome === "Dog" ? 3.15 : 2.78)) < 0.03, `${nome} olho em ${centro.y}`);
    // A malha gerada por IA não é simétrica ao milímetro: tolera ~4% do vão entre os olhos.
    assert.ok(Math.abs(centro.z) < 0.02, `${nome} olhos fora do centro: ${centro.z}`);
  }
});

test("toda pelagem tem miniatura para o seletor do cadastro", async () => {
  const { existsSync } = await import("node:fs");
  const { PELAGENS } = await import("./pelagem.ts");
  const { slugify } = await import("../../lib/medidas.ts");
  for (const especie of ["cao", "gato"] as const) {
    for (const p of PELAGENS[especie]) assert.ok(existsSync(`public/pelagens/${especie}-${slugify(p.nome)}.webp`), `${especie} ${p.nome}`);
  }
});
