"use client";

import type { User } from "firebase/auth";
import { collection, onSnapshot } from "firebase/firestore";
import { createContext, useContext, useEffect, useState } from "react";
import { auth, db } from "@/lib/firebase/client";
import { atualizarSite } from "./actions";

export type Perfil = { nome: string; whatsapp: string };

export const AdminContexto = createContext<{ user: User; perfil: Perfil } | null>(null);

export function useAdmin() {
  const v = useContext(AdminContexto);
  if (!v) throw new Error("useAdmin fora do painel");
  return v;
}

/** Coleção inteira em tempo real. `null` enquanto carrega. */
export function useColecao<T>(nome: string) {
  const [itens, setItens] = useState<(T & { id: string })[] | null>(null);
  useEffect(
    () => onSnapshot(collection(db, nome), (s) => setItens(s.docs.map((d) => ({ ...(d.data() as T), id: d.id })))),
    [nome],
  );
  return itens;
}

/** Atualiza o site público após uma edição. Não bloqueia o painel se falhar (ex.: chave de serviço ausente). */
export function avisarSite() {
  auth.currentUser
    ?.getIdToken()
    .then(atualizarSite)
    .catch((e) => console.warn("Não deu para atualizar o site público agora:", e));
}
