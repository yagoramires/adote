import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { Box3, Color, DoubleSide, Mesh, Texture, Vector3 } from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { corpoPet, mover, obstaculosFixos, RAIO_AVATAR, rota, type Posicao } from "./colisao.ts";
import { pontoNaClareira, sementeira } from "./comportamento.ts";
import { LOTES } from "./distribuicao.ts";
import { CASAS, CELEIRO, CERCADO, GALINHEIROS, INICIOS, PORTAS, MOINHO, TRILHAS, distanciaTrilha, piso, vagasDoCercado } from "./terreno.ts";
import { geometriaFazenda, materialFazenda } from "./textura.ts";
import { FAZENDA, PECAS } from "./vila.ts";

test("as três casas e os acessórios usam os modelos instalados, sem pisos modulares", () => {
  assert.equal(Object.keys(CASAS).length, 3);
  assert.deepEqual(FAZENDA.map(c => c.nome).sort(), ["ChickenCoop", "ChickenCoop", "OpenBarn", "TowerWindmill", "WaterTower", "Well"]);
  for (const c of FAZENDA) assert.ok(existsSync(`public/modelos/fazenda/${c.nome}.fbx`));
  for (const nome of PECAS.keys()) assert.ok(existsSync(`public/modelos/vila/${nome}.gltf`), nome);
  for (const nome of ["Prop_Wagon", "Prop_Crate", "Prop_WoodenFence_Single", "Prop_WoodenFence_Extension1",
    "Prop_WoodenFence_Extension2", "Roof_RoundTiles_4x4", "Roof_RoundTiles_4x6", "Roof_RoundTiles_6x6"]) {
    assert.ok(PECAS.has(nome), nome);
  }
  assert.deepEqual([...PECAS.keys()].filter(nome => nome.startsWith("Floor_")), []);
});

test("as pedrinhas ligam o portão às três fachadas e ao moinho sem entrar no celeiro", () => {
  const pedras = [...LOTES].filter(([nome]) => nome.startsWith("RockPath_")).flatMap(([, pontos]) => pontos);
  assert.ok(pedras.every(p => Math.abs(p.x - CELEIRO.x) > 5 || p.z > CERCADO.fundo + 1));
  assert.ok(distanciaTrilha(CELEIRO.x, CERCADO.fundo) > 2);
  // Siga as pedras a partir da entrada. Um trecho de terra sem pedras não fecha a ligação.
  const inicio = pedras.find(p => Math.hypot(p.x, p.z - CERCADO.frente) < 0.7);
  assert.ok(inicio);
  const ligadas = new Set([inicio]);
  for (const p of ligadas) {
    for (const q of pedras) {
      if (Math.hypot(p.x - q.x, p.z - q.z) < 1.2) ligadas.add(q);
    }
  }
  for (const lado of [-1, 1]) {
    assert.equal(distanciaTrilha(lado * CERCADO.lado, -1), 0);
    assert.ok([...ligadas].some(p => lado * p.x > CERCADO.lado + 1));
  }
  assert.equal(ligadas.size, pedras.length, "há pedras isoladas da trilha principal");
  // Confira os batentes montados na cena, sem repetir as coordenadas das trilhas.
  const portas = [...PECAS].filter(([n]) => n.startsWith("Wall_") && n.includes("_Door_")).flatMap(([, lista]) => lista);
  for (const casa of Object.values(CASAS)) {
    const porta = portas.find(({ elements: m }) => Math.abs(Math.atan2(m[8], m[10]) - casa.giro) < 0.001);
    assert.ok(porta);
    const alvo = new Vector3(0, 0, 0.65).applyMatrix4(porta);
    assert.ok(pedras.some(p => Math.hypot(p.x - alvo.x, p.z - alvo.z) < 0.1));
  }
  const x = MOINHO.x + Math.sin(MOINHO.giro) * (MOINHO.raio + 0.65);
  const z = MOINHO.z + Math.cos(MOINHO.giro) * (MOINHO.raio + 0.65);
  assert.ok(pedras.some(p => Math.hypot(p.x - x, p.z - z) < 0.1));
});

test("os dois avatares seguem dos portões laterais às entradas sem degraus nem obstáculos", () => {
  const fixos = obstaculosFixos();
  for (const { pontos, entrada } of TRILHAS) {
    const inicio = entrada ? 0 : pontos.findIndex(([x]) => Math.abs(x) === CERCADO.lado);
    if (inicio < 0) continue;
    for (let i = inicio + 1; i < pontos.length; i++) {
      const [x, z] = pontos[i - 1], dx = pontos[i][0] - x, dz = pontos[i][1] - z;
      const comprimento = Math.hypot(dx, dz);
      const fim = entrada && i === pontos.length - 1 ? comprimento - 1 : comprimento;
      const destino = { x: x + dx * fim / comprimento, z: z + dz * fim / comprimento };
      for (const raio of Object.values(RAIO_AVATAR)) {
        const p = mover({ x, z }, destino.x - x, destino.z - z, raio, fixos);
        assert.ok(Math.hypot(p.x - destino.x, p.z - destino.z) < 0.001);
      }
      for (let d = 0; d < comprimento; d += 0.25) {
        const a = x + dx * d / comprimento, b = z + dz * d / comprimento;
        const gradiente = Math.hypot(piso(a + 0.5, b) - piso(a - 0.5, b), piso(a, b + 0.5) - piso(a, b - 0.5));
        assert.ok(gradiente < 0.5, `inclinação de ${gradiente} em ${a}, ${b}`);
      }
    }
  }
});

