# Adote — especificação da v1

Plataforma beneficente para adoção de cães e gatos resgatados. Nome provisório "Adote" (a responsável define o nome final depois). Idioma: pt-BR.

## Produto

- **Catálogo** dos animais disponíveis num **quintal 3D**, com **lista com filtros** (espécie, idade, porte, sexo) sempre a um toque.
- Menu fixo: **Ver em lista · Finais felizes · Ser lar temporário · Doar**.
- Sem landing page: ao abrir, a pessoa escolhe o pet-avatar (cachorro ou gato) enquanto o 3D carrega, com uma frase curta sobre o projeto. A escolha fica salva no navegador (localStorage) e pode ser trocada pelo menu.
- O 3D faz parte da v1 e é o charme do projeto. O site já fica utilizável (lista, cards, formulários) ao fim da etapa 4; quando divulgar é decisão da responsável.

## Rotas

- `/` — mapa 3D e lista na **mesma página**; `/?view=lista` abre a lista. Trocar entre os dois não desmonta o Canvas (o 3D não recarrega).
- `/animal/[slug]` — página completa do animal, gerada no servidor com Open Graph. Aberta a partir do mapa ou da lista, vira um **card por cima** (rota interceptada `@modal/(.)animal/[slug]`); o "voltar" fecha o card. Quem chega por link direto vê a página completa com o botão "ver outros bichinhos" que leva a `/`.
- `/finais-felizes`, `/lar-temporario`, `/doar`.
- `/admin/...` — dashboard.

## Mundo 3D

- Estilo low-poly, paleta pastel quente (verde-menta, creme, terracota claro), dia ensolarado fixo, nuvens, grama balançando, borboletas. Som desligado por padrão, com botão para ligar.
- **Avatar**: o pet escolhido (cão ou gato), com bandana e coleira da marca para não ser confundido com os animais para adoção.
- **Controles**:
  - toque rápido / clique no chão ou num animal → o pet anda até lá (desviando de obstáculos);
  - segurar e arrastar → joystick flutuante sob o dedo;
  - pinça → zoom;
  - computador: clique + WASD/setas;
  - a câmera segue o pet de cima, inclinada, e nunca gira.
- **Animais para adoção**: **um modelo base low-poly por espécie** (CC0, ex.: Quaternius/Kenney), com **escala pelo porte (P/M/G)** e **cor/textura pela pelagem**, e animações leves (dormindo, abanando o rabo, andando). Se não houver modelo CC0 com as animações, ajustar um modelo base (não modelar do zero).
- **Posicionamento**. O visitante começa de frente para o celeiro aberto. Todos os cães e gatos disponíveis ou em conversa compartilham o cercado de 22 × 14 m, com espaço livre no centro para a passagem do visitante. As vagas se ajustam à quantidade de animais. As três casas ficam ao fundo e o catavento permanece na montanha.
- **Escala**. Uma unidade do mapa vale um metro. O celeiro mede aproximadamente 10,5 × 11,3 m e tem 8,65 m de altura. O enquadramento inicial se adapta à tela sem alterar a escala das construções ou dos pets.
- As construções usam as cores e os materiais do catálogo de modelos. A trilha de pedrinhas entra pelo portão da frente e se divide entre os pets. A saída esquerda leva à casa de pedra e ao sobrado. A direita leva à casa com varanda e sobe até o catavento. O chão do celeiro é de terra batida.
- Perto de um animal aparece um balão com o nome; tocar no balão ou no animal abre o card.
- Os dados dos animais chegam ao 3D como props vindas do servidor (o navegador não lê o Firestore).
- **Desempenho**:
  - sem WebGL ou com `prefers-reduced-motion` → abre direto na lista;
  - FPS < ~30 por alguns segundos → a qualidade cai sozinha (sombra, DPR); se continuar ruim, sugere a lista;
  - botão "Ver em lista" sempre visível;
  - o 3D carrega só no cliente e depois do resto da página.

## Card e página do animal

- Conteúdo: carrossel de fotos (até 6), nome, raça, idade, sexo, porte, selos de saúde, convivência, descrição, **cidade e bairro** (nunca o endereço) e o selo "em processo de adoção" quando o status for `em_conversa`.
- Cidade e bairro vêm do lar do animal; sem lar, dos campos do próprio animal.
- Botões: **Quero adotar** (formulário) · **Chamar no WhatsApp** (link `wa.me` com mensagem pronta, montado no servidor) · **Compartilhar**.
- **Slug**: gerado uma única vez na criação, numa transação que reserva `slugs/{slug}` (repetidos viram `thor-2`). **Nunca muda**, nem se o animal for renomeado, para não quebrar links já compartilhados.
- **Prévia no WhatsApp**: `og:image` é um **JPEG 1200×630 (< 300 KB)** da foto de capa, gerado no upload (WebP pode não funcionar nas prévias).

