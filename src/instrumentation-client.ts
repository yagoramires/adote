import { initBotId } from "botid/client/core";

// Server actions fazem POST na URL da página onde o formulário está
initBotId({
  protect: [
    { path: "/", method: "POST" },
    { path: "/animal/*", method: "POST" },
    { path: "/lar-temporario", method: "POST" },
  ],
});
