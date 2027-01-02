# AGENTS.md

Instruções para agentes de IA (e humanos) que trabalham neste repositório.
Informação de status (fase atual, o que já foi feito) fica no `README.md` e no
histórico do git, não aqui.

## O projeto

**Boteco Tringo** é um app web para sugerir receitas a partir dos
ingredientes disponíveis:

- O usuário cadastra e atualiza os ingredientes que tem na geladeira/despensa.
- O usuário cadastra receitas com seus ingredientes.
- O app sugere receitas que dá para fazer agora, ou que estão "quase" (falta pouco).

Decisões de produto já tomadas:

- **Local-first.** Os dados ficam no aparelho do usuário (IndexedDB via
  Dexie), e o app funciona inteiro sem conta e sem internet.
- **Login opcional e sincronização na nuvem (Fase 6).** Quem entrar (código
  de 6 dígitos por e-mail, Supabase Auth) tem os dados sincronizados entre
  aparelhos (Supabase: Postgres + Row Level Security). A nuvem é uma CÓPIA:
  o Dexie continua sendo a fonte local, e nada no app pode passar a exigir
  login ou conexão. Planejamento: `docs/sync-nuvem.md`; guia: `docs/fase-6.md`.
- **Decisões em aberto** ficam registradas na seção "Decisões pendentes" de
  `docs/fase-6.md`. Não tome uma delas por conta própria: pergunte ao
  usuário e, decidida, marque-a como resolvida lá.
- **Sem backup em arquivo.** A tela de backup em JSON (Fase 5) foi removida em
  02/01/2027: a cópia dos dados é a sincronização. Consequência: quem
  usa o app sem conta tem os dados só no aparelho. Por isso o app convida a
  entrar, sem obrigar (`docs/convite-login.md`). Login obrigatório foi
  avaliado e descartado em 02/01/2027.
- **PWA**: instalável no celular e funcional offline. Um app nativo, se vier,
  deve reaproveitar o mesmo código (ex.: Capacitor), não reescrevê-lo.
- **Idioma da interface: português do Brasil.**

## Quem é o usuário (importante)

O dono do projeto é engenheiro de verificação de ASIC, **não é desenvolvedor
web**, e usa este projeto para **aprender** desenvolvimento web. Por isso:

1. **Comente bem o código, em português**, explicando o *porquê* e os
   conceitos (não só o *o quê*). Os comentários fazem parte da entrega.
2. **Explique o que foi feito** ao final de cada tarefa, de forma didática.
3. **Inclua links de referência** para estudo (preferir documentação oficial:
   MDN, react.dev, typescriptlang.org, vitest.dev, tailwindcss.com, vite.dev).
4. **Analogias com verificação de hardware** ajudam: testes ≈ testbench,
   `expect` ≈ assertion, cleanup entre testes ≈ reset do DUT, linter ≈ lint de
   RTL, TypeScript ≈ checagem de largura/tipo de sinais, componente ≈ módulo
   instanciado com portas (props).
5. Quando surgir um bug ou uma armadilha durante o trabalho, aproveite como
   lição: explique a causa e, se for relevante, registre em `docs/`.
6. Prefira soluções simples e legíveis a soluções "espertas". Evite adicionar
   bibliotecas sem necessidade e explique o motivo quando adicionar uma.

## Stack

| Área | Ferramenta |
|---|---|
| Interface | React + TypeScript |
| Build / servidor dev | Vite |
| Estilos | Tailwind CSS v4 (classes utilitárias; `@import 'tailwindcss'` em `src/index.css`) |
| Dados locais | Dexie (IndexedDB) |
| Nuvem (opcional) | Supabase: Auth, Postgres + RLS (`@supabase/supabase-js`); migrations em `supabase/migrations/` |
| Testes | Vitest + jsdom + Testing Library (+ jest-dom) |
| Lint | oxlint (`.oxlintrc.json`); não adicionar ESLint (motivo em `docs/qualidade.md`) |
| Formatação | Prettier (`.prettierrc.json`, `.prettierignore`) |
| Hooks do git | husky (`.husky/`) + lint-staged (`lint-staged.config.js`) |
| PWA | vite-plugin-pwa (manifest configurado em `vite.config.ts`) |
| Node | versão definida em `.nvmrc` |
| CI | GitHub Actions: `ci.yml` (lint, testes, build) e `banco.yml` (Supabase local: migrations + testes SQL); `deploy-banco.yml` (migrations na produção, após o merge) |

## Comandos

