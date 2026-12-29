# CI com GitHub Actions (guia de estudo)

Este guia explica a pipeline automática do projeto: o que é, como ler o arquivo
[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) e o que fazer quando
ela falha.

---

## 1. O que é CI

**CI** (*Continuous Integration*, Integração Contínua) é a prática de verificar
**automaticamente** cada mudança proposta no código, num ambiente limpo e
padronizado, antes de ela entrar no branch principal.

No GitHub, quem faz isso é o **GitHub Actions**. Você descreve a pipeline num
arquivo YAML dentro de `.github/workflows/`, e o GitHub:

1. percebe um evento (um push, uma Pull Request aberta...);
2. liga uma máquina virtual nova (o **runner**);
3. executa os passos que você descreveu;
4. publica o resultado (✅ ou ❌) na aba **Checks** da PR e na aba **Actions**
   do repositório.

### Analogia com verificação de hardware

É a **regressão automática** de um projeto de ASIC: a cada mudança no RTL, a
farm roda lint e testbenches e manda o relatório. Ninguém precisa lembrar de
rodar à mão, e o resultado não depende da máquina de quem fez a mudança.

| GitHub Actions | Verificação de ASIC |
|---|---|
| Workflow (`ci.yml`) | Script de regressão |
| Evento (`on:`) | Gatilho da regressão (commit, nightly) |
| Job | Uma rodada da regressão numa máquina |
| Step | Etapa do fluxo (compilar, lint, simular) |
| Runner (VM limpa) | Máquina da farm, com ambiente padronizado |
| ✅/❌ na aba Checks | Relatório pass/fail |
| Proteção de branch exigindo o check | Não fazer tape-out com teste falhando |

---

## 2. Arquivo criado

```
.github/
  workflows/
    ci.yml     # o workflow: quando rodar e o que rodar
    banco.yml  # workflow do banco (Supabase): ver a seção 8
    deploy-banco.yml  # aplica as migrations na produção: ver a seção 8
```

O nome `ci.yml` é escolha nossa; o que importa é estar em `.github/workflows/`.
O GitHub executa **todo** `.yml` dessa pasta.

---

## 3. Lendo o `ci.yml` por partes

O arquivo tem comentários linha a linha. Aqui está o resumo das seções.

### `name`

```yaml
name: CI
```

Nome exibido na aba Actions e na lista de checks.

### `on`: quando rodar

```yaml
on:
  pull_request:
    branches: [main]
  push:
    branches: [main]
  workflow_dispatch:
```

- `pull_request` para a `main`: roda quando a PR é aberta e **a cada novo push**
  no branch dela. É isso que preenche a aba Checks.
- `push` na `main`: roda depois do merge, para confirmar que a `main` continua
  saudável.
- `workflow_dispatch`: adiciona um botão "Run workflow" na aba Actions, para
  rodar à mão.

Note que um push num branch **sem** PR não dispara o CI. Isso é proposital:
o momento de verificar é quando a mudança é proposta para a `main`.

### `permissions`

```yaml
permissions:
  contents: read
```

Cada execução recebe um token de acesso ao repositório. Aqui ele só pode
**ler**. Se uma dependência maliciosa rodar durante o `npm ci`, ela não consegue
alterar o repositório. É o princípio do **menor privilégio**.

### `concurrency`

```yaml
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true
```

Se você fizer dois pushes seguidos no mesmo branch, a execução do primeiro é
cancelada: só interessa o resultado do código mais novo. O `${{ ... }}` é uma
**expressão**: o GitHub substitui pelo valor (nome do workflow e do branch).

### `jobs`: o que rodar

```yaml
jobs:
  verificar:
    name: Lint, testes e build
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps: ...
```

Um único job, numa máquina Ubuntu nova. Os **steps** rodam em ordem; se um
falha, os seguintes não rodam e o check fica ❌.

Há dois tipos de step:

- `uses:` chama uma **action** pronta (um "módulo" reutilizável publicado por
  alguém). `actions/checkout@v7` baixa o código; `actions/setup-node@v7` instala
  o Node. O `@v7` fixa a versão major, como fixar a versão de um VIP.
- `run:` executa um comando de shell, igual ao seu terminal.

| Step | O que faz | Por quê |
|---|---|---|
| Baixar o código | `actions/checkout` | A VM nasce vazia |
| Instalar Node.js | `actions/setup-node`, lendo `.nvmrc` | Mesma versão do Node que você usa localmente |
| Instalar dependências | `npm ci` | Instalação exata do `package-lock.json` |
| Lint | `npm run lint` | Mais rápido; falha cedo |
| Formatação | `npm run format:check` | Prettier, sem corrigir ([guia](qualidade.md)) |
| Testes | `npm run test:run` | Vitest uma vez (sem watch) |
| Build | `npm run build` | Inclui `tsc -b`, então cobre o typecheck |

### `npm ci` × `npm install`

| | `npm install` | `npm ci` |
|---|---|---|
| Uso típico | No dia a dia, ao adicionar pacotes | Em CI |
| `package-lock.json` | Pode **alterar** | Só **lê**; falha se estiver dessincronizado |
| `node_modules/` existente | Reaproveita | Apaga e instala do zero |

Ou seja, o `npm ci` é reprodutível. Se você esquecer de commitar o
`package-lock.json` depois de adicionar uma biblioteca, o CI acusa.

---

## 4. Usando no dia a dia

