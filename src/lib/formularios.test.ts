import assert from "node:assert/strict";
import { test } from "node:test";
import { crc16, pixCopiaECola } from "./pix.ts";
import { eRobo, validarInteresse, validarVoluntario } from "./validacao.ts";

const form = (campos: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) for (const x of [v].flat()) f.append(k, x);
  return f;
};

test("crc16 bate com o valor de referência do CCITT-FALSE", () => {
  assert.equal(crc16("123456789"), "29B1");
});

test("pix copia e cola tem estrutura EMV e CRC no fim", () => {
  const p = pixCopiaECola({ chave: "ana@exemplo.com", nome: "Ana Lúcia", cidade: "São Paulo" });
  assert.ok(p.startsWith("000201"));
  assert.ok(p.includes("0014br.gov.bcb.pix0115ana@exemplo.com"));
  assert.ok(p.includes("5909ANA LUCIA") && p.includes("6009SAO PAULO"));
  assert.equal(p.slice(-4), crc16(p.slice(0, -4)));
});

const interesseOk = { nome: "Ana", cidade: "SP", bairro: "Centro", whatsapp: "(11) 91234-5678", aceite: "on" };

test("interesse válido normaliza WhatsApp e e-mail", () => {
  const r = validarInteresse(form({ ...interesseOk, email: " Ana@X.COM " }));
  assert.equal(r.dados?.whatsapp, "11912345678");
  assert.equal(r.dados?.email, "ana@x.com");
});

test("interesse sem aceite, sem WhatsApp ou com e-mail ruim é recusado", () => {
  assert.ok(validarInteresse(form({ ...interesseOk, aceite: "" })).erro);
  assert.ok(validarInteresse(form({ ...interesseOk, whatsapp: "123" })).erro);
  assert.ok(validarInteresse(form({ ...interesseOk, email: "nada" })).erro);
});

test("voluntário exige porte, espécie e tempo válidos", () => {
  const base = { ...interesseOk, aceita: "gato", tempo: "meses", portes: ["P", "X"] };
  assert.deepEqual(validarVoluntario(form(base)).dados?.portes, ["P"]);
  assert.ok(validarVoluntario(form({ ...base, portes: [] })).erro);
  assert.ok(validarVoluntario(form({ ...base, aceita: "coelho" })).erro);
});

test("honeypot preenchido é robô", () => {
  assert.equal(eRobo(form({ site: "http://spam" })), true);
  assert.equal(eRobo(form({})), false);
});
