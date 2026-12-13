import { initBotId } from "botid/client/core";

// Server actions fazem POST na URL da página onde o formulário está
initBotId({
  protect: [
    { path: "/", method: "POST" },
    { path: "/animal/*", method: "POST" },
    { path: "/lar-temporario", method: "POST" },
    // O cartão do pet no quintal 3D também tem o formulário de interesse
    { path: "/quintal", method: "POST" },
    { path: "/quintal/*", method: "POST" },
  ],
});