1. Crie o branch e trabalhe normalmente (fluxo do `AGENTS.md`).
2. Rode localmente `npm run test:run`, `npm run lint`, `npm run format:check` e
   `npm run build` (os hooks do git já rodam parte disso: [guia](qualidade.md)). O CI
   **não substitui** isso: ele é a segunda barreira, não a primeira. Achar o
   erro localmente é mais rápido do que esperar a VM.
3. Abra a PR. Na aba **Checks** (ou no rodapé da PR) aparece
   "CI / Lint, testes e build" com um círculo amarelo (rodando), ✅ ou ❌.
4. No terminal, dá para acompanhar com:

   ```bash
   gh pr checks          # status dos checks da PR do branch atual
   gh pr checks --watch  # fica esperando até terminar
   gh run list           # últimas execuções de workflows
   gh run view --log-failed   # mostra só o log dos passos que falharam
   ```

### Quando o check falha

1. Clique em "Details" no check (ou use `gh run view --log-failed`).
2. Veja qual step ficou vermelho e leia o log dele, como você leria o log de uma
   simulação que falhou.
3. Reproduza localmente com o mesmo comando (`npm run lint`, etc.).
4. Corrija, faça commit e push no mesmo branch. O CI roda de novo sozinho.

Causas comuns de "passa na minha máquina, falha no CI":

- `package-lock.json` não commitado ou desatualizado (o `npm ci` falha);
- arquivo novo esquecido no `git add` (localmente ele existe, no CI não);
- diferença de maiúsculas/minúsculas em `import` (o Linux do runner diferencia
  `Receita.tsx` de `receita.tsx`; alguns sistemas de arquivos não);
- versão do Node diferente (por isso o workflow lê o `.nvmrc`).

---

## 5. Próximo passo opcional: exigir o check antes do merge

Por enquanto o CI só **informa**. Dá para fazer o GitHub **bloquear** o botão de
merge enquanto o check não estiver ✅: em *Settings → Branches* (ou *Rules →
Rulesets*), crie uma regra para a `main` com "Require status checks to pass" e
selecione "Lint, testes e build". Isso é configuração do repositório no site,
não um arquivo do código.

---

## 6. Custo

Em repositórios **públicos**, os runners padrão do GitHub são gratuitos. Em
repositórios privados, há uma cota mensal gratuita de minutos (bem acima do que
este projeto usa: cada execução leva cerca de 1 minuto).

---

## 7. Exercícios

1. Abra a aba **Actions** do repositório no GitHub e encontre a execução desta
   PR. Expanda cada step e veja o log.
2. Num branch de teste, quebre um teste de propósito (troque um valor num
   `expect`), abra uma PR em rascunho (`gh pr create --draft`) e veja o check
   ficar ❌. Depois feche a PR sem merge.
3. Use o botão "Run workflow" (`workflow_dispatch`) para rodar o CI na `main`
   à mão.
4. Pesquise o que é uma `matrix` no GitHub Actions e pense: em que situação
   faria sentido testar em várias versões do Node? (Dica: num app como este,
   que tem uma versão fixa em `.nvmrc`, provavelmente não faz.)

---

## 8. Outro workflow: o banco (`banco.yml`)

Desde a Fase 6 (PR 6.5a) existe um segundo workflow,
[`banco.yml`](../.github/workflows/banco.yml). Ele sobe um Supabase local
(Docker) na VM do GitHub, aplica as migrations de `supabase/migrations/` e
roda os testes de `supabase/tests/`. Aparece na PR como
**"Banco / Migrations e RLS (Supabase local)"**.

Diferenças em relação ao `ci.yml`:

- Só roda quando a PR mexe em `supabase/**` ou no próprio `banco.yml`
  (filtro `paths`). Numa PR que só muda telas, ele nem aparece.
- Leva mais tempo (baixa as imagens Docker do Supabase).
- Não tem equivalente obrigatório na sua máquina: sem Docker, o CI é o
  único lugar onde ele roda. Com Docker: `npx supabase start` e
  `npm run test:db`.

Se for exigir checks antes do merge (seção 5), **não** marque este como
obrigatório: como ele não roda em toda PR, o GitHub ficaria esperando para
sempre por um check que nunca começa.

Explicação completa: [`fase-6.md`, PR 6.5a](fase-6.md).

O terceiro, [`deploy-banco.yml`](../.github/workflows/deploy-banco.yml), não
testa nada: roda só depois do merge na `main` e aplica as migrations no
Supabase de produção. Guia: [`fase-6.md`, PR 6.5b](fase-6.md).

---

## Referências

- Entendendo o GitHub Actions: https://docs.github.com/pt/actions/about-github-actions/understanding-github-actions
- Sintaxe de workflow: https://docs.github.com/pt/actions/writing-workflows/workflow-syntax-for-github-actions
- Build e testes de Node.js: https://docs.github.com/pt/actions/use-cases-and-examples/building-and-testing/building-and-testing-nodejs
- Permissões do token automático: https://docs.github.com/pt/actions/security-for-github-actions/security-guides/automatic-token-authentication
- Controle de concorrência: https://docs.github.com/pt/actions/writing-workflows/choosing-what-your-workflow-does/control-the-concurrency-of-workflows-and-jobs
- `npm ci`: https://docs.npmjs.com/cli/commands/npm-ci
- Action `actions/setup-node`: https://github.com/actions/setup-node
- `gh pr checks`: https://cli.github.com/manual/gh_pr_checks
- Branches protegidos: https://docs.github.com/pt/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches
