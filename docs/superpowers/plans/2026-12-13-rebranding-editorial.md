# Rebranding "Caramelo & tinta" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplicar a identidade "Caramelo & tinta" (direção A) ao site público e ao admin, redesenhando home, ficha do pet e lista de animais do admin, sem mudar o quintal 3D.

**Architecture:** As cores com nome (`--folha`, `--menta`, `--caramelo`…) e a fonte de título (`--font-titulo`) ganham valores novos em `:root`; a raiz do quintal recebe a classe `ludico`, que devolve os valores antigos (cores, DynaPuff e `--radius: 1rem`) só ali dentro. Assim os 25 arquivos que usam `text-folha-escura`, `bg-menta` etc. mudam sem edição, e o quintal fica igual. Depois, componentes compartilhados e as três telas recebem o layout editorial.

**Tech Stack:** Next.js 16 (App Router), Tailwind v4 (`@theme inline` em `globals.css`), shadcn/ui, next/font/google, node:test.

**Spec:** `docs/superpowers/specs/2026-12-13-rebranding-editorial-design.md` · mock: `.those-guys/out/rebranding/opcoes.html` (direção A)

## Global Constraints

- Paleta: creme `#f8f1e6` (fundo), papel `#fffaf2` (cards/campos), tinta `#1e1a16` (texto), caramelo `#d4702a`, caramelo escuro `#b5561a`, areia `#f3d9b1`.
- Texto pequeno e texto de botão precisam de contraste WCAG AA (≥ 4.5:1); onde o caramelo `#d4702a` não passar, usar o caramelo escuro.
- Títulos em Fraunces; texto corrido continua Atkinson Hyperlegible Next.
- Cards e campos com raio de 4px (`--radius: 0.25rem`); botões e selos em pílula (`rounded-full`).
- Nada dentro de `src/components/quintal/*`, `/quintal` e `/quintal/demo` muda de aparência.
- Textos, fluxos, dados e regras não mudam. Sem modo escuro. Commit só quando o usuário pedir.

## Review Focus

- Botão primário: texto claro sobre o fundo primário precisa passar AA → teste de contraste na Task 1.
- Texto de link/destaque (caramelo escuro) sobre creme e sobre papel → teste de contraste na Task 1.
- Quintal dentro do escopo `ludico` mantém DynaPuff, raio de 16px e as cores antigas, inclusive o `HistoriaPet` (ficha aberta por cima do quintal) → verificação visual na Task 1.
- Telas que não foram redesenhadas (Doar, Lar temporário, Finais felizes, admin Lares/Interessados/Voluntários/Admins/Config, modal) continuam legíveis com a base nova → prints na Task 5.
- Celular (390px): hero da home, ficha e lista do admin sem estouro horizontal → prints na Task 5.

---

### Task 1: Base visual (cores, fonte, raio) + escopo `ludico` do quintal

**Files:**
- Modify: `src/app/layout.tsx` (fontes)
- Modify: `src/app/globals.css` (`:root`, novo bloco `.ludico`)
- Modify: `src/components/quintal/quintal.tsx` (classe `ludico` na raiz)
- Create: `src/app/cores.test.ts`

**Interfaces:**
- Produces: CSS vars `--creme`, `--papel`, `--areia` (novas) e `--font-ludica` (DynaPuff); `--font-titulo` passa a ser Fraunces; classe `.ludico` restaura o visual antigo.

- [ ] **Step 1: Write the failing test** `src/app/cores.test.ts`: lê `globals.css`, extrai do bloco `:root` os hex de `--primary-foreground`/`--primary`, `--caramelo-escuro`/`--background`, `--caramelo-escuro`/`--card`, `--foreground`/`--background`, e afirma `contraste(a, b) >= 4.5` para cada par (função `contraste` local, fórmula de luminância relativa WCAG 2.1). Também afirma que o bloco `.ludico` existe e contém `--font-titulo: var(--font-ludica)` e `--radius: 1rem`.
- [ ] **Step 2: Run** `node --test src/app/cores.test.ts` → FAIL (sem `.ludico`; tokens antigos).
- [ ] **Step 3: Implement**
  - `layout.tsx`: `Fraunces({ variable: "--font-titulo", subsets: ["latin"], axes: ["SOFT", "opsz"] })` e `DynaPuff({ variable: "--font-ludica", ... })`; as duas variáveis no `<html>`.
  - `globals.css` `:root`: novos valores — `--capim: #f8f1e6`, `--ceu: #fffaf2`, `--menta: #f3d9b1`, `--folha: #b5561a`, `--folha-escura: #1e1a16`, `--caramelo: #d4702a`, `--caramelo-escuro: #b5561a`, `--tinta: #1e1a16`; adicionar `--creme`, `--papel`, `--areia`; `--card/--popover: #fffaf2`, `--primary: #b5561a` (ajustar para o tom mais claro que ainda passe AA com `--primary-foreground: #fff8ef`), `--secondary: #f3d9b1`, `--secondary-foreground: #7a3d0e`, `--muted: #efe4d2`, `--muted-foreground: #5e554b`, `--accent: #f3d9b1`, `--border: #1e1a1621`, `--input: #1e1a1633`, `--ring: #d4702a`, `--destructive: #b3402e`, `--radius: 0.25rem`.
  - Bloco `.ludico { ... }` com os valores antigos de `--capim … --ring` (copiar os atuais deste arquivo antes de editar), `--radius: 1rem` e `--font-titulo: var(--font-ludica)`.
  - `quintal.tsx`: `ludico` na `className` da div raiz.
