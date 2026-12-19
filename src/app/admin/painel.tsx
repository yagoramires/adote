"use client";

import { GoogleLogo, SignOut } from "@phosphor-icons/react";
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { doc, onSnapshot, updateDoc } from "firebase/firestore";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { Marca } from "@/components/marca";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { auth, db } from "@/lib/firebase/client";
import { normalizarWhatsapp } from "@/lib/medidas";
import { cn } from "@/lib/utils";
import { AdminContexto, avisarSite, useColecao, type Perfil } from "./contexto";

type Estado =
  | { fase: "carregando" }
  | { fase: "deslogado" }
  | { fase: "sem-acesso"; user: User }
  | { fase: "admin"; user: User; perfil: Partial<Perfil> };

const ABAS = [
  { href: "/admin", rotulo: "Animais" },
  { href: "/admin/interessados", rotulo: "Interessados" },
  { href: "/admin/lares", rotulo: "Lares" },
  { href: "/admin/voluntarios", rotulo: "Voluntários" },
  { href: "/admin/admins", rotulo: "Admins" },
  { href: "/admin/config", rotulo: "Configurações" },
];

export function Painel({ children }: { children: React.ReactNode }) {
  const [estado, setEstado] = useState<Estado>({ fase: "carregando" });

  useEffect(() => {
    let pararPerfil = () => {};
    const pararAuth = onAuthStateChanged(auth, (user) => {
      pararPerfil();
      if (!user?.email) return setEstado({ fase: "deslogado" });
      // Sem permissão de leitura = não está na whitelist
      pararPerfil = onSnapshot(
        doc(db, "admins", user.email.toLowerCase()),
        (snap) =>
          setEstado(snap.exists() ? { fase: "admin", user, perfil: snap.data() } : { fase: "sem-acesso", user }),
        () => setEstado({ fase: "sem-acesso", user }),
      );
    });
    return () => {
      pararAuth();
      pararPerfil();
    };
  }, []);

  const pronto = estado.fase === "admin" && estado.perfil.nome && estado.perfil.whatsapp;

  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-8 gap-y-3 border-b-[1.5px] border-foreground px-6 pt-8 pb-4">
        <Link href="/" aria-label="Adote, página inicial" className="rounded-lg focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
          <Marca />
        </Link>
        {pronto && (
          <Suspense>
            <Abas />
          </Suspense>
        )}
        {(estado.fase === "admin" || estado.fase === "sem-acesso") && (
          <Button variant="ghost" className="ml-auto" onClick={() => signOut(auth)}>
            <SignOut data-icon="inline-start" />
            Sair
          </Button>
        )}
      </header>

      <div className="mx-auto w-full max-w-5xl px-6 pt-12 pb-10 sm:pt-16">
        {estado.fase === "carregando" && <p className="text-muted-foreground">Abrindo o painel…</p>}

        {estado.fase === "deslogado" && (
          <section className="max-w-md">
            <h1 className="text-5xl">Painel do Adote</h1>
            <p className="mt-4 text-muted-foreground">Entre com a conta Google que outro admin liberou para você.</p>
            <Button size="lg" className="mt-8" onClick={() => signInWithPopup(auth, new GoogleAuthProvider())}>
              <GoogleLogo weight="bold" data-icon="inline-start" />
              Entrar com Google
            </Button>
          </section>
        )}

        {estado.fase === "sem-acesso" && (
          <section className="max-w-md">
            <h1 className="text-4xl">Esse e-mail ainda não tem acesso</h1>
            <p className="mt-4 text-muted-foreground">
              <strong className="text-foreground">{estado.user.email}</strong> não está na lista de admins. Peça para
              alguém que já cuida do Adote liberar o seu e-mail, ou entre com outra conta.
            </p>
            <Button variant="outline" className="mt-8" onClick={() => signOut(auth)}>
              Entrar com outra conta
            </Button>
          </section>
        )}

        {estado.fase === "admin" && !pronto && <CompletarPerfil email={estado.user.email!} />}
        {estado.fase === "admin" && pronto && (
          <AdminContexto.Provider value={{ user: estado.user, perfil: estado.perfil as Perfil }}>
            <Suspense>{children}</Suspense>
          </AdminContexto.Provider>
        )}
      </div>
    </main>
  );
}

function CompletarPerfil({ email }: { email: string }) {
  async function salvar(form: FormData) {
    const nome = String(form.get("nome")).trim();
    const whatsapp = normalizarWhatsapp(String(form.get("whatsapp")));
    if (!nome) return void toast.error("Escreva seu nome.");
    if (!whatsapp) return void toast.error("Coloque o WhatsApp com DDD, por exemplo 11 91234-5678.");
    await updateDoc(doc(db, "admins", email.toLowerCase()), { nome, whatsapp });
    avisarSite();
    toast.success("Perfil salvo.");
  }
  return (
    <section className="max-w-md">
      <h1 className="text-4xl">Antes de começar</h1>
      <p className="mt-4 text-muted-foreground">
        Seu WhatsApp aparece como contato dos animais pelos quais você for responsável.
      </p>
      <form action={salvar} className="mt-8 space-y-5">
        <div className="space-y-2">
          <Label htmlFor="nome">Seu nome</Label>
          <Input id="nome" name="nome" autoComplete="name" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="whatsapp">WhatsApp com DDD</Label>
          <Input id="whatsapp" name="whatsapp" inputMode="tel" autoComplete="tel" placeholder="11 91234-5678" />
        </div>
        <Button type="submit">Salvar perfil</Button>
      </form>
    </section>
  );
}

function Abas() {
  const caminho = usePathname();
  const novos = (useColecao<{ status: string }>("interessados") ?? []).filter((i) => i.status === "novo").length;
  return (
    <nav aria-label="Seções do painel" className="flex flex-wrap gap-1">
      {ABAS.map((a) => {
        const ativa =
          a.href === "/admin" ? caminho === "/admin" || caminho.startsWith("/admin/animais") : caminho.startsWith(a.href);
        return (
          <Link
            key={a.href}
            href={a.href}
            aria-current={ativa ? "page" : undefined}
            className={cn(
              "rounded-full px-4 py-2 font-semibold text-muted-foreground transition-colors hover:text-folha-escura focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              ativa && "bg-menta text-folha-escura",
            )}
          >
            {a.rotulo}
            {a.href === "/admin/interessados" && novos > 0 && (
              <span className="ml-1.5 rounded-full bg-caramelo px-1.5 text-sm text-tinta">
                {novos}
                <span className="sr-only"> novos</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