```bash
npm install                  # instala dependências
npm run dev                  # servidor de desenvolvimento (http://localhost:5173)
npm test                     # testes em modo watch
npm run test:run             # testes uma vez
npm run test:db              # testes SQL do banco (exige Supabase local: `npx supabase start`, com Docker)
npm run typecheck            # checagem de tipos (tsc -b)
npm run lint                 # oxlint (avisos também falham)
npm run format               # formata tudo com o Prettier
npm run format:check         # só verifica a formatação (usado no CI)
npm run build                # build de produção em dist/ (inclui typecheck)
npm run preview              # serve dist/ (para testar PWA/offline)
npm run generate-pwa-assets  # regera ícones PNG a partir de public/icon.svg
```

**Antes de considerar uma tarefa concluída**, rode: `npm run test:run`,
`npm run lint`, `npm run format:check` e `npm run build`. Todos devem passar.

**Hooks do git** (guia: `docs/qualidade.md`): o commit roda Prettier, oxlint e
typecheck; o push roda os testes. Não use `--no-verify`: se o hook barrar,
corrija a causa.

### Ambiente

- O Node é instalado via **nvm** no diretório do usuário. Em shells não
  interativos (como os usados por agentes), `node`/`npm` podem não estar no
  PATH. Carregue o nvm antes:
  `export NVM_DIR="$HOME/.nvm" && . "$NVM_DIR/nvm.sh"`.
- `npm audit` acusa vulnerabilidades "moderate" em `workbox-build` (dependência
  de build do vite-plugin-pwa). Isso não afeta o app final. Não rode
  `npm audit fix --force`: ele rebaixa o vite-plugin-pwa para uma versão major
  anterior, o que é uma mudança incompatível.

## Arquitetura e organização

Estrutura alvo de `src/`:

```
src/
  domain/      # lógica pura: tipos, normalização, algoritmo de sugestão (+ testes)
  db/          # Dexie: schema e acesso aos dados
  features/
    despensa/  # tela "Minha geladeira"
    receitas/  # cadastro de receitas
    sugestoes/ # tela de sugestões
    conta/     # login opcional e estado da sincronização
  components/  # componentes de UI compartilhados
  test/        # setup dos testes
Receitas/      # dados do catálogo de receitas (JSON); guia: docs/catalogo.md
supabase/
  migrations/  # schema da nuvem, versionado (nunca edite uma já aplicada)
  tests/       # testes SQL (RLS, permissões), rodados pelo banco.yml
```

Princípios:

- **A lógica de negócio fica em `domain/` como funções puras**, sem React e sem
  banco, para ser fácil de testar. A UI e o `db/` dependem do `domain/`, nunca o
  contrário.
- Separe **dados** de **apresentação** (ex.: listas de itens em constantes, e
  componentes que só as desenham).
- Nomes de domínio em português (`receita`, `ingrediente`, `despensa`), já que o
  usuário é brasileiro e o código serve para estudo. Nomes de bibliotecas e
  APIs continuam em inglês, naturalmente.

### Modelo de dados planejado

```
Ingrediente        { id, nome, nomeNormalizado, sinonimos[], basico? }
ItemDespensa       { id, ingredienteId, quantidade?, unidade?, validade? }
Receita            { id, nome, modoPreparo, porcoes, tempo?, tags[] }
IngredienteReceita { receitaId, ingredienteId, quantidade?, unidade?, opcional? }
Exclusao           { tabela, id, apagadoEm }   # lápide, para a sincronização (Fase 6.4)
```

- **Ingrediente é uma entidade única e compartilhada**: a despensa e as
  receitas referenciam o mesmo registro. Não compare ingredientes por texto livre.
- **Normalização de nomes**: minúsculas, sem acentos, singular/plural
  ("Tomates" → "tomate") e sinônimos ("aipim" = "mandioca").
- **Ingredientes básicos** (sal, água, óleo, açúcar...) são considerados
  sempre disponíveis por padrão.
- **Quantidade é opcional**. O essencial é saber se o usuário tem ou não tem o
  ingrediente.
- **Migrations**: toda mudança de schema da nuvem é uma migration NOVA em
  `supabase/migrations/`. Depois de aplicá-la no projeto dev, renomeie o
  arquivo para a versão registrada no banco e regere
  `src/db/supabase.types.ts`. Conceda permissões com `revoke all` + `grant`
  exato (os privilégios padrão do Supabase diferem entre ambientes; veja
  `docs/fase-6.md`, PR 6.4).
- **Sincronização (Fase 6.4)**: a regra fica em `domain/sincronizacao.ts`
  (pura). Toda escrita feita pelo USUÁRIO em `db/` deve chamar
  `avisarMudancaLocal()`, e toda exclusão deve gravar uma lápide na mesma
  transação; senão a mudança não chega à nuvem, ou o registro apagado volta.