## Status do animal

`pausado` (rascunho, em tratamento, devolvido — some do site) → `disponivel` → `em_conversa` (continua visível com selo e com o formulário aberto) → `adotado` (sai do mapa e vai para Finais felizes, com a foto no novo lar).

## Contato e notificações

- Cada animal tem um **admin responsável** (por padrão quem cadastrou, editável) e um **contato**: `responsavel` ou `lar`.
- O contato `lar` só pode ser escolhido se **as duas partes permitirem**: o lar marcou "aceito mostrar meu WhatsApp no site" (no formulário de voluntário ou no cadastro pelo painel) **e** o admin escolheu `lar` no animal. Caso contrário — ou se o animal estiver sem lar — o contato é o responsável.
- Se o responsável deixar de ser admin, os avisos vão para o **e-mail central** (configurações) até alguém assumir o animal.
- **Formulário de adoção**: nome, cidade/bairro, WhatsApp, e-mail (opcional), mensagem (opcional) e um aceite curto de uso dos dados. Ao enviar, avisa **só o responsável** por e-mail (Gmail do projeto com senha de app, via nodemailer; trocar pelo Resend se houver domínio próprio).
- O botão de WhatsApp abre a conversa direto, sem registro no dashboard.

## Interessados

- Status: `novo` → `em_conversa` → `aprovado`. **Recusar = apagar** (não existe status "recusado").
- **Quando o animal é marcado como adotado**:
  1. o admin indica qual interessado adotou (opcional; pode ter sido alguém que veio só pelo WhatsApp);
  2. os demais interessados com e-mail recebem o aviso automático ("encontrou um lar 💛 veja quem ainda espera" + link) — o adotante não recebe;
  3. o dashboard mostra os demais com botão de WhatsApp e mensagem pronta;
  4. o admin clica **"avisei todos"** e então **todos os interessados daquele animal são apagados**.
- **Expiração automática (LGPD)**: interessados e voluntários têm o campo `expiraEm` (criação + 6 meses) e são apagados pela **política de TTL do Firestore** — só configuração, sem rotina agendada. Cobre animais que nunca são adotados.

## Páginas simples

- **Doar**: Pix central com QR code estático, botão de copiar e um texto que o admin edita. Sem gateway, metas ou prestação de contas.
- **Ser lar temporário**: nome, WhatsApp, e-mail (opcional), cidade/bairro, aceita cão/gato/ambos, porte aceito, se tem outros animais, por quanto tempo pode ficar (semanas / meses / enquanto precisar), mensagem e "aceito mostrar meu WhatsApp no site" (opcional). Não pede endereço nem documento.
- **Finais felizes**: animais adotados, com a foto no novo lar.

## Dashboard

### Acesso

- Login com Google via **`signInWithPopup`** (o redirect falha no Safari quando o domínio difere do `authDomain`). O domínio de produção entra nos domínios autorizados do Firebase Auth; URLs de preview da Vercel não são autorizadas — testar login em local ou produção.
- **A whitelist é a própria coleção `admins`**: um e-mail é admin se existir `admins/{email em minúsculas}`. O primeiro admin é criado por um **script de setup** (`scripts/seed-admin`, com o Admin SDK).
- Qualquer admin adiciona um e-mail. Nome e WhatsApp do admin são preenchidos no **primeiro login** (o painel pede antes de liberar o resto).
- Todos os admins têm os mesmos poderes. **Não é possível remover o último admin.**

### Seções

1. **Animais**: criar e editar, mudar status, até 6 fotos, foto do final feliz, responsável, contato e lar.
   - Campos: nome, espécie (cão/gato), raça (sugestões, padrão "SRD", aceita texto livre), sexo, idade (filhote/adulto/idoso), porte (P/M/G), pelagem (lista fixa: preto, branco, caramelo, cinza, tigrado, frajola, tricolor, malhado…), castrado, vacinado, vermifugado, FIV/FeLV testado (gatos), convive com crianças/cães/gatos (sim/não/não sei), descrição, cidade/bairro (usados só quando o animal está sem lar).
   - **Fotos**: comprimidas no navegador para WebP (no máximo 1600px, ~200 KB). Se `blob.type` não vier `image/webp` (Safari não gera WebP em canvas), usar **JPEG qualidade ~0,8**. Se o navegador não conseguir abrir a imagem (ex.: HEIC no Chrome desktop), mostrar erro pedindo JPG/PNG. A primeira foto também gera o JPEG da prévia (ver Card).
