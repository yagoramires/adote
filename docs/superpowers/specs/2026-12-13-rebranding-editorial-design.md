# Rebranding "Caramelo & tinta" — design

Data: 2026-12-13 · Referência visual: direção **A** em `.those-guys/out/rebranding/opcoes.html`

## Por quê

O visual atual (verde-folha, menta, DynaPuff e shadcn quase sem ajustes) parece genérico e as cores não agradam. A direção A foi a escolhida: editorial e quente, com cara própria, mantendo a leitura fácil.

## Objetivos

- O site público e o painel de admin passam a ter a identidade A: fundo creme, tinta quase preta, caramelo como cor de ação, títulos em serifa grande.
- As três telas mais vistas ficam com o layout editorial do mock: **home**, **ficha do pet** e **lista de animais do admin**.
- As demais telas (Doar, Lar temporário, Finais felizes, outras telas do admin, modal, formulários) ganham a identidade só pela base visual, sem mudar o arranjo.

## Fora do escopo

- O mundo 3D do quintal (`src/components/quintal/*`, `/quintal`, `/quintal/demo`) mantém DynaPuff, cores e cards atuais. *(proposta aceita junto com a opção 2)*
- Textos, fluxos, regras de negócio e dados não mudam.
- Sem modo escuro.

## Anti-objetivos

- Perder legibilidade ou contraste (o público inclui gente mais velha; Atkinson Hyperlegible continua no texto corrido).
- Quebrar telas do admin que hoje funcionam: o redesenho é visual, os campos e ações continuam onde estão.

## Abordagens consideradas

1. **Só a base visual** (tokens + componentes): rápido, mas as páginas mantêm a estrutura de hoje.
2. **Base visual + redesenho das 3 telas principais** — **escolhida**: resolve o "genérico" no site todo e deixa as telas mais vistas iguais ao mock.
3. **Redesenho página por página**: mais caprichado, mas muito mais trabalho e mexe em telas do admin que funcionam bem.

## Como

### Base visual (`src/app/globals.css`, `src/app/layout.tsx`)
- Paleta nova nos tokens existentes (os nomes `--primary`, `--card` etc. continuam, só mudam os valores):
  creme `#f8f1e6` (fundo), papel `#fffaf2` (cards/campos), tinta `#1e1a16` (texto), caramelo `#d4702a` (ação/primária), caramelo escuro `#b5561a` (links/destaques), areia `#f3d9b1` (selos), bordas em tinta a 13–20% de opacidade, destrutivo terracota.
- Cores do quintal usadas fora do 3D (`folha`, `menta`, `capim`, `ceu`) passam a apontar para a paleta nova onde aparecem nas páginas públicas e no admin; o quintal não usa esses tokens nos seus cenários.
- Fonte de títulos: **Fraunces** (next/font/google) no lugar da DynaPuff em `--font-heading`; o quintal passa a referenciar a DynaPuff por uma variável própria para continuar igual.
- Raios: cards e campos quase retos (4px); botões e selos em pílula.

### Componentes compartilhados
- `Button`: primária caramelo em pílula; secundária/outline com contorno de tinta 1.5px; ghost/links em caramelo escuro.
- `Input`/`Textarea`/`Select`: fundo papel, borda de tinta, raio 4px, foco com anel caramelo.
- `Marca`: "Adote" em Fraunces com a patinha em tinta (sem rotação lúdica).
- Cards de pet (lista pública e admin): foto grande, borda fina, nome em Fraunces, selo de status em pílula areia.
- Cabeçalho público: fundo creme com linha de tinta embaixo.

### Telas redesenhadas
- **Home** (`src/app/page.tsx` + `lista-animais.tsx`): sobretítulo em versal caramelo ("N pets esperando agora"), título grande em Fraunces com a palavra-chave em itálico caramelo, subtítulo, dois botões (primário + contorno), grade de cards no estilo do mock.
- **Ficha do pet** (`ficha-animal.tsx`): nome grande em Fraunces, selos de status/saúde em pílula, seções com subtítulos em serifa e divisores finos de tinta.
- **Admin · Animais** (`src/app/admin/page.tsx` + cabeçalho do `painel.tsx`): título editorial, lista/grade com miniatura, nome em serifa, selo de status e ação "Editar" em caramelo.

## Deixado para quem implementa
- Tamanhos exatos de tipografia por breakpoint, espaçamentos finos e estados de hover, seguindo o mock.
- Contraste: conferir caramelo sobre creme em textos pequenos (usar caramelo escuro onde não passar AA).
- Verificação: prints de antes/depois das 3 telas e de uma tela só com a base (ex.: Doar e uma tela do admin), no desktop e no celular.