- [ ] **Step 4: Run** `node --test src/app/cores.test.ts` → PASS; `npx tsc --noEmit` e `npx eslint src` limpos.
- [ ] **Step 5: Verify visually** `/` e `/admin` com a base nova; `/quintal/demo` (tela de entrada, card do pet e `HistoriaPet`) igual ao antes.

### Task 2: Componentes compartilhados

**Files:**
- Modify: `src/components/ui/button.tsx`, `src/components/ui/input.tsx`, `src/components/ui/textarea.tsx`, `src/components/ui/select.tsx` (trigger), `src/components/marca.tsx`, `src/components/publico/cabecalho.tsx`

**Interfaces:**
- Consumes: tokens da Task 1.

- [ ] **Step 1: Implement**
  - `Button`: base `rounded-full`; `default` = `bg-primary text-primary-foreground`; `outline` = `border-[1.5px] border-foreground bg-transparent hover:bg-foreground/5`; `ghost`/`link` em `text-caramelo-escuro`.
  - `Input`/`Textarea`/`SelectTrigger`: `bg-card border-[1.5px] border-input rounded-md`, foco `ring-caramelo`.
  - `Marca`: Fraunces (`font-heading`), patinha em `text-foreground` sem `rotate`.
  - `Cabecalho`: fundo `bg-background` com `border-b-[1.5px] border-foreground`.
- [ ] **Step 2: Run** `npx tsc --noEmit`, `npx eslint src`, `npm test` → limpos.
- [ ] **Step 3: Verify visually** botões, campos e cabeçalho em `/`, `/doar` e `/admin` (tela de login).

### Task 3: Home e cards da lista

**Files:**
- Modify: `src/app/page.tsx`, `src/components/publico/lista-animais.tsx`

- [ ] **Step 1: Implement**
  - Hero: sobretítulo em versal `text-xs tracking-[.14em] text-caramelo-escuro` com "N pets esperando agora" (N = quantidade de animais disponíveis já carregada pela página; se a página não tiver esse dado, usar a contagem que `ListaAnimais` recebe); `h1` em Fraunces grande (`text-5xl sm:text-7xl tracking-tight`) com a palavra-chave em `<em className="text-caramelo font-semibold">`; subtítulo; dois `Button` (primário "Conhecer os pets" → âncora da lista; `outline` "Ser lar temporário" → `/lar-temporario`).
  - Cards: foto 4:4.2 sem raio extra, `bg-card border border-border rounded-md`, nome em `font-heading text-2xl`, linha de resumo, selo de status em pílula `bg-areia text-[#7a3d0e]`.
- [ ] **Step 2: Run** `npx tsc --noEmit`, `npx eslint src`, `npm test`.
- [ ] **Step 3: Verify visually** `/` em 1280px e 390px.

### Task 4: Ficha do pet e lista do admin

**Files:**
- Modify: `src/components/publico/ficha-animal.tsx`, `src/app/admin/page.tsx`, `src/app/admin/painel.tsx` (cabeçalho)

- [ ] **Step 1: Implement**
  - Ficha: nome `font-heading text-5xl @lg:text-6xl tracking-tight`; status e saúde como selos em pílula areia; subtítulos (`Saúde`, `Convive bem com`) em serifa com `border-t border-border pt-6` como divisor.
  - Admin · Animais: título editorial (`text-5xl tracking-tight`); cada item com miniatura quadrada `rounded-md`, nome `font-heading text-xl`, selo de status em pílula, ação "Editar" em `text-caramelo-escuro font-semibold`.
  - Cabeçalho do painel: mesma linha de tinta do cabeçalho público.
- [ ] **Step 2: Run** `npx tsc --noEmit`, `npx eslint src`, `npm test`.
- [ ] **Step 3: Verify visually** `/animal/thor`, modal da ficha a partir da home e `/admin` (lista; com fixture/login de dev).

### Task 5: Verificação final e prints

- [ ] **Step 1:** Prints antes/depois (antes = `main`) em 1280px e 390px: `/`, `/animal/thor`, `/admin`, `/doar`, `/lar-temporario`, `/finais-felizes`, `/quintal/demo` → `.those-guys/out/rebranding/`.
- [ ] **Step 2:** Conferir nos prints: sem estouro horizontal em 390px; quintal idêntico; telas não redesenhadas legíveis.
- [ ] **Step 3:** `npm test`, `npx tsc --noEmit`, `npx eslint src`, `ADOTE_FIXTURE=1 npx next build` → tudo verde.
