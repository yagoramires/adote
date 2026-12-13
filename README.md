# Adote

Plataforma beneficente de adoção de cães e gatos. Especificação completa em [`docs/spec.md`](docs/spec.md).

## Rodar localmente

```bash
npm install
npm run dev   # http://localhost:3000 — painel em /admin
```

Copie `.env.example` para `.env.local`. Ele precisa das variáveis `NEXT_PUBLIC_FIREBASE_*` (config web do projeto `adote-8341b`) e de `FIREBASE_SERVICE_ACCOUNT_BASE64` (só servidor):

1. Console do Firebase → Configurações do projeto → Contas de serviço → **Gerar nova chave privada**.
2. `base64 -i caminho/da-chave.json | tr -d '\n'` e cole o resultado na variável. Guarde o JSON fora do repositório.

Opcionais: `GMAIL_USER` e `GMAIL_APP_PASSWORD` (Gmail do projeto com [senha de app](https://myaccount.google.com/apppasswords)) para os e-mails de aviso — sem elas os formulários funcionam e o aviso só vai para o log — e `NEXT_PUBLIC_SITE_URL` para os links dos e-mails.

## Admins

A whitelist é a coleção `admins` do Firestore (id = e-mail em minúsculas). Para cadastrar um admin sem passar pelo painel:

```bash
npm run seed-admin -- email@exemplo.com
```

## Regras de segurança

```bash
npx firebase-tools deploy --only firestore:rules
# Exigem plano Blaze: regras do Storage e a expiração automática (TTL) de interessados/voluntários
npx firebase-tools deploy --only storage,firestore:indexes
```
