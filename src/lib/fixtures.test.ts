import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { bancoDeExemplo } from "./fixtures.ts";

test("cada pet de exemplo tem a foto local com a pelagem dele", () => {
  for (const a of bancoDeExemplo().animais) {
    for (const url of [...a.fotos.map((f) => f.url), a.fotoFinalFeliz].filter((u) => u !== null)) {
      assert.ok(existsSync(`public${url}`), `${a.nome}: ${url}`);
    }
  }
});
