# Sincronização na nuvem por usuário (planejamento)

> **Status: em andamento (Fase 6).** Este documento registra a direção, as
> opções avaliadas e as decisões. O passo a passo do que já foi feito, PR a
> PR, está no guia de estudo [`fase-6.md`](fase-6.md), e o que ainda falta
> decidir está nas [decisões pendentes](fase-6.md#decisões-pendentes).

---

## 1. O problema

Hoje cada aparelho tem seu próprio banco (IndexedDB, via Dexie). Se o usuário
troca de celular ou usa o app no computador e no celular, os dados não vão
junto. A ideia é que cada usuário tenha **seus dados salvos na nuvem**,
separados dos dados dos outros usuários, sem perder o funcionamento offline.

Isso pede duas peças:

1. **Autenticação**: saber *quem* é o usuário (login).
2. **Sincronização**: manter o banco local e a cópia na nuvem coerentes.

### Analogia com hardware

O IndexedDB é um **cache local** e o servidor é a **memória principal**. O
difícil não é guardar os dados, é a **coerência**: o usuário pode editar
offline em dois aparelhos, e depois as duas cópias precisam ser reconciliadas.
É o mesmo tipo de problema de um protocolo de coerência de cache, só que com
latências de horas em vez de ciclos.

---

## 2. Opções avaliadas (planos gratuitos)

| Serviço | Pontos fortes | Pontos fracos |
|---|---|---|
| **Supabase** (escolhido) | Postgres (SQL de verdade), autenticação pronta, Row Level Security, MCP oficial | A sincronização com o Dexie é escrita por nós. Projetos grátis pausam após ~1 semana sem uso |
| Dexie Cloud | Integração direta com o Dexie que já usamos, sync e conflitos resolvidos | Esconde quase tudo (aprende-se pouco), plano grátis pequeno, sem MCP |
| Firebase (Firestore) | Offline e sync embutidos, MCP oficial | NoSQL, substituiria o Dexie ou duplicaria o banco local |
| Cloudflare Workers + D1 | Plano grátis generoso, MCP oficial | Autenticação por nossa conta |
| PocketBase (servidor próprio) | Simples, um binário só | Administrar servidor (backup, HTTPS, atualizações) |

Os limites dos planos gratuitos mudam com frequência. Confira a página de
preços antes de começar: <https://supabase.com/pricing>.

### Por que o Supabase

- O projeto é de **estudo**: o Supabase ensina SQL, autenticação, segurança
  no banco e sincronização, em vez de esconder tudo.
- **Row Level Security (RLS)**: regras no próprio Postgres do tipo "cada
  usuário só enxerga as linhas em que `user_id = auth.uid()`". O isolamento
  fica garantido pelo banco, não pelo código do app. É como garantir o
  isolamento por hardware em vez de confiar no software.
- Tem **servidor MCP oficial**, que funciona com o Orca (seção 4).

---

## 3. Esboço da arquitetura

```
 Aparelho (offline-first)                  Nuvem (Supabase)
┌────────────────────────────┐            ┌──────────────────────────┐
│ UI (React)                 │            │ Auth (login por e-mail)  │
│   ↕                        │   sync     │ Postgres                 │
│ db/ (Dexie / IndexedDB) ◄──┼────────────┼─► tabelas com user_id    │
│   ↕                        │  (quando   │   + Row Level Security   │
│ domain/ (funções puras)    │  online)   │                          │
└────────────────────────────┘            └──────────────────────────┘
```

Princípios que continuam valendo:

- **O app continua funcionando offline.** O Dexie segue como fonte local, e a
  nuvem é uma cópia sincronizada quando há conexão.
- **O `domain/` não muda.** A sincronização é um detalhe de `db/` (por
  exemplo, um módulo `db/sync.ts`), e o `domain/` não conhece a nuvem.
- **Login é opcional.** Quem não fizer login continua usando o app só local.
  Feito na PR 6.3, com código de 6 dígitos por e-mail (sem senha e sem
  link mágico, que num PWA instalado abriria fora do app).

Decisões da fase:

- ✅ **Ids gerados no cliente** (UUID, `crypto.randomUUID()`) em vez de
  autoincremento, para não haver colisão. Feito na PR 6.1.
- ✅ **Campo `atualizadoEm`** em ingredientes, itens da despensa e receitas,
  para a estratégia "a última escrita vence". Feito na PR 6.1. As ligações
  receita ↔ ingrediente não têm carimbo próprio: viajam junto com a receita.
- ✅ **Exclusões**: registradas numa tabela separada de "lápides"
  (`exclusoes`), no aparelho e na nuvem. O *soft delete* foi descartado
  porque conflita com os índices únicos (`&ingredienteId`,
  `&nomeNormalizado`). PR 6.4.
- ✅ **Ingrediente duplicado entre aparelhos**: "tomate" criado offline
  nos dois aparelhos, com UUIDs diferentes, é fundido no de menor id, e as
  referências são reapontadas. PR 6.4.
- ✅ **Sincronização por estado**: cada rodada baixa tudo do usuário,
  mescla com uma função pura (`domain/sincronizacao.ts`) e grava só as
  diferenças. O aparelho guarda o DONO dos dados: a primeira conta que
  entra os adota; se outra conta entrar num aparelho com dados, o app
  pergunta (substituir ou juntar) em vez de misturar. Ao sair, os dados
  ficam no aparelho e a sincronização para. PR 6.4.
- ✅ **Ingredientes por usuário**: todo ingrediente tem `user_id`, e a
  unicidade do nome normalizado vale por usuário. Ingredientes "do sistema"
  (compartilhados) ficaram de fora por ora. PR 6.2.
- ✅ **Schema e Row Level Security** em `supabase/migrations/`, com chaves
  estrangeiras compostas `(id, user_id)` e teste em `supabase/tests/`. PR 6.2.

Pré-requisito sugerido: o **backup em JSON** da Fase 5. Ele já resolve "troquei
de celular" sem servidor e obriga a definir um formato de exportação dos dados,
que ajuda na sincronização depois.

---

## 4. Supabase conectado ao Orca via MCP

### O que é MCP

O **MCP** (*Model Context Protocol*) é um padrão para dar a um agente de IA
ferramentas que operam um serviço externo. Com o servidor MCP do Supabase
configurado no Orca, os agentes (Claude Code, Codex) conseguem, por exemplo:

- listar e criar tabelas, e aplicar **migrations**;
- escrever e testar as políticas de **Row Level Security**;
- rodar SQL e consultar **logs**;
- **gerar os tipos TypeScript** a partir do esquema do banco, para que o
  código e o banco não divirjam.

Analogia: o MCP é como uma interface de debug (JTAG) do serviço. O agente
passa a enxergar e mexer no backend, em vez de só escrever código "às cegas".
E gerar os tipos a partir do banco equivale a gerar o pacote de registradores
a partir da especificação: uma fonte única da verdade.

### Como configurar (quando a fase começar)

1. Criar uma conta e um **projeto de desenvolvimento** no Supabase
   (<https://supabase.com/dashboard>). Não use o projeto de produção para isso.
2. Adicionar o servidor MCP do Supabase no Orca. O servidor é hospedado, em
   `https://mcp.supabase.com/mcp`, e o login é feito pelo navegador (OAuth).
   - Pela linha de comando, o Orca tem `orca mcp list` para conferir os
     servidores configurados. A inclusão é feita nas configurações do Orca.
   - Alternativa: no Claude Code, que roda dentro do Orca, usar
     `claude mcp add --transport http supabase "https://mcp.supabase.com/mcp?project_ref=<ref>&read_only=true"`.
3. Conferir com `orca mcp list` (ou `/mcp` dentro do Claude Code).

### Cuidados de segurança

- O servidor MCP age **com as suas credenciais**: o que o agente fizer, é
  como se você tivesse feito.
- Comece em **modo só leitura** (`read_only=true`) e restrito a **um único
  projeto** (`project_ref=<ref>`). Libere escrita só quando for necessário.
- Use sempre um projeto de **desenvolvimento**, nunca o banco com dados reais
  de usuários.
- Revise as migrations que o agente propuser antes de aplicar, como faria com
  qualquer mudança de RTL antes de mandar para a regressão.

---

## 5. Integração com o GitHub e hospedagem

### Duas metades de um app com nuvem

| Peça | O que é | Quem faz |
|---|---|---|
| **Hospedagem do frontend** | Servir o HTML/JS/CSS (pasta `dist/`) num endereço público | Vercel (ou Cloudflare Pages, Netlify, GitHub Pages) |
| **Backend de dados** | Login, banco de dados, regras de acesso por usuário | Supabase |

O **Vercel não substitui o Supabase**: ele publica o app, mas não guarda os
dados dos usuários. Na analogia de hardware, o Vercel distribui o *bitstream*
(o app compilado) e o Supabase é a memória externa onde cada usuário guarda
seus dados.

```
GitHub (main) ──push──► Vercel ──► app PWA no ar (URL pública)
      │                               │
      └──migrations──► Supabase ◄─────┘ login + dados por usuário
```

### Banco como código: migrations

Com o Supabase, o esquema do banco (tabelas, colunas, políticas de RLS) fica
em arquivos SQL versionados no repositório, as **migrations**
(`supabase/migrations/<data>_<nome>.sql`), criadas com a linha de comando do
Supabase (`supabase migration new <nome>`). Cada migration é um passo de
mudança aplicado em ordem.

Assim o banco evolui como o RTL: toda mudança passa por PR, revisão e CI, e
ninguém altera a produção "na mão" pelo painel.

### ✅ Opção escolhida (por ora): GitHub Actions + linha de comando do Supabase

Um workflow do GitHub Actions aplica as migrations no banco de produção a
cada push no `main`. É **grátis** (usa os minutos gratuitos do Actions e o
plano Free do Supabase) e segue o mesmo modelo do `ci.yml` que já usamos.

Esboço do workflow (ilustrativo, ainda não criado no repositório; as versões
das actions estão desatualizadas e serão revistas na 6.5b, que usará as
mesmas do `banco.yml`):

```yaml
# .github/workflows/supabase-deploy.yml
name: Deploy do banco (Supabase)

on:
  push:
    branches: [main]          # só o main mexe na produção
    paths:
      - 'supabase/migrations/**'   # só roda se alguma migration mudou

jobs:
  deploy:
    runs-on: ubuntu-latest
    env:
      # Segredos ficam em Settings → Secrets and variables → Actions,
      # nunca no código.
      SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
      SUPABASE_DB_PASSWORD: ${{ secrets.SUPABASE_DB_PASSWORD }}
      SUPABASE_PROJECT_ID: ${{ secrets.SUPABASE_PROJECT_ID }}
    steps:
      - uses: actions/checkout@v4
      - uses: supabase/setup-cli@v1      # instala a linha de comando do Supabase
        with:
          version: latest
      - run: supabase link --project-ref "$SUPABASE_PROJECT_ID"
      - run: supabase db push            # aplica as migrations pendentes
```

Como fica o fluxo:

1. No branch da feature: `supabase migration new <nome>`, escrever o SQL e
   aplicar no **projeto de desenvolvimento** do Supabase, na nuvem.

   > **Decisão (Fase 6): sem Docker.** O plano original era testar com
   > `supabase start`, que sobe um Supabase inteiro localmente, mas isso
   > exige Docker, e a máquina de desenvolvimento (Steam Deck/SteamOS) não o
   > tem. O plano Free permite 2 projetos ativos: um `dev` (para testes, no
   > lugar do Docker) e um `prod` (que só recebe migrations pelo GitHub
   > Actions, depois do merge). Analogia: em vez de um simulador local, uma
   > placa de desenvolvimento dedicada.
   >
   > Os testes automáticos, porém, podem usar Docker: as máquinas do GitHub
   > Actions o têm. A PR 6.5a vai subir um Supabase local **no CI**
   > (`supabase start`), aplicar as migrations e rodar `supabase/tests/`.
   > Confirmado na prática: ver o workflow `banco.yml` e o guia da PR 6.5a
   > em [`fase-6.md`](fase-6.md).
2. Abrir a PR: o `ci.yml` roda lint, testes e build, como hoje.
3. Merge no `main`: o workflow acima aplica a migration na produção.

Limitação em relação à opção paga: **não há banco de preview por PR**. As
migrations são testadas no projeto `dev` antes do merge.

### 🔍 A avaliar: integração oficial com o GitHub (Supabase Branching)

> Pendência H em [`fase-6.md`](fase-6.md#decisões-pendentes). Recomendação
> atual: não adotar por ora, porque o CI do banco (6.5a) já testa as
> migrations de graça.

O Supabase conecta direto ao repositório do GitHub, sem workflow escrito por
nós:

- merge no `main` → aplica as migrations na produção automaticamente;
- cada PR → cria um **banco de preview** temporário (um "branch" do banco),
  com as migrations da PR aplicadas, que some quando a PR fecha;
- combinado com o preview do Vercel, cada PR teria **app + banco** próprios
  para testar.

**Custo (a confirmar antes de decidir):** quando este guia foi escrito, o
Branching exigia um **plano pago** (Pro, na faixa de US$ 25/mês por
organização), e cada banco de preview era cobrado **por hora de uso** de
computação, enquanto existisse. Para um projeto pessoal com poucas PRs, o
custo extra dos previews tende a ser pequeno, mas o plano Pro em si é o custo
fixo principal.

Pontos para avaliar:

- [ ] Preço atual do plano Pro e da hora de um branch de preview
      (<https://supabase.com/pricing>).
- [ ] Se o Branching ainda exige plano pago ou passou a ter cota grátis.
- [ ] Quantas PRs com mudança de banco esperamos por mês (custo variável).
- [ ] Se o banco de preview por PR compensa, comparado a testar com o
      Supabase local em Docker (grátis).
- [ ] Se o banco de preview pode receber dados de teste (*seed*,
      `supabase/seed.sql`), para a PR já abrir com receitas de exemplo.

Migrar da opção escolhida para esta é simples, porque as duas usam a mesma
pasta `supabase/migrations/`. Basta ligar a integração e remover o workflow.

### Hospedagem do app: Vercel

Independente do banco, o app pode ser publicado no **Vercel**, conectado ao
GitHub:

- push no `main` → publica em produção;
- cada PR → recebe uma URL de preview (dá para testar no celular antes do
  merge);
- reconhece o Vite sozinho (`npm run build`, pasta `dist/`), e o PWA funciona;
- tem integração com o Supabase no Marketplace, que preenche as variáveis de
  ambiente (URL e chave pública do projeto).

O plano grátis (Hobby) é para projetos pessoais e **não comerciais**.

> **Nota sobre "uso comercial":** o que conta é se alguém ganha dinheiro com
> o app (cobrança, anúncios, venda de produtos, uso por uma empresa), e não o
> número de pessoas. Usar o Boteco Tringo em casa, com a família e com
> parentes em outras casas, de graça, é **uso pessoal** e cabe no plano
> Hobby. Se um dia houver anúncios ou cobrança, aí é preciso o plano pago
> (Pro) ou trocar para uma alternativa sem essa restrição, como a Cloudflare
> Pages. O plano Free do Supabase não restringe a finalidade, só os recursos.
> Os termos mudam: confira em
> <https://vercel.com/docs/limits/fair-use-guidelines> antes de publicar.

Alternativas grátis: Cloudflare Pages, Netlify ou GitHub Pages (este sem
preview por PR).

Isso pode ser feito **antes** da sincronização: hospedar o app não muda a
arquitetura local-first, e já permite instalar o PWA no celular.

---

## 6. Referências

- Supabase, documentação geral: <https://supabase.com/docs>
- Supabase + MCP: <https://supabase.com/docs/guides/getting-started/mcp>
- Row Level Security: <https://supabase.com/docs/guides/database/postgres/row-level-security>
- Supabase Auth: <https://supabase.com/docs/guides/auth>
- Gerar tipos TypeScript: <https://supabase.com/docs/guides/api/rest/generating-types>
- O que é MCP: <https://modelcontextprotocol.io/introduction>
- Supabase CLI: <https://supabase.com/docs/guides/local-development/cli/getting-started>
- Migrations no Supabase: <https://supabase.com/docs/guides/deployment/database-migrations>
- Deploy com GitHub Actions: <https://supabase.com/docs/guides/deployment/managing-environments>
- Supabase Branching: <https://supabase.com/docs/guides/deployment/branching>
- Segredos no GitHub Actions: <https://docs.github.com/pt/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions>
- Vercel + Git: <https://vercel.com/docs/git>
- Vercel + Vite: <https://vercel.com/docs/frameworks/frontend/vite>
- Dexie Cloud (alternativa): <https://dexie.org/cloud/>
- `crypto.randomUUID()` (MDN): <https://developer.mozilla.org/pt-BR/docs/Web/API/Crypto/randomUUID>