2. **Interessados**: por animal, com status, anotações, botão de WhatsApp, apagar e contador de novos. Fluxo de adoção na seção "Interessados".
3. **Voluntários de lar**: inscrições do formulário. O admin aprova (vira lar com um clique, levando o aceite de WhatsApp público) ou recusa (apaga).
4. **Lares**: cadastro direto pelo painel (nome, WhatsApp, cidade, bairro, aceite de WhatsApp público). Um lar recebe vários animais e o animal pode trocar de lar. Ao encerrar um lar, o admin escolhe entre apagar ou manter para outro pet; apagar exige que nenhum animal esteja ligado a ele.
5. **Configurações**: chave Pix, WhatsApp central, e-mail central, admins e os textos das páginas de Doar e Ser lar.

Fora da v1: gráficos e métricas, exportação, histórico de alterações, notificação por WhatsApp/push.

## Dados (Firestore)

- `admins/{email}` — nome?, whatsapp? (preenchidos no primeiro login), adicionadoPor, criadoEm
- `animais/{id}` — slug, campos do cadastro, status, fotos[], ogImage, fotoFinalFeliz, responsavelEmail, contato (`responsavel` | `lar`), larId, protetorId (reservado para multi-protetor no futuro), criadoEm
- `slugs/{slug}` — animalId (garante unicidade)
- `lares/{id}` — nome, whatsapp, cidade, bairro, whatsappPublico (bool)
- `interessados/{id}` — animalId, nome, cidade, bairro, whatsapp, email?, mensagem?, status, anotacoes, criadoEm, expiraEm
- `voluntarios/{id}` — campos do formulário de lar, criadoEm, expiraEm
- `limites/{hash(telefone)}_{data}` — contador de envios do dia, expiraEm (TTL)
- `config/site` — pix, whatsappCentral, emailCentral, textos

## Segurança

- **Firestore**: o navegador de quem não é admin **não lê nem escreve nada**. Regra base: `isAdmin()` = `request.auth.token.email_verified` e `exists(/databases/$(database)/documents/admins/$(request.auth.token.email.lower()))`; só admins leem e escrevem.
- **Páginas públicas** (lista, mapa, card, finais felizes, doar) são geradas no servidor com o **Admin SDK** e entregam **só os campos públicos** — nunca `responsavelEmail`, `larId` ou WhatsApp de quem não autorizou. O link `wa.me` já sai pronto do servidor.
- **Storage**: fotos com leitura pública; escrita só para admin (a regra consulta `admins` no Firestore).
- **Server actions**:
  - públicas (formulários): validam os campos, passam pelo anti-spam e escrevem com o Admin SDK;
  - de admin (e-mails da adoção, "avisei todos", revalidação): o cliente envia o **ID token**; o servidor faz `verifyIdToken` e confere `admins`.
- Depois de qualquer edição no dashboard, o cliente chama uma server action de admin que faz `revalidatePath` das páginas afetadas.
- Credencial do Admin SDK na Vercel: service account em uma variável de ambiente (JSON em base64, para evitar problemas com as quebras de linha da chave). Nunca no repositório.
- **Anti-spam** nos formulários: campo honeypot, Vercel BotID (modo Basic, grátis) e limite de envios por telefone por dia (`limites`, gravado em transação).

LGPD: só nome, região e contato. Nada de endereço ou documento. Dados apagados nas ações do admin (recusar, "avisei todos", lar encerrado) e, no máximo, 6 meses depois pela TTL.

## Stack

- **Next.js (App Router)** + **React Three Fiber** + **drei**.
- **Firebase** (plano Blaze, com alerta de orçamento): Auth (Google), Firestore, Storage. Admin SDK no servidor.
- **Vercel Hobby**, no endereço `*.vercel.app` (domínio .com.br depois). **Antes de divulgar**, confirmar com o suporte da Vercel se um site voluntário com Pix de doação cabe no uso "não comercial" do Hobby. Plano B: Firebase App Hosting (já no Blaze), sem mudar o código.
- **E-mail**: nodemailer + Gmail do projeto.

## Ordem de construção

1. Base: projeto Next.js, Firebase (client e Admin SDK), regras, script de seed do primeiro admin, login com popup e perfil no primeiro login.
2. Dashboard de animais e lares, com compressão de fotos (WebP com fallback JPEG) e JPEG da prévia.
3. Lista com filtros, página/card do animal (rota interceptada) e prévia no WhatsApp.
4. Formulários, e-mails, anti-spam e TTL; páginas Doar, Ser lar e Finais felizes.
5. Mundo 3D: cenário, avatares, controles, vagas, regras de desempenho.

## Fora da v1

Multi-protetor com hierarquia, gateway de pagamento, metas e prestação de contas de doações, WhatsApp automático, métricas e exportação, outras espécies, ciclo de dia e noite, domínio próprio, limpeza agendada (além da TTL do Firestore).