- **Desfazer** (`db/desfazer.ts`): toda exclusão feita pelo usuário devolve
  uma foto do que saiu, e o registro restaurado leva um carimbo mais novo que
  a lápide. Guia: `docs/desfazer.md`.

### Algoritmo de sugestão planejado

Função pura (ex.: `sugerirReceitas(despensa, receitas)` em `domain/`):

1. Considerar só os ingredientes obrigatórios (ignorar os opcionais e os básicos).
2. Cobertura = ingredientes que o usuário tem ÷ total de obrigatórios.
3. Agrupar: **"Dá para fazer agora"** (100%) e **"Falta pouco"** (falta 1–2,
   listando quais).
4. Ordenar por: uso de ingredientes perto do vencimento → cobertura → tempo de
   preparo.

## Convenções de teste

- Arquivos de teste ficam **ao lado** do código: `Arquivo.test.ts(x)`.
- Importe `describe`/`it`/`expect` **explicitamente** de `vitest` (não usamos
  `globals: true`). Consequência: o `cleanup()` da Testing Library é registrado
  manualmente em `src/test/setup.ts`. Não remova, ou os testes passam a
  enxergar o que sobrou dos testes anteriores.
- Na UI, consulte elementos como o usuário os vê (`getByRole`, `getByText`),
  não por detalhes de implementação.
- A lógica de `domain/` deve ter testes unitários abrangentes, incluindo casos
  de borda (acentos, plural, lista vazia, receita sem ingredientes obrigatórios).

## Git

- Branch principal: `main`. Remoto: GitHub (`origin`).
- **Toda atividade nova começa em um branch próprio**, criado a partir da
  `main` atualizada. "Atividade nova" = implementação de uma feature ou uma
  nova fase do projeto. Não desenvolva direto na `main`.
  - Nomes sugeridos: `feature/<descricao-curta>` (ex.: `feature/tela-despensa`)
    ou `fase-N/<descricao-curta>` (ex.: `fase-1/modelo-de-dados`).
- **Ao concluir a atividade, abra uma Pull Request** do branch para a `main`
  (ex.: `gh pr create`), depois que `npm run test:run`, `npm run lint`,
  `npm run format:check` e `npm run build` passarem. A descrição da PR deve resumir o que foi feito, o
  porquê e como testar. Não faça o merge da PR: quem revisa e aprova é o usuário.
- Mensagens de commit em português, com um título curto e um corpo explicando o quê e o porquê.
- **CI (GitHub Actions)**: o workflow `.github/workflows/ci.yml` roda
  `npm ci`, `npm run lint`, `npm run format:check`, `npm run test:run` e
  `npm run build` em toda PR
  para a `main` e em todo push na `main`. O resultado aparece na aba "Checks"
  da PR. Guia: `docs/ci.md`.
  - O CI **não substitui** rodar os comandos localmente antes da PR.
  - Depois de abrir a PR, acompanhe o check (`gh pr checks --watch`). Se
    falhar, leia o log (`gh run view --log-failed`), corrija no mesmo branch e
    faça push. Não considere a atividade concluída com o check vermelho.
  - PRs que mexem em `supabase/` também disparam o workflow
    `.github/workflows/banco.yml` (Supabase local no CI: aplica as
    migrations e roda `supabase/tests/`). Ele também precisa ficar verde.
    Não há Docker na máquina de desenvolvimento, então esse check roda só
    no CI.
  - Se um passo for adicionado ou alterado nos comandos obrigatórios acima,
    atualize o `ci.yml` (e o `docs/ci.md`) para continuarem iguais.
  - Ao mexer no `package.json`, commite o `package-lock.json` junto: o `npm ci`
    falha se os dois estiverem dessincronizados.
- Fora do fluxo acima (branch → PR ao fim da atividade), faça commit ou push
  só quando o usuário pedir.
- Nunca versione `node_modules/` ou `dist/` (já estão no `.gitignore`).

## Documentação

- `README.md`: visão geral, comandos e roadmap/status.
- `docs/`: guias de estudo, por exemplo `docs/fase-N.md`, explicando
  conceitos, arquivos criados, lições aprendidas e exercícios. Ao concluir uma
  etapa significativa, crie ou atualize o guia correspondente. Guias de temas
  transversais (que não são uma fase) usam o nome do tema, ex.: `docs/ci.md`.
- Arquivos JSON (`package.json`) não aceitam comentários. Explique-os em `docs/`.
