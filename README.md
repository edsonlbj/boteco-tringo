# 🍲 Boteco Tringo

Diga o que tem na geladeira e descubra o que cozinhar.

Um app web **local-first** (seus dados ficam no seu aparelho e o app funciona
sem conta e sem internet), que pode ser instalado no celular como um app
(PWA). Quem quiser pode **entrar com o e-mail** (login opcional) para
sincronizar os dados entre aparelhos. Também é um projeto de
**aprendizado** de desenvolvimento web: o código é bem comentado e há guias
em [`docs/`](docs/).

## Como rodar

Pré-requisito: [Node.js](https://nodejs.org/) (versão em `.nvmrc`). Com o
[nvm](https://github.com/nvm-sh/nvm) instalado: `nvm use`.

```bash
npm install          # baixa as dependências (cria a pasta node_modules/)
npm run dev          # servidor de desenvolvimento em http://localhost:5173
```

Login e sincronização (opcionais): para a tela **Conta** (menu ☰) funcionar, copie
`.env.example` para `.env.local` e preencha com os dados do projeto Supabase.
Sem isso, o app funciona normalmente, só sem login. Detalhes em
[`docs/fase-6.md`](docs/fase-6.md#pr-63-login-opcional-por-código-de-e-mail).

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor local com recarga automática ao salvar |
| `npm test` | Roda os testes em modo "watch" (re-executa ao salvar) |
| `npm run test:run` | Roda os testes uma vez (é o que um CI usaria) |
| `npm run test:db` | Roda os testes SQL do banco (exige Docker e `npx supabase start`; no dia a dia, quem roda é o CI) |
| `npm run typecheck` | Checa os tipos do TypeScript |
| `npm run lint` | Procura problemas comuns no código (oxlint) |
| `npm run format` | Formata o código (Prettier); `format:check` só verifica |
| `npm run build` | Gera a versão de produção em `dist/` |
| `npm run preview` | Serve a pasta `dist/` localmente (teste do PWA/offline) |
| `npm run generate-pwa-assets` | Regera os ícones PNG a partir de `public/icon.svg` |

## Hooks de qualidade

O `npm install` ativa hooks do git: o commit formata e verifica o código (lint
e tipos), e o push roda os testes. Se algo falhar, a operação é cancelada.
Detalhes em [`docs/qualidade.md`](docs/qualidade.md).

## Integração contínua (CI)

Toda Pull Request para a `main` passa automaticamente por lint, formatação, testes e build
no [GitHub Actions](https://docs.github.com/pt/actions). As que mexem em
`supabase/` também sobem um Supabase local, aplicam as migrations e rodam os
testes de segurança do banco. O resultado aparece na aba **Checks** da PR.
Detalhes em [`docs/ci.md`](docs/ci.md).

## Stack

- [React](https://react.dev/): construção da interface com componentes
- [TypeScript](https://www.typescriptlang.org/): JavaScript com tipos
- [Vite](https://vite.dev/): servidor de desenvolvimento e build
- [Tailwind CSS](https://tailwindcss.com/): estilos com classes utilitárias
- [Vitest](https://vitest.dev/) + [Testing Library](https://testing-library.com/): testes
- [vite-plugin-pwa](https://vite-pwa-org.netlify.app/): app instalável e offline
- [Dexie](https://dexie.org/): banco de dados no navegador (IndexedDB)
- [Supabase](https://supabase.com/): login e cópia dos dados na nuvem (Postgres + Row Level Security), opcionais

## Roadmap

- [x] **Fase 0**: setup do projeto ([guia](docs/fase-0.md))
- [x] **Fase 1**: modelo de dados, normalização de nomes de ingredientes ([guia](docs/fase-1.md))
- [x] **Fase 2**: tela "Minha geladeira" ([guia](docs/fase-2.md))
- [x] **Fase 3**: cadastro de receitas ([guia](docs/fase-3.md))
- [x] **Fase 4**: algoritmo e tela de sugestões ← MVP ([guia](docs/fase-4.md))
- [x] **Fase 5**: validade, "cozinhei" e backup em JSON, este removido depois da Fase 6 ([guia](docs/fase-5.md))
- [x] **Fase 6**: sincronização na nuvem por usuário ([guia](docs/fase-6.md)):
  login opcional e dados de cada usuário salvos no
  [Supabase](https://supabase.com/) (Postgres + Row Level Security), mantendo
  o app funcionando offline. Planejamento e opções avaliadas em
  [`docs/sync-nuvem.md`](docs/sync-nuvem.md).
  - [x] 6.1: ids em UUID e `atualizadoEm` no banco local
  - [x] 6.2: schema e Row Level Security no Supabase
  - [x] 6.3: login opcional (código de 6 dígitos por e-mail)
  - [x] 6.5a: CI testando as migrations e a RLS num Supabase local (GitHub Actions)
  - [x] 6.4: sincronização (`db/sync.ts`)
  - [x] 6.5b: migrations aplicadas na produção via GitHub Actions

  A 6.5 foi dividida e a parte de testes veio para antes da 6.4: o
  testbench automatizado fica pronto antes de o schema mudar de novo.

  **Decisões pendentes** (o que ainda está em aberto, com opções e
  recomendação): [`docs/fase-6.md`](docs/fase-6.md#decisões-pendentes).
- [x] **Catálogo de receitas** embutido no app ([guia](docs/catalogo.md)):
  - [x] receitas em JSON, com ingredientes e quantidades separados
  - [x] usar o catálogo nas sugestões
- [x] **Desfazer** a remoção de ingredientes e receitas ([guia](docs/desfazer.md))
- [x] **Convite para entrar na conta**, sem obrigar ([guia](docs/convite-login.md))

**Próximas features** (pedidas pelo dono do projeto e, à parte, sugestões da
IA): [`docs/proximas-features.md`](docs/proximas-features.md).
