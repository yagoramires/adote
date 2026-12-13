import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Box3, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { pelagemDe, prepararPelo } from "./pelagem.ts";

test("o cadastro escolhe a pelagem dos pets nos cercados", () => {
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

test("as marcas ficam centradas entre os olhos e a barriga do gato não tem emenda", async () => {
  for (const nome of ["Dog", "Cat"]) {
    const dados = readFileSync(`public/modelos/animais/${nome}.glb`);
    const { scene } = await new GLTFLoader().parseAsync(dados.buffer.slice(dados.byteOffset, dados.byteOffset + dados.byteLength), "");
    prepararPelo(scene);
    const olhos = new Box3();
    const vertices = new Map<string, { material: string; normal: Vector3; pelo: Vector3 }>();
    let costuras = 0;
    scene.traverse(m => {
      if (!(m instanceof SkinnedMesh) || Array.isArray(m.material)) return;
      const material = m.material.name;
      if (!["Dog", "Grey", "White"].includes(material)) return;
      const { position, normal, aPelo, _olho } = m.geometry.attributes;
      assert.equal(aPelo.count, position.count);
      for (let i = 0; i < position.count; i++) {
        const pelo = new Vector3().fromBufferAttribute(aPelo, i);
        if (_olho.getZ(i) && Math.hypot(_olho.getX(i), _olho.getY(i)) < 0.65) olhos.expandByPoint(pelo);
        const chave = new Vector3().fromBufferAttribute(position, i).toArray().join();
        const n = new Vector3().fromBufferAttribute(normal, i);
        const outro = vertices.get(chave);
        if (outro && outro.material !== material) {
          assert.ok(outro.normal.distanceTo(n) < 1e-5);
          assert.ok(outro.pelo.equals(pelo));
          costuras++;
        }
        vertices.set(chave, { material, normal: n, pelo });
      }
    });
    const centro = olhos.getCenter(new Vector3());
    assert.ok(Math.abs(centro.y - (nome === "Dog" ? 3.265 : 2.875)) < 0.01);
    assert.ok(Math.abs(centro.z) < 0.001);
    if (nome === "Cat") assert.ok(costuras > 0);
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