test("celeiro e galinheiro preservam a paleta e o acabamento do catálogo", () => {
  const material = materialFazenda(new Texture());
  assert.ok(material.vertexColors && material.flatShading);
  assert.equal(material.side, DoubleSide);
  assert.equal(material.roughness, 0.9);
  assert.equal(material.toneMapped, false);
  assert.equal(material.map, null);
  for (const nome of ["OpenBarn", "ChickenCoop"]) {
    const dados = readFileSync(`public/modelos/fazenda/${nome}.fbx`);
    const modelo = new FBXLoader().parse(dados.buffer.slice(dados.byteOffset, dados.byteOffset + dados.byteLength), "");
    const cores = new Set<string>();
    modelo.traverse(o => {
      if (!(o instanceof Mesh)) return;
      const geometria = geometriaFazenda(o);
      const atributo = geometria.attributes.color;
      const cor = new Color();
      for (let i = 0; i < atributo.count; i++) cores.add(cor.fromBufferAttribute(atributo, i).getHexString());
    });
    assert.deepEqual([...cores].sort(), ["410e0a", "48180c", "57120d", "73645e", "cccccc"], nome);
  }
});

test("o celeiro em escala real tem dois vãos livres, pilar central e fundo fechado", () => {
  const dados = readFileSync("public/modelos/fazenda/OpenBarn.fbx");
  const modelo = new FBXLoader().parse(dados.buffer.slice(dados.byteOffset, dados.byteOffset + dados.byteLength), "");
  const c = FAZENDA.find(c => c.nome === "OpenBarn")!;
  modelo.scale.multiplyScalar(c.escala);
  const tamanho = new Box3().setFromObject(modelo, true).getSize(new Vector3());
  assert.ok(tamanho.x > 10 && tamanho.x < 11);
  assert.ok(tamanho.y > 8 && tamanho.y < 9);
  assert.ok(tamanho.z > 11 && tamanho.z < 12);
  const fixos = obstaculosFixos();
  for (const raio of Object.values(RAIO_AVATAR)) {
    for (const x of [-2, 2]) {
      const dentro = mover({ x, z: 0 }, 0, CELEIRO.z, raio, fixos);
      assert.deepEqual(dentro, { x, z: CELEIRO.z });
      assert.ok(mover(dentro, 0, -10, raio, fixos).z >= CELEIRO.z - 5);
    }
    assert.ok(mover({ x: 0, z: 0 }, 0, -8, raio, fixos).z > CERCADO.fundo);
  }
});

test("os pets compartilham o cercado e não alcançam as cercas ao passear", () => {
  const sorte = sementeira(12);
  for (const total of [0, 1, 7, 10, 12, 24, 25, 32]) {
    const vagas = vagasDoCercado(total);
    assert.equal(vagas.length, total);
    assert.equal(new Set(vagas.map(([x, z]) => [x, z].join())).size, total);
    for (const [x, z] of vagas) {
      const passeio = pontoNaClareira(sorte, { x, z }, []) ?? { x, z };
      for (const p of [{ x, z }, passeio]) {
        assert.ok(Math.abs(p.x) <= CERCADO.lado - 1);
        assert.ok(p.z >= CERCADO.fundo + 1 && p.z <= CERCADO.frente - 1);
        // Galinheiro de 2,4 × 2,15 m: o centro do pet fica a mais de 2 m.
        for (const { x: gx, z: gz } of GALINHEIROS) assert.ok(Math.hypot(p.x - gx, p.z - gz) > 2, `${total}: ${p.x},${p.z}`);
      }
    }
  }
});

test("com o cercado ocupado, os dois avatares atravessam os portões e chegam às baias", () => {
  const pets = vagasDoCercado(24).flatMap(([x, z, giro]) => corpoPet({ x, z, giro, especie: "cao", porte: "G" }).discos);
  const objetos = [...obstaculosFixos(), ...pets];
  const [x, z] = INICIOS.vale;
  for (const raio of Object.values(RAIO_AVATAR)) {
    for (const [dx, dz] of [[-13, -1], [13, -1], [0, 13], [-2, -9], [2, -9]]) {
      let atual: Posicao = { x, z };
      for (const q of rota(atual, { x: dx, z: dz }, raio, objetos)) {
        atual = mover(atual, q.x - atual.x, q.z - atual.z, raio, objetos);
      }
      assert.ok(Math.hypot(atual.x - dx, atual.z - dz) < 0.001);
    }
  }
});

test("os dois avatares chegam à porta das três casas e abrem o card do link", () => {
  const pets = vagasDoCercado(24).flatMap(([x, z, giro]) => corpoPet({ x, z, giro, especie: "cao", porte: "G" }).discos);
  const objetos = [...obstaculosFixos(), ...pets];
  assert.deepEqual(PORTAS.map(p => p.href), ["/doar", "/lar-temporario", "/", "/finais-felizes", "/?especie=gato#pets", "/?especie=cao#pets"]);
  for (const raio of Object.values(RAIO_AVATAR)) {
    for (const porta of PORTAS) {
      let atual: Posicao = { x: INICIOS.vale[0], z: INICIOS.vale[1] };
      for (const q of rota(atual, porta, raio, objetos)) atual = mover(atual, q.x - atual.x, q.z - atual.z, raio, objetos);
      assert.ok(Math.hypot(atual.x - porta.x, atual.z - porta.z) < 2.2, porta.titulo);
    }
  }
});
