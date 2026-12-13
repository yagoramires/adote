import assert from "node:assert/strict";
import { test } from "node:test";
import { dimensoes, formatarWhatsapp, normalizarWhatsapp, recorteCapa, slugify } from "./medidas.ts";

test("dimensoes reduz o lado maior e nunca amplia", () => {
  assert.deepEqual(dimensoes(4000, 3000, 1600), { w: 1600, h: 1200 });
  assert.deepEqual(dimensoes(3000, 4000, 1600), { w: 1200, h: 1600 });
  assert.deepEqual(dimensoes(800, 600, 1600), { w: 800, h: 600 });
});

test("recorteCapa corta o excesso no centro", () => {
  // foto em pé 1000x2000 para 1200x630: usa a largura toda e corta em cima e embaixo
  const r = recorteCapa(1000, 2000, 1200, 630);
  assert.equal(r.sx, 0);
  assert.equal(r.sw, 1000);
  assert.ok(Math.abs(r.sh - 525) < 0.01);
  assert.ok(Math.abs(r.sy - (2000 - 525) / 2) < 0.01);
});

test("slugify remove acento, símbolo e espaço", () => {
  assert.equal(slugify("Bolinha de Neve!"), "bolinha-de-neve");
  assert.equal(slugify("  Ça Va  "), "ca-va");
  assert.equal(slugify("🐶"), "");
});

test("normalizarWhatsapp aceita formatos comuns e rejeita lixo", () => {
  assert.equal(normalizarWhatsapp("(11) 91234-5678"), "11912345678");
  assert.equal(normalizarWhatsapp("+55 11 91234-5678"), "11912345678");
  assert.equal(normalizarWhatsapp("1234"), "");
});

test("formatarWhatsapp formata celular e fixo", () => {
  assert.equal(formatarWhatsapp("11912345678"), "(11) 91234-5678");
  assert.equal(formatarWhatsapp("1132345678"), "(11) 3234-5678");
});

test("resumo concorda em gênero", async () => {
  const { resumo } = await import("./textos.ts");
  assert.equal(resumo({ especie: "gato", sexo: "femea", idade: "adulto", porte: "M" }), "Gata adulta, porte médio");
  assert.equal(resumo({ especie: "cao", sexo: "macho", idade: "idoso", porte: "G" }), "Cachorro idoso, porte grande");
});
