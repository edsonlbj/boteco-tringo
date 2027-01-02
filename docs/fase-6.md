# Fase 6: Sincronização na nuvem (guia de estudo)

A Fase 6 leva os dados do usuário para a nuvem (Supabase), mantendo o app
funcionando offline. O planejamento e as opções avaliadas estão em
[`sync-nuvem.md`](sync-nuvem.md). A fase é dividida em PRs pequenas, listadas na ordem
em que são feitas:

| PR | Conteúdo | Status |
|---|---|---|
| **6.1** | Ids em UUID + `atualizadoEm` (banco local, sem nuvem) | ✅ |
| **6.2** | Schema SQL + Row Level Security no Supabase | ✅ |
| **6.3** | Login opcional (código de 6 dígitos por e-mail) | ✅ |
| **6.5a** | CI: aplicar as migrations e rodar `supabase/tests/` num Supabase local | ✅ |
| **6.4** | `db/sync.ts`: enviar e receber dados | ✅ |
| **6.5b** | GitHub Actions aplicando as migrations na produção | ✅ |

**A produção está ligada desde 26/12/2026**: login por código e
sincronização entre aparelhos testados no app publicado.

**Por que a 6.5 foi dividida e adiantada.** O plano original deixava todo
o GitHub Actions do banco para o fim. Durante a 6.2, o teste de RLS
(`supabase/tests/rls.test.sql`) teve de ser rodado à mão no SQL Editor. A
6.3 (login) não mexe no schema, mas a 6.4 mexe (registro de exclusões).
Então a parte de **testes** do CI (6.5a) vem antes da 6.4, e a parte de
**deploy** na produção (6.5b) fica por último, quando tudo já estiver
verificado. Na analogia de verificação: primeiro se monta o testbench
automatizado, depois se mexe no RTL.

Com a 6.5a pronta, a antiga regra ("rodar o `rls.test.sql` à mão no SQL
Editor antes do merge") foi trocada por um check automático: toda PR que
mexe em `supabase/` ganha o check **"Banco / Migrations e RLS (Supabase
local)"**, e ele precisa estar ✅ antes do merge.

## Decisões pendentes

O que ainda precisa ser decidido pelo dono do projeto, num lugar só. Cada
item tem o contexto, as opções e uma recomendação. Quando uma decisão for
tomada, marque-a como ✅ aqui, com a data e a escolha, e leve a consequência
para o guia da PR correspondente. (Agentes: não decidam estes itens
sozinhos; veja o `AGENTS.md`.)

Registrado em 26/12/2026; atualizado no mesmo dia, com a produção ligada.

| # | Decisão | Urgência | Bloqueia |
|---|---|---|---|
| A | Para qual projeto Supabase o app publicado aponta | ✅ decidida | — |
| B | Ordem entre a 6.5b e o merge da 6.4 | ✅ resolvida | — |
| C | Servidor de e-mail (SMTP) para produção | ✅ Brevo, por ora | — |
| D | Comprar um domínio | 🟢 baixa | troca do Brevo pelo Resend |
| E | Projeto gratuito do Supabase pausa sem uso (ideia: cron) | 🟡 média | confiabilidade em produção |
| F | Confirmar as decisões de produto da 6.4 | ✅ confirmadas | — |
| G | Corrida entre dois aparelhos sincronizando juntos | 🟢 baixa | — |
| H | Supabase Branching (banco de preview por PR) | 🟢 baixa | — |
| I | Tamanho do pacote do app (aviso de 500 kB) | 🟢 baixa | — |

### A. Para qual projeto Supabase o app publicado aponta

✅ **Decidido em 26/12/2026: dois projetos, dev e prod.** O atual
(`nsmbqexghenwruwrjagm`) continua sendo o dev; um projeto novo será a
produção, para um teste nunca atingir os dados reais.

O app publicado aponta para o prod (`cvtrahkuokkgdddsguqj`), conferido no
JavaScript publicado. O passo a passo está na PR 6.5b, seção 3.

**Não confunda:** o painel do Supabase mostra `main` / "Production" em
*todo* projeto (é o nome da branch principal dele). O que identifica o
projeto é o código no endereço: `supabase.com/dashboard/project/<código>`.

### B. Ordem entre a 6.5b e o merge da 6.4

✅ **Resolvido em 26/12/2026.** Com a sincronização desligada em produção
(A), a ordem deixou de importar, e a 6.4 entrou primeiro. O projeto prod
nasce vazio e recebe as migrations só pela 6.5b, sem nada colado à mão no
SQL Editor (o que deixaria o histórico de migrations incompleto).

### C. Servidor de e-mail (SMTP) para produção

✅ **Decidido em 26/12/2026: Brevo, por ora.** É grátis, não exige domínio
e já envia os códigos de login do projeto prod. Configuração: PR 6.3,
seção 5.1, opção C.

A escolha não é definitiva. Trocar por outra opção (Resend, Gmail) é só
mudar os campos de SMTP no painel do Supabase; o app e os modelos de e-mail
continuam iguais. **Quando reavaliar:** se os e-mails caírem no spam, se o
limite diário apertar ou se um domínio for comprado (D), o que abre caminho
para o Resend.

### D. Comprar um domínio

**Contexto.** Serve ao Resend (C) e a um endereço próprio para o app, no
lugar de `*.vercel.app`. Opções e preços: PR 6.3, seção 5.

**Recomendação.** Só se C mudar para o Resend, ou quando o app for usado por outras
pessoas.

### E. Projeto gratuito do Supabase pausa sem uso

**Contexto.** No plano Free, um projeto sem atividade por cerca de uma
semana é **pausado** (veja `sync-nuvem.md`, seção 2). Pausado, o login e a
sincronização falham até alguém reativá-lo no painel. O app continua
funcionando localmente, mas quem estiver logado vê erro. Nada disso estava
nos guias das PRs.

**Opções.** Aceitar (uso pessoal frequente mantém o projeto ativo); manter
o projeto ativo de propósito (por exemplo, um workflow agendado que faz uma
consulta simples); ou o plano pago. Confira a regra atual em
<https://supabase.com/pricing>.

**Ideia a avaliar (do dono do projeto, 26/12/2026): um cron job.** Uma
tarefa agendada acessa o projeto de tempos em tempos, para ele nunca ficar
"sem uso". Analogia: é o *kick* periódico num watchdog, que dispara se
ninguém der sinal de vida.

Onde o cron poderia rodar:

| Lugar | A favor | Contra |
|---|---|---|
| GitHub Actions (`on: schedule`) | já usamos; grátis; falha aparece na aba Actions | em repositório público, o GitHub desativa o agendamento após 60 dias sem atividade no repositório |
| Vercel Cron Jobs | já hospeda o app; não depende de commits | exige criar uma função no servidor, que o app hoje não tem |
| Serviço externo de cron | simples: só chama um endereço | mais uma conta para manter |

Um cron **dentro** do banco (`pg_cron`) é duvidoso: não é acesso externo e,
se o projeto pausar, ele para junto.

A verificar antes de implementar:

- [ ] A regra atual da pausa: quantos dias, e o que conta como atividade.
- [ ] Se os termos do plano Free aceitam manter o projeto ativo assim.
- [ ] Qual consulta basta. A chave pública sem login é recusada pela RLS e
      pelas permissões; talvez seja preciso uma função mínima no banco, que
      não exponha dados. **Não** usar a chave secreta só para isso.
- [ ] A frequência, com folga: por exemplo, 2 vezes por semana, para uma
      execução perdida não causar a pausa.
- [ ] Se vale incluir o projeto dev, que também pausa.
- [ ] Como saber que o cron parou de funcionar.

**Recomendação.** Aceitar por enquanto e avaliar o cron mais tarde,
começando pelo GitHub Actions, que não exige nenhum serviço novo.
Docs: <https://docs.github.com/pt/actions/writing-workflows/choosing-when-your-workflow-runs/events-that-trigger-workflows#schedule>
      <https://vercel.com/docs/cron-jobs>

### F. Confirmar as decisões de produto da 6.4

✅ **Confirmadas pelo dono do projeto em 26/12/2026.** Detalhes na PR 6.4,
seção 8. A do dono do aparelho (opção C) já tinha sido decidida antes.

- **Ao sair da conta**, os dados ficam no aparelho e a sincronização para.
- **Importar um backup** (recurso removido em 02/01/2027) não cria
  lápides; com a conta conectada, ele é
  juntado com a nuvem, e nada da nuvem é apagado.
- **Lápides na nuvem** ficam para sempre (poucos bytes cada).
- **Última escrita vence**, confiando no relógio dos aparelhos.

### G. Corrida entre dois aparelhos sincronizando juntos

**Contexto.** O envio para a nuvem é um *upsert* que não confere a versão.
Se dois aparelhos sincronizarem no mesmo instante, a gravação de um pode
sobrescrever a do outro. A rodada seguinte de cada aparelho quase sempre
corrige, mas uma edição pode se perder nessa janela de segundos. O
compare-and-swap da PR 6.4 protege só o lado do aparelho.

**Opções.** Aceitar (uso pessoal, uma pessoa por conta); ou fazer o envio
por uma função no banco (RPC) que só grava se o `atualizado_em` recebido for
mais novo que o guardado: um compare-and-swap também na nuvem.

**Recomendação.** Aceitar por enquanto; fazer a RPC se o app passar a ser
usado por várias pessoas na mesma conta.

### H. Supabase Branching (banco de preview por PR)

Avaliação em aberto em `sync-nuvem.md`, seção 5, com uma lista de pontos.
Exige plano pago. Com o CI do banco (6.5a), o ganho ficou menor.
**Recomendação:** não adotar por ora.

### I. Tamanho do pacote do app (aviso de 500 kB)

O build avisa "chunk maior que 500 kB" desde a 6.3: é o `supabase-js`
(veja a PR 6.3, seção 7). Dividir o pacote (carregar o Supabase só para
quem entra na conta) é possível, mas complica o código.
**Recomendação:** aceitar o aviso; reavaliar se o app ficar lento para
abrir no celular.

---

## PR 6.1: ids UUID e `atualizadoEm`

Esta PR não muda nada que o usuário veja. Ela prepara o banco local para a
sincronização. Na analogia de hardware, muda o "barramento de endereços" de
todo o app.

### 1. Arquivos

```
src/
  domain/
    ids.ts                 # NOVO: novoId() (UUID), agoraISO(), ehUuid()
    migracaoUuid.ts        # NOVO: converterDadosV1(), conversão número → UUID
    migracaoUuid.test.ts
    tipos.ts               # Id = string; tipo Registro { id, atualizadoEm }
    backup.ts              # formato versão 2; aceita e converte arquivos versão 1
    ingredientes.ts        # novoIngrediente() sem id/atualizadoEm
    receitas.ts            # RascunhoReceita sem id/atualizadoEm
  db/
    db.ts                  # versões 2 e 3 do schema (a migração)
    migracao.test.ts       # NOVO: simula o banco da Fase 5 sendo atualizado
    ingredientes.ts, despensa.ts, receitas.ts   # geram id e atualizadoEm ao gravar
```

### 2. Por que UUID?

Até a Fase 5, o banco dava os ids contando: 1, 2, 3... (`++id` no schema do
Dexie). Com sincronização, cada aparelho tem o seu banco, e todos criam
registros ao mesmo tempo, às vezes offline. Se o celular e o computador
contarem sozinhos, os dois criam um "ingrediente 5" diferente, e as duas
cópias colidem quando se encontram.

Um **UUID** é um número aleatório de 122 bits, escrito como texto
(`3f2b8c1e-9a4d-4f6e-8b1a-2c3d4e5f6a7b`). A chance de dois aparelhos
sortearem o mesmo valor é desprezível. Cada aparelho gera os seus ids
sozinho, sem combinar com ninguém: `crypto.randomUUID()`.

Analogia: é como trocar um contador de transações local (único só dentro de
um mestre) por um ID global `{mestre, número}`, para que transações de vários
mestres no mesmo barramento nunca se confundam.

### 3. `atualizadoEm`: o carimbo de tempo

Todo registro principal (ingrediente, item da despensa, receita) ganhou o
campo `atualizadoEm`, com o instante da última gravação em UTC
(`"2026-12-12T18:30:00.000Z"`). Na PR 6.4, quando o mesmo registro tiver sido
alterado em dois aparelhos, este campo decide quem vence ("a última escrita
vence").

Duas decisões de projeto:

- **O campo é obrigatório no tipo** (`Registro = { id; atualizadoEm }`).
  Assim o TypeScript recusa criar um registro sem carimbo. Mas atenção: num
  `update` parcial (`db.despensa.update(id, { validade })`) o compilador não
  tem como exigir o carimbo. Por isso há um teste em `despensa.test.ts`
  conferindo que `definirValidade` renova o `atualizadoEm`.
- **As ligações receita ↔ ingrediente não têm carimbo.** Elas pertencem à
  receita: toda vez que a lista de ingredientes muda, a receita inteira é
  regravada e ganha um `atualizadoEm` novo. Na sincronização, a receita viaja
  junto com a sua lista.

### 4. A lição principal: não dá para trocar a chave primária

A primeira ideia seria trocar `'++id, ...'` por `'id, ...'` no schema e
pronto. O Dexie recusa:

```
UpgradeError: Not yet support for changing primary key
```

A chave primária é a estrutura de endereçamento do armazenamento do
IndexedDB, e o banco não sabe reorganizá-la no lugar. A solução foi uma
migração em **duas versões** (veja `db/db.ts`):

```
versão 1 (Fase 5)         versão 2                         versão 3
┌──────────────┐   lê,    ┌───────────────────┐   recria   ┌──────────────┐
│ ingredientes │ converte │ migracaoUuid      │   tabelas  │ ingredientes │
│ despensa     │ ───────► │ (foto dos dados   │ ─────────► │ despensa     │
│ receitas     │ e apaga  │  já convertidos)  │  com chave │ receitas     │
│ ingr.Receita │          └───────────────────┘  nova e    │ ingr.Receita │
└──────────────┘                                 copia     └──────────────┘
```

Analogia: para trocar o esquema de endereçamento de uma memória, copia-se o
conteúdo para um buffer, reformata-se a memória e restaura-se do buffer.

Por que é seguro:

- As versões 2 e 3 rodam na **mesma transação** de atualização. Se algo
  falhar no meio, o banco continua inteiro na versão 1.
- O Dexie só apaga as tabelas marcadas com `null` **depois** que o `upgrade`
  daquela versão termina, então dá para ler os dados antigos dentro dele.
- Quem instala o app do zero não passa por isso: o Dexie cria direto as
  tabelas da versão 3.

### 5. Uma conversão, dois usos

Dados com ids numéricos podem aparecer em dois lugares: no banco de quem já
usava o app e em arquivos de backup feitos antes desta fase. A conversão é a
mesma, então ela mora em **uma** função pura,
`converterDadosV1(dados, gerarId, agora)`, chamada pelos dois:

- `db/db.ts`, no `upgrade` da versão 2;
- `domain/backup.ts`, ao importar um arquivo com `"versao": 1`.

O formato do backup passou para a **versão 2** (ids UUID + `atualizadoEm`).
Os arquivos antigos continuam sendo aceitos: são validados com as regras da
versão 1 e depois convertidos.

O gerador de ids e o instante entram como **parâmetros** para que os testes
usem valores previsíveis (`"id-1"`, `"id-2"`...), como um seed fixo numa
simulação.

### 6. Armadilha: `crypto.randomUUID()` exige contexto seguro

O navegador só oferece `crypto.randomUUID()` em páginas **HTTPS** ou em
**`localhost`**. Se você rodar `npm run dev -- --host` e abrir no celular
pelo IP da rede (`http://192.168.x.x:5173`), a página não é um contexto
seguro, a função não existe e o app quebra ao gravar qualquer coisa.

Para testar no celular, use o **preview da Vercel** da PR (HTTPS), ou
`npm run preview` no próprio computador.
Docs: <https://developer.mozilla.org/pt-BR/docs/Web/Security/Secure_Contexts>

### 7. Testes

- `domain/migracaoUuid.test.ts`: casos de borda da conversão (banco vazio,
  mesmo número em tabelas diferentes, órfãos descartados).
- `domain/backup.test.ts`: arquivos da versão 2 e conversão de arquivos da
  versão 1; recusa de id que não é UUID e de registro sem `atualizadoEm`.
- `db/migracao.test.ts`: cria um banco **como a Fase 5 o deixava** (schema
  da versão 1, ids 1, 2, 3...), abre o banco do app e confere que os dados
  sobreviveram com UUIDs e referências corretas. É um teste de
  compatibilidade com o "firmware" anterior.

**Injeção de falha.** Quando um teste de migração passa de primeira, vale
desconfiar: ele está mesmo exercitando a migração? Para conferir,
introduzimos de propósito um bug no conversor (o item da despensa passou a
apontar para um ingrediente inexistente) e o teste falhou, como devia. Depois
o bug foi desfeito. É o mesmo princípio de injetar erros no DUT para provar
que o checker os detecta.

### 8. O que ficou para a PR 6.4 (e por quê)

> ✅ **Resolvido na PR 6.4**: as exclusões viraram uma tabela separada de
> lápides. Veja [PR 6.4, seção 4](#4-lápides-em-vez-de-soft-delete).

O plano previa também *soft delete* (marcar `apagadoEm` em vez de apagar).
Isso ficou para a PR da sincronização, por dois motivos:

- **Ainda não há o que sincronizar.** Exclusões feitas antes do primeiro
  envio para a nuvem não precisam ser lembradas: a nuvem nunca viu aqueles
  registros.
- **Soft delete esbarra nos índices únicos.** Um item "apagado" que continua
  na tabela ainda ocupa o índice `&ingredienteId`: tirar o tomate da
  geladeira e colocá-lo de volta daria erro. A forma de registrar exclusões
  (campo no registro ou uma tabela separada de "lápides") será decidida junto
  com o desenho do envio e recebimento.

### 9. Antes de atualizar o app no seu celular

> A tela de backup foi removida em 02/01/2027; esta seção ficou como registro.

A migração foi testada com o IndexedDB falso (fake-indexeddb). Por
precaução, antes de abrir a versão nova do app no aparelho onde estão os seus
dados reais, **faça um backup** (tela 💾 Backup). Se algo der errado, o
backup da versão 1 pode ser importado na versão nova.

### 10. Exercícios

1. Abra o DevTools do navegador (Application → IndexedDB → boteco-tringo) e
   compare as chaves das tabelas antes e depois de atualizar o app.
2. Em `migracao.test.ts`, acrescente um ingrediente "órfão" no banco da
   Fase 5 (um item da despensa com `ingredienteId: 999`) e confira que a
   migração o descarta sem falhar.
3. Por que `converterDadosV1` gera os ids dos ingredientes **antes** de
   converter a despensa? O que aconteceria se a ordem fosse invertida?

### 11. Referências

- `crypto.randomUUID()`: <https://developer.mozilla.org/pt-BR/docs/Web/API/Crypto/randomUUID>
- Contextos seguros: <https://developer.mozilla.org/pt-BR/docs/Web/Security/Secure_Contexts>
- UUID (RFC 9562): <https://www.rfc-editor.org/rfc/rfc9562>
- Dexie, versões e upgrade: <https://dexie.org/docs/Version/Version.upgrade()>
- Dexie, sintaxe do schema: <https://dexie.org/docs/Version/Version.stores()>
- Tipos de interseção (`&`): <https://www.typescriptlang.org/docs/handbook/2/objects.html#intersection-types>
- Tipagem estrutural: <https://www.typescriptlang.org/docs/handbook/type-compatibility.html>
- `Array.prototype.flatMap`: <https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Array/flatMap>

---

## PR 6.2: schema SQL e Row Level Security no Supabase

Esta PR cria, no Postgres do Supabase, as tabelas que vão guardar a cópia na
nuvem dos dados de cada usuário. O app ainda não fala com a nuvem (isso é a
PR 6.4): por enquanto só existe o "lado de lá".

### 1. Arquivos

```
supabase/
  migrations/
    20261212204459_schema_inicial.sql      # NOVO: tabelas, índices, GRANT e RLS
    20261212204535_indice_fk_receita.sql   # NOVO: índice apontado pelo advisor
  tests/
    rls.test.sql                        # NOVO: teste do isolamento entre usuários
src/
  db/
    supabase.types.ts                   # NOVO: tipos TypeScript GERADOS do banco
```

### 2. Do Dexie para o Postgres

O banco do aparelho (IndexedDB) guarda objetos JavaScript soltos; o Postgres
tem colunas com tipo fixo. A tradução:

| App (TypeScript) | Nuvem (Postgres) | Por quê |
|---|---|---|
| `id: string` (UUID) | `uuid primary key`, **sem default** | o id nasce no aparelho (PR 6.1) e é o mesmo nos dois lados |
| `nomeNormalizado` | `nome_normalizado` | snake_case é o padrão do Postgres; a tradução fica no `sync.ts` |
| campo com `?` | coluna que aceita `NULL` | opcional = pode faltar |
| `basico?: boolean` | `boolean not null default false` | ausente no app = `false` |
| `sinonimos: string[]` | `text[]` | o Postgres tem arrays de verdade |
| `validade: "2026-12-31"` | `date` | um dia, sem hora nem fuso |
| `atualizadoEm` (ISO UTC) | `timestamptz` | um instante; vem do **aparelho** |
| `quantidade?: number` | `numeric` | decimal exato (0,5 kg) |
| índice `&nomeNormalizado` | `unique (user_id, nome_normalizado)` | único **por usuário** |
| — | `user_id uuid default auth.uid()` | o dono da linha (novo) |

Por que `atualizado_em` vem do aparelho e não do relógio do servidor? Ele
registra **quando o usuário editou**, não quando o dado chegou. Se o servidor
carimbasse a chegada, um celular que passou o dia offline "venceria" com
edições velhas só por ter sincronizado por último.

### 3. Row Level Security: duas camadas

No Supabase o navegador fala **direto** com o banco (pela API REST
PostgREST), sem um servidor nosso no meio. Então quem protege os dados é o
próprio Postgres, em duas camadas:

```
requisição ──► GRANT: este papel pode usar esta tabela/operação?  ──► RLS: quais LINHAS?
              (anon: nada; authenticated: select/insert/update/delete)   (user_id = auth.uid())
```

- **Papéis**: `anon` (sem login) e `authenticated` (com login). Sem login o
  app é só local, então `anon` não recebe acesso nenhum.
- **RLS ligada e sem política = ninguém vê nada** ("negar por padrão"). Cada
  política abre uma operação, só para as linhas do dono.
- `using (...)` filtra as linhas **existentes** que o usuário alcança;
  `with check (...)` valida a linha **nova ou alterada**. É o `with check`
  que impede gravar em nome de outro usuário ou "doar" uma linha trocando o
  `user_id`.
- `auth.uid()` lê o id do usuário do token de login (JWT) da requisição.
  Escrevemos `(select auth.uid())` para o Postgres calcular uma vez por
  consulta, e não uma vez por linha.

Analogia: o GRANT é a proteção por região de memória (MPU: "este mestre pode
acessar esta faixa?"), e a RLS é o filtro por transação ("este endereço
pertence a este mestre?"). A garantia fica no "hardware" (o banco), não no
"software" (o código do app, que roda no navegador e pode ser adulterado).

### 4. Chave estrangeira composta: o detalhe que a RLS não cobre

A RLS controla **quais linhas eu leio e gravo**, mas não o que as minhas
linhas **apontam**. Com uma chave estrangeira simples
(`ingrediente_id references ingredientes(id)`), o Beto poderia criar um item
na despensa dele apontando para o UUID de um ingrediente da Ana.

Por isso as referências usam o **par** `(ingrediente_id, user_id)`:

```sql
foreign key (ingrediente_id, user_id)
  references public.ingredientes (id, user_id)
```

O banco só aceita se existir um ingrediente com aquele id **e do mesmo
dono**. (O Postgres exige que o alvo de uma FK tenha uma restrição `unique`,
por isso as tabelas-pai ganharam `unique (id, user_id)`, mesmo sendo
redundante para a unicidade.)

Analogia: checar o par `{endereço, id do mestre}`, e não só o endereço.

### 5. Decisões desta PR

- **Ingredientes são todos por usuário.** A ideia de ingredientes "do
  sistema" (compartilhados) ficou de fora: o app não tem uma lista pronta e
  cada usuário cria os seus. Fica para depois, se houver necessidade.
- **A unicidade `(user_id, nome_normalizado)` detecta o "tomate duplicado"**:
  se o celular e o computador criarem "tomate" offline, com UUIDs
  diferentes, o segundo envio será recusado. A PR 6.4 trata a fusão.
- **Exclusões ficam para a PR 6.4**, numa migration nova. Uma migration
  aplicada nunca é editada: o banco evolui por passos, como as versões do
  Dexie em `db/db.ts`.
- **Validações de faixa** (porções ≥ 1 etc.) não foram para o banco: o
  formulário já as faz, e um `check` mais rígido que a importação de backup
  poderia travar a sincronização de dados antigos. Os tipos (`integer`,
  `date`, `uuid`) já barram lixo.

### 6. Como foi aplicado e testado (sem Docker)

1. **Aplicar.** A migration foi aplicada no projeto **dev** do Supabase pela
   ferramenta `apply_migration` do MCP (com a escrita liberada só para
   isso). Ela registra o passo no histórico do banco
   (`supabase_migrations.schema_migrations`) com a **data e hora da
   aplicação** como versão. Por isso o arquivo foi renomeado para a mesma
   versão (`20261212204459_...`): o histórico do banco e a pasta
   `supabase/migrations/` precisam bater, senão o `supabase db push` da
   PR 6.5 acharia que há migrations "desconhecidas".
2. **Lint do banco (advisors).** O Supabase tem checagens automáticas de
   segurança e desempenho. Segurança: nenhum alerta. Desempenho: apontou que
   a chave estrangeira `(receita_id, user_id)` de `ingredientes_receita` não
   tinha índice. A correção foi uma **segunda migration**
   (`..._indice_fk_receita.sql`), e não uma edição da primeira, que já
   estava aplicada: o banco evolui só para a frente. Os avisos restantes
   ("índice nunca usado") são esperados com as tabelas vazias.
3. **Tipos gerados.** Os tipos TypeScript foram gerados a partir do banco em
   `src/db/supabase.types.ts`. Esse arquivo não é editado à mão: depois de
   cada migration, gera-se de novo. Analogia: gerar o pacote de
   registradores a partir da especificação.
4. **Teste de RLS.** O `supabase/tests/rls.test.sql` cria dois usuários de
   mentira (Ana e Beto), finge estar logado como cada um e confere com
   `assert`:
   - a Ana lê e grava os próprios dados, e o `user_id` é preenchido sozinho;
   - o Beto não vê, não altera e não apaga nada da Ana;
   - o Beto não grava em nome da Ana nem aponta para um ingrediente dela;
   - a Ana não consegue "doar" uma receita ao Beto;
   - sem login (`anon`) não há acesso.

   Tudo roda dentro de `begin ... rollback`: nada fica gravado (o "reset do
   DUT" ao fim do teste). Como o script grava dados (mesmo que desfeitos
   depois), o MCP pede uma confirmação que o cliente não conseguiu mostrar;
   por isso ele é rodado **à mão no SQL Editor**: painel do Supabase →
   **SQL Editor** → cole o arquivo inteiro → **Run**. Sem erro = passou.

**Injeção de falha**: comente uma das políticas de `select` (ou troque
`= user_id` por `is not null`) num banco de testes e rode o teste de novo:
ele deve falhar apontando a assertion. Um teste de segurança que nunca
falhou não prova nada.

### 7. Exercícios

1. No SQL Editor, rode `select * from pg_policies where schemaname = 'public';`
   e leia as políticas criadas.
2. Por que o `insert` não tem `using`, e o `delete` não tem `with check`?
3. Remova (num banco de testes) o `user_id` da FK de `despensa`, deixando
   `foreign key (ingrediente_id) references ingredientes (id)`. Que parte do
   `rls.test.sql` passa a falhar? Que ataque isso permitiria?

### 8. Referências

- Row Level Security no Supabase: <https://supabase.com/docs/guides/database/postgres/row-level-security>
- `CREATE POLICY`: <https://www.postgresql.org/docs/current/sql-createpolicy.html>
- `GRANT`: <https://www.postgresql.org/docs/current/sql-grant.html>
- Chaves estrangeiras: <https://www.postgresql.org/docs/current/ddl-constraints.html#DDL-CONSTRAINTS-FK>
- Tipos de dados do Postgres: <https://www.postgresql.org/docs/current/datatype.html>
- Papéis do Supabase (anon, authenticated): <https://supabase.com/docs/guides/database/postgres/roles>
- Migrations: <https://supabase.com/docs/guides/deployment/database-migrations>
- Advisors (lint do banco): <https://supabase.com/docs/guides/database/database-advisors>
- Gerar tipos TypeScript: <https://supabase.com/docs/guides/api/rest/generating-types>
- Códigos de erro do Postgres: <https://www.postgresql.org/docs/current/errcodes-appendix.html>

---

## PR 6.3: login opcional por código de e-mail

O app ganha a tela **👤 Conta**. Ela serve só para o app saber **quem** é o
usuário: **nenhum dado vai para a nuvem ainda** (isso é a PR 6.4). Quem não
entrar continua usando o app só no aparelho, como antes.

### 1. Arquivos

```
.env.example                   modelo das variáveis do Supabase (versionado)
.env.local                     os valores reais (NÃO versionado: *.local)
src/
  env.d.ts                     tipos de import.meta.env.VITE_...
  domain/login.ts (+ teste)    validar e-mail/código, traduzir erros (puro)
  db/supabase.ts               o cliente Supabase, um só para o app
  db/auth.ts (+ teste)         enviarCodigo, confirmarCodigo, sair, observarSessao
  features/conta/
    useSessao.ts               hook: "quem está logado agora?"
    FormularioLogin.tsx        e-mail → código (máquina de 2 estados)
    TelaConta.tsx (+ teste)    a tela: não configurado / verificando / form / logado
vite.config.ts                 zera as variáveis do Supabase nos testes
```

Dependência nova: [`@supabase/supabase-js`](https://supabase.com/docs/reference/javascript/introduction),
a biblioteca oficial. Ela guarda a sessão, renova o token e, na PR 6.4,
vai ler e gravar as tabelas. Escrever isso à mão seria reimplementar um
protocolo de autenticação.

### 2. O fluxo

```
 App                                  Supabase Auth
  │ enviarCodigo(email) ───────────────►│ cria a conta, se for a 1ª vez
  │                                     │ manda o e-mail com o código
  │ confirmarCodigo(email, "123456") ──►│ confere
  │◄─────────────── sessão (JWT + refresh token)
  │ grava no localStorage; evento SIGNED_IN → a tela mostra a conta
```

- **JWT (token de acesso)**: um "crachá" assinado pelo Supabase, que diz
  "este é o usuário `abc-123`" e vale cerca de 1 hora. Toda requisição ao
  banco o leva junto, e é dele que o `auth.uid()` da RLS (PR 6.2) lê o id.
  Forjar um exigiria a chave de assinatura do servidor.
- **Refresh token**: troca um crachá vencido por um novo, sem pedir o
  código de novo. O `supabase-js` faz isso sozinho (`autoRefreshToken`).
- **Sem senha**: não existe "cadastrar" separado de "entrar". No primeiro
  código confirmado, a conta passa a existir.

Por que **código** e não **link mágico**: num PWA instalado, o link do
e-mail costuma abrir no navegador comum, e não no app. A sessão ficaria no
lugar errado. Com o código, o usuário continua dentro do app. Bônus: alguns
antivírus de e-mail "clicam" nos links para inspecioná-los e gastam o link
antes do usuário; o código não sofre com isso.

### 3. Camadas (a mesma divisão das outras telas)

| Camada | Arquivo | Sabe de Supabase? | Sabe de React? |
|---|---|---|---|
| Regras | `domain/login.ts` | não | não |
| "Driver" | `db/auth.ts` | **sim** (só ele) | não |
| Tela | `features/conta/*` | não | sim |

A tela só conhece funções em português (`enviarCodigo`, `sair`) e o nosso
tipo `Sessao { userId, email }`. Trocar de serviço de login mexeria só no
`db/auth.ts`, como trocar o driver de um periférico.

A biblioteca **não lança** erros: devolve `{ data, error }`, e o
adaptador confere `error` e o converte num `ErroDeLogin` com mensagem em
português (`mensagemDeErroDeLogin`). Analogia: ler o registrador de status
depois de cada operação.

### 4. Variáveis de ambiente e a chave "pública"

O endereço do projeto e a chave vêm de `import.meta.env.VITE_...`, que o
Vite preenche **no build** a partir dos arquivos `.env*`. Só variáveis com
prefixo `VITE_` chegam ao navegador (proteção contra vazar segredos).

A chave *publishable* (`sb_publishable_...`) vai dentro do JavaScript, que
qualquer um pode baixar. **Tudo bem**: ela só identifica o projeto. Sem um
JWT de login, o papel é `anon`, e a RLS da PR 6.2 não dá a ele acesso a
nada. A chave **secreta** (`sb_secret_...`/`service_role`) ignora a RLS e
**nunca** pode ir para o app.

Sem as variáveis (no CI, por exemplo), `supabase` fica `null` e a tela
Conta diz "login não configurado": o login é opcional até na configuração.

### 5. Configuração no painel do Supabase (uma vez por projeto)

Por padrão, o e-mail do Supabase traz um **link**, não um código. Para
mandar o código, o modelo do e-mail precisa ter a variável `{{ .Token }}`.

**Armadilha encontrada:** no plano grátis, o servidor de e-mail embutido do
Supabase **não deixa editar os modelos**. Ele existe só para testes, manda
poucos e-mails por hora e entrega apenas para endereços da equipe do
projeto. Para editar os modelos é preciso configurar um **SMTP próprio**.
Docs: <https://supabase.com/docs/guides/auth/auth-smtp>

> **O que é SMTP?** É o protocolo de envio de e-mail. "Configurar um SMTP
> próprio" = dizer ao Supabase "mande os e-mails por ESTE servidor, com
> ESTE usuário e senha". Analogia: trocar o periférico de saída mantendo a
> mesma interface padrão. O app não muda: só o painel do Supabase.

#### 5.1 Escolha um servidor SMTP

| Opção | Custo | Precisa de domínio? | Bom para |
|---|---|---|---|
| **A. Gmail** (senha de app) | grátis, ~500 e-mails/dia | não | desenvolvimento ✅ |
| **B. Resend** | grátis, 3.000/mês (100/dia) | sim, para enviar a qualquer pessoa | produção |
| C. Brevo | grátis, 300/dia | não (valida o seu e-mail remetente) | alternativa sem domínio |

Os limites dos planos grátis mudam: confira nos sites antes de escolher.

**A. Gmail (o mais rápido para começar)**

1. Ative a **verificação em duas etapas** na sua Conta Google (é
   pré-requisito para a senha de app).
2. Crie uma **senha de app** em <https://myaccount.google.com/apppasswords>
   (nome: "Supabase Boteco"). O Google mostra 16 letras **uma vez só**.
3. Painel do Supabase → **Authentication → Emails → SMTP Settings** →
   **Enable custom SMTP**:

   | Campo | Valor |
   |---|---|
   | Host | `smtp.gmail.com` |
   | Port | `465` |
   | Username | seu endereço Gmail |
   | Password | a senha de app (não a senha normal da conta) |
   | Sender email | o mesmo Gmail |
   | Sender name | `Boteco Tringo` |

Cuidados: a senha de app vai **só** no painel do Supabase, nunca em
`.env.local`, no código ou no git. Ela permite enviar e-mail pela sua conta;
se vazar, revogue-a na mesma página. E os e-mails saem do seu Gmail
pessoal: ótimo para desenvolver, ruim para um app usado por outras pessoas.
Docs: <https://support.google.com/accounts/answer/185833>

**B. Resend (o caminho para produção)**

O Resend é um serviço de envio de e-mail para desenvolvedores, com
integração pronta com o Supabase.

- **Sem domínio**, o Resend só deixa enviar do remetente de teste
  `onboarding@resend.dev` e **só para o e-mail da sua própria conta Resend**.
  Para desenvolver sozinho, isso já basta.
- **Com domínio** (ex.: `boteco-tringo.com.br`), você prova que é o dono
  cadastrando no DNS os registros que o Resend mostrar (TXT para SPF e DKIM,
  e um MX). A partir daí, envia para qualquer pessoa, de um endereço como
  `nao-responda@boteco-tringo.com.br`.

  Analogia: SPF e DKIM são a "assinatura" do remetente. O servidor que
  recebe o e-mail confere no DNS se quem enviou está autorizado a falar em
  nome daquele domínio. Sem isso, o e-mail cai no spam ou é recusado.

Passos:

1. Crie a conta em <https://resend.com> e, se tiver domínio, adicione-o em
   **Domains** e cadastre os registros DNS. A verificação leva de minutos a
   algumas horas.
2. Crie uma **API key** (permissão "Sending access").
3. Painel do Supabase → **SMTP Settings**:

   | Campo | Valor |
   |---|---|
   | Host | `smtp.resend.com` |
   | Port | `465` |
   | Username | `resend` (literalmente essa palavra) |
   | Password | a API key do Resend (`re_...`) |
   | Sender email | `onboarding@resend.dev` (sem domínio) ou `nao-responda@seu-dominio` |
   | Sender name | `Boteco Tringo` |

   Alternativa: no Resend, **Integrations → Supabase** preenche isso sozinho.

A API key segue a mesma regra da senha de app: só no painel, nunca no git.
Docs: <https://resend.com/docs/send-with-supabase-smtp>
      <https://resend.com/docs/dashboard/domains/introduction>

**C. Brevo (em uso na produção)**

1. Crie a conta em <https://www.brevo.com> e valide o seu e-mail como
   remetente, em **Senders**.
2. Em **SMTP & API → SMTP**, copie o **Login** e gere uma **chave SMTP**.
3. Painel do Supabase → **SMTP Settings**:

   | Campo | Valor |
   |---|---|
   | Host | `smtp-relay.brevo.com` |
   | Port | `587` |
   | Username | o **Login** mostrado pelo Brevo (pode não ser o seu e-mail) |
   | Password | a chave SMTP (não a senha da conta, nem uma *API key*) |
   | Sender email | o remetente validado no passo 1 |
   | Sender name | `Boteco Tringo` |

Se o e-mail não chegar, olhe o spam e os logs de envio do Brevo. A chave
segue a mesma regra das outras: só no painel, nunca no git.
Docs: <https://developers.brevo.com/docs/smtp-integration>

**Domínio: grátis ou barato?**

- **Grátis e confiável, praticamente não existe mais.** O Freenom (`.tk`,
  `.ml`...) fechou em 2023. Sobram subdomínios gratuitos (ex.: `eu.org`, com
  aprovação que leva semanas). Eles costumam ter má reputação nos filtros de
  spam, o que é justamente o que se quer evitar no e-mail de login.
- **Baratos** (valores aproximados de 2026, confira antes):

  | Onde | Domínio | Preço aprox./ano | Observação |
  |---|---|---|---|
  | [Registro.br](https://registro.br) | `.com.br` | ~R$ 40 | precisa de CPF; DNS grátis incluso ✅ |
  | [Cloudflare Registrar](https://www.cloudflare.com/products/registrar/) | `.com` | ~US$ 10 | preço de custo, sem margem; DNS grátis |
  | [Porkbun](https://porkbun.com) | `.com`, `.xyz`... | ~US$ 10 (`.com`) | `.xyz` sai barato no 1º ano, mas a **renovação** é bem mais cara e a reputação para e-mail é pior |

  Dica: desconfie de "R$ 5 no primeiro ano". Olhe sempre o preço da
  **renovação**, que é o que você vai pagar todo ano.

Um `.com.br` no Registro.br serve para as **duas** metades do app: o
endereço do site no Vercel (`boteco-tringo.com.br` no lugar de
`*.vercel.app`) e o remetente dos e-mails no Resend.
Docs: <https://vercel.com/docs/domains/add-a-domain>

#### 5.2 Edite os modelos de e-mail

Com o SMTP próprio ligado, a edição dos modelos é liberada:

1. Painel → **Authentication → Emails** (Templates).
2. No modelo **Magic Link** (usado por quem já tem conta), troque o corpo por
   algo como:
   ```html
   <h2>Seu código do Boteco Tringo</h2>
   <p>Digite este código no app: <strong>{{ .Token }}</strong></p>
   <p>Ele vale por pouco tempo. Se não foi você, ignore este e-mail.</p>
   ```
3. Faça o mesmo no modelo **Confirm signup** (usado no primeiro acesso,
   quando a conta é criada).
4. Em **Authentication → Sign In / Providers → Email**, confira se
   **Email OTP Length** está em **6**. (O app aceita de 6 a 10, mas o texto
   da tela fala em 6.)

Trocar de Gmail para Resend no futuro é só mudar o 5.1. Os modelos e o
código do app continuam iguais.

### 6. Como testar à mão

1. `cp .env.example .env.local` e preencha (painel → Project Settings → API
   Keys). Reinicie o `npm run dev`: o Vite só lê `.env*` ao iniciar.
2. Abra o menu **☰** → **Conta**, digite seu e-mail, **Enviar código**.
3. Digite o código do e-mail e **Entrar**. A tela mostra o e-mail da conta.
4. Recarregue a página: continua logado (sessão no localStorage).
5. Ferramentas do desenvolvedor (F12) → Application → Local Storage: veja a
   chave `sb-<ref>-auth-token`. Cole o `access_token` em <https://jwt.io>
   e procure o campo `sub`: é o seu `user_id`, o mesmo do `auth.uid()`.
6. **Sair**: volta ao formulário, e a geladeira e as receitas continuam lá.
7. No painel, **Authentication → Users** mostra o usuário criado.

### 7. Lições e armadilhas

- **`in` enxerga herança.** A primeira versão de `mensagemDeErroDeLogin`
  usava `erro.code in MENSAGENS_POR_CODIGO`. Mas `'toString' in {}` é
  `true`: todo objeto herda `toString`, `constructor`... Um código com esse
  nome devolveria uma função no lugar de um texto. O teste "não confunde
  propriedades herdadas" pegou o problema; a correção é `Object.hasOwn`.
- **Callback do `onAuthStateChange` não pode esperar o próprio `auth`.**
  Chamar `await supabase.auth...` dentro dele pode travar o cliente
  (deadlock). O nosso só repassa os dados.
- **Testes não tocam o servidor.** `vite.config.ts` zera as variáveis no
  Vitest, então um `.env.local` real nunca vaza para a regressão. Quem
  testa login usa `vi.mock` com dublês (o BFM no lugar do periférico).
- **Sair precisa de internet.** O `signOut` avisa o servidor para invalidar
  o refresh token; offline, a biblioteca devolve erro e **mantém** a sessão.
  A tela mostra "Sem conexão". Usamos `scope: 'local'` para sair só deste
  aparelho.
- **O pacote do app cresceu**: de ~356 kB para ~582 kB (~110 → ~168 kB com
  gzip), e o Vite avisa "chunk maior que 500 kB". É o `supabase-js`. Não
  dividimos o pacote agora porque, na PR 6.4, a sincronização vai precisar
  da biblioteca logo ao abrir o app. O aviso é um lembrete, não um erro.

### 8. O que ficou para a PR 6.4

> ✅ **Resolvido na PR 6.4**: veja [PR 6.4, seção 8](#8-decisões-de-produto)
> (dono dos dados do aparelho, o que acontece ao entrar e ao sair).

- O que fazer com os dados locais ao **sair** (manter? apagar?) e ao
  **entrar** num aparelho que já tem dados (juntar com os da nuvem?).
- Usar o `userId` da sessão para enviar e receber as tabelas.

### 9. Exercícios

1. Entre, abra o localStorage e decodifique o JWT em <https://jwt.io>. Que
   campos (`claims`) ele tem? Quando ele vence (`exp`)?
2. Com o app aberto, desligue a internet (F12 → Network → Offline) e tente
   **Enviar código** e **Sair**. Leia as mensagens e ache, no código, onde
   cada uma é escolhida.
3. Em `domain/login.ts`, troque `Object.hasOwn` de volta por `in` e rode os
   testes. Qual falha? (Injeção de falha: prove que o teste enxerga o bug.)
4. Acrescente uma mensagem para o código de erro `email_address_not_authorized`
   (lista em <https://supabase.com/docs/guides/auth/debugging/error-codes>),
   com teste.

### 10. Referências

- Login sem senha (OTP): <https://supabase.com/docs/guides/auth/auth-email-passwordless#with-otp>
- Modelos de e-mail: <https://supabase.com/docs/guides/auth/auth-email-templates>
- `signInWithOtp` / `verifyOtp`: <https://supabase.com/docs/reference/javascript/auth-signinwithotp>
- `onAuthStateChange`: <https://supabase.com/docs/reference/javascript/auth-onauthstatechange>
- Sessões e JWT: <https://supabase.com/docs/guides/auth/sessions>
- Chaves de API: <https://supabase.com/docs/guides/api/api-keys>
- Variáveis de ambiente no Vite: <https://vite.dev/guide/env-and-mode>
- O que é um JWT: <https://jwt.io/introduction>
- Hooks próprios: <https://react.dev/learn/reusing-logic-with-custom-hooks>
- `useEffect` e cleanup: <https://react.dev/reference/react/useEffect>
- Mocks de módulo no Vitest: <https://vitest.dev/guide/mocking.html#modules>
- `Object.hasOwn`: <https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Object/hasOwn>
- `inputmode` e `autocomplete="one-time-code"`: <https://developer.mozilla.org/pt-BR/docs/Web/HTML/Global_attributes/inputmode>

---

## PR 6.5a: CI do banco (migrations e RLS num Supabase local)

Até aqui, o teste de RLS rodava **à mão** no SQL Editor. Esta PR o
transforma numa **regressão automática**: a cada PR que mexe no banco, o
GitHub sobe um Supabase descartável, aplica as migrations do zero e roda os
testes. Nenhuma linha do app mudou.

### 1. Arquivos

```
.github/workflows/
  banco.yml            # NOVO: o workflow do banco (irmão do ci.yml)
supabase/
  config.jsonc         # NOVO: configuração do Supabase LOCAL (gerado por `supabase init`)
  .gitignore           # NOVO: estado local da CLI que não vai para o git
  tests/
    rodar.sh           # NOVO: roda cada *.test.sql com psql e para no 1º erro
    rls.test.sql       # só o cabeçalho mudou ("como rodar")
package.json           # script `test:db`
```

### 2. A ideia: simulador local, descartável

O Supabase não é um programa só: é um conjunto de serviços (Postgres, Auth,
API REST, Storage, painel...). A **CLI do Supabase** sabe subir todos eles
como contêineres **Docker** com um comando, `supabase start`, lendo o
`supabase/config.jsonc`. Ao subir, ela cria um banco vazio e aplica, em
ordem, todos os arquivos de `supabase/migrations/`.

A máquina de desenvolvimento (Steam Deck) não tem Docker, mas as máquinas
do GitHub Actions têm. Então o "simulador" roda lá:

| Verificação de ASIC | Aqui |
|---|---|
| Simulador (licença na farm) | Supabase local em Docker, na VM do GitHub |
| Elaborar o RTL do zero | Aplicar todas as migrations num banco vazio |
| Testbench dirigido | `supabase/tests/rls.test.sql` |
| `run_regression.sh` | `supabase/tests/rodar.sh` |
| Versão fixa do simulador | `version: 3.6.0` da CLI no workflow |
| Reset do DUT | Banco novo a cada execução + `rollback` no fim do teste |

Duas coisas são verificadas de graça só por subir o ambiente:

1. **As migrations aplicam sem erro, em ordem, num banco vazio.** Isso pega,
   por exemplo, uma migration que depende de algo criado numa migration
   posterior, ou um erro de digitação no SQL.
2. **A versão do Postgres é a da produção** (17, conferido com
   `select current_setting('server_version')` no projeto: 17.12).

Depois, o `rodar.sh` executa os testes.

**Tempo medido na primeira execução:** cerca de 1 minuto no total. Subir o
Supabase e aplicar as migrations levou ~50 s (a maior parte é baixar as
imagens Docker); o teste de RLS, menos de 1 s.

### 3. O workflow `banco.yml`, passo a passo

O arquivo é comentado linha a linha. Resumo:

| Step | O que faz |
|---|---|
| Baixar o código | `actions/checkout` |
| Instalar a CLI do Supabase | `supabase/setup-cli@v3`, versão fixa `3.6.0` |
| Subir o Supabase local... | `supabase start -x ...` (aplica as migrations) |
| Testes do banco (RLS) | `bash supabase/tests/rodar.sh` |
| Diagnóstico | Só se algo falhou (`if: failure()`): `supabase status` e `docker ps` |

Decisões:

- **Workflow separado, com filtro `paths`.** Ele só roda quando a PR mexe
  em `supabase/**` (ou no próprio `banco.yml`). Subir o Supabase leva mais
  tempo que o `ci.yml` inteiro, e não faz sentido gastar isso numa PR que
  só muda a tela. E o `ci.yml` continua espelhando exatamente os comandos
  obrigatórios do `AGENTS.md`.
- **`-x` (exclude) dos serviços inúteis para o teste.** Ficam só o Postgres
  e o `gotrue` (Supabase Auth). O Auth é mantido porque é ele que cria o
  esquema `auth`, com a tabela `auth.users` e a função `auth.uid()`, das
  quais as migrations e a RLS dependem.
- **`psql` em vez de `supabase test db`.** O `supabase test db` espera
  testes no formato **pgTAP** (saída "ok 1 / not ok 2", como o TAP de
  muitos frameworks). Nosso teste usa `assert` do PL/pgSQL, e é o mesmo
  arquivo que já rodava no SQL Editor. Migrar para pgTAP fica como
  exercício.

### 4. A armadilha do `ON_ERROR_STOP`

Por padrão, o `psql` **continua** depois de um erro e termina com código de
saída 0 ("sucesso"). Um `assert` falso imprimiria um `ERROR` no log, mas o
check ficaria ✅. Seria um testbench que nunca reprova: o pior tipo, porque
dá falsa confiança.

O `rodar.sh` usa `psql -v ON_ERROR_STOP=1`: o primeiro erro aborta o
script com código 3, e o `set -e` do bash propaga a falha para o GitHub.

Para **provar** que o testbench enxerga falhas (e não só que passa), foi
feita uma **injeção de falha**: um commit temporário trocou o nome
esperado da receita da Ana (`'Molho'` → `'Molho ERRADO'`) no
`rls.test.sql`. O check ficou ❌, e o log mostrou exatamente o `assert`
que reprovou:

```
psql:.../supabase/tests/rls.test.sql:138: ERROR:  a receita da Ana foi alterada
```

Depois, o commit foi desfeito. É a mesma lição do exercício 3 da PR 6.3.

### 5. Rodar na sua máquina (se um dia tiver Docker)

```bash
npx supabase start     # sobe tudo e aplica as migrations (1ª vez: baixa as imagens)
npm run test:db        # roda supabase/tests/rodar.sh
npx supabase stop      # desliga os contêineres
```

O `rodar.sh` usa o endereço padrão do banco local
(`postgresql://postgres:postgres@127.0.0.1:54322/postgres`). Essa senha não
é segredo: o banco só existe dentro da máquina e é descartável. Dá para
apontar para outro banco com a variável `DB_URL`.

### 6. Exercícios

1. Abra a aba **Actions** do GitHub, escolha uma execução do workflow
   **Banco** e veja quanto tempo cada step levou. Qual é o mais lento? Por
   quê? (Dica: baixar imagens Docker.)
2. Num branch de teste, crie uma migration com um erro de SQL proposital
   (ex.: `create tabel`). Qual step fica ❌, e por quê não é o de testes?
3. Tire o `-v ON_ERROR_STOP=1` do `rodar.sh` e quebre um `assert`. O que
   acontece com o check? (Depois, desfaça.)
4. Reescreva um trecho do `rls.test.sql` em pgTAP (`plan`, `is`,
   `throws_ok`, `finish`) e rode com `supabase test db`. Compare a
   legibilidade das mensagens de erro.

### 7. Referências

- CLI do Supabase, desenvolvimento local: <https://supabase.com/docs/guides/local-development>
- `supabase start`: <https://supabase.com/docs/reference/cli/supabase-start>
- Configuração (`config`): <https://supabase.com/docs/guides/local-development/cli/config>
- Action `supabase/setup-cli`: <https://github.com/supabase/setup-cli>
- Testes do banco com pgTAP: <https://supabase.com/docs/guides/database/testing>
- `psql` (incluindo `ON_ERROR_STOP`): <https://www.postgresql.org/docs/current/app-psql.html>
- `ASSERT` no PL/pgSQL: <https://www.postgresql.org/docs/current/plpgsql-errors-and-messages.html#PLPGSQL-STATEMENTS-ASSERT>
- Filtro `paths` no GitHub Actions: <https://docs.github.com/pt/actions/writing-workflows/workflow-syntax-for-github-actions#onpushpull_requestpull_request_targetpathspaths-ignore>
- `set -euo pipefail` no bash: <https://www.gnu.org/software/bash/manual/html_node/The-Set-Builtin.html>

---

## PR 6.4: sincronização com a nuvem

Com alguém logado, o app agora envia e recebe os dados sozinho. Quem não
entra continua com o app 100% local, como antes.

### 1. Arquivos

```
supabase/
  migrations/20261213163925_exclusoes.sql  # NOVO: tabela de lápides + RLS
  migrations/20261213164658_permissoes_exatas.sql  # NOVO: GRANT exato (achado pelo CI)
  tests/rls.test.sql                       # + testes da tabela de lápides
src/
  domain/
    tipos.ts                 # + Exclusao, TabelaComLapide
    sincronizacao.ts         # NOVO: a regra (mesclar + diferenças), pura
    sincronizacao.test.ts
    donoDoAparelho.ts        # NOVO: de quem são os dados do aparelho? (pura)
    donoDoAparelho.test.ts
  db/
    db.ts                    # versões 4 e 5: tabelas `exclusoes` e `metadados`
    donoDoAparelho.ts        # NOVO: ler/gravar o dono; "usar só os meus dados"
    despensa.ts, receitas.ts # apagar deixa lápide; escrever avisa "mudou"
    backup.ts                # importar avisa "mudou"
    mudancas.ts              # NOVO: aviso "os dados mudaram" (pub/sub)
    nuvem.ts                 # NOVO: o "driver" do Supabase (traduzir, ordem, executar)
    sync.ts                  # NOVO: uma rodada de sincronização
    sincronizador.ts         # NOVO: QUANDO rodar + estado para a tela
    supabase.types.ts        # regerado (tabela exclusoes)
  features/conta/
    useSincronizacao.ts      # NOVO: hooks (ligar no App, ler o estado)
    PainelSincronizacao.tsx  # NOVO: estado, "Sincronizar agora" e a pergunta "outra conta"
    TelaConta.tsx            # mostra o painel quando logado
  App.tsx                    # liga a sincronização com alguém logado
```

### 2. O problema: coerência entre duas cópias

O aparelho é um **cache** e a nuvem é a **memória principal**, com uma
diferença em relação ao hardware: os dois lados aceitam escritas, inclusive
offline, por horas. A sincronização precisa juntar as duas cópias sem perder
nada e sem que os aparelhos fiquem trocando versões para sempre.

| Verificação / hardware | Aqui |
|---|---|
| Protocolo de coerência de cache | `domain/sincronizacao.ts` |
| Golden model, verificado à parte | A regra é uma função pura, com 19 testes dirigidos |
| Invalidate propagado no barramento | A lápide (`Exclusao`) |
| Árbitro com requisição pendente | `sincronizador.ts`: uma rodada por vez |
| Load-reserved / store-conditional | `sync.ts`: só grava se o aparelho não mudou |
| Sequência de configuração com ordem | `passosDeEnvio()` em `nuvem.ts` |
| Debounce de botão | Espera de 2 s depois de uma mudança |

### 3. A regra (domain/sincronizacao.ts)

Cada rodada é uma sincronização **por estado**: baixa **tudo** do usuário,
compara com **tudo** do aparelho e calcula o que cada lado precisa gravar e
apagar. É simples e se corrige sozinha: se uma rodada for interrompida, a
seguinte compara de novo e termina o serviço. (Uma sincronização "por log
de operações" seria mais econômica em rede, mas muito mais difícil de
acertar. Para os dados de uma pessoa, centenas de linhas, baixar tudo custa
pouco.)

As regras, em ordem:

1. **A última escrita vence.** Para o mesmo `id`, fica a versão com o
   `atualizadoEm` mais novo. A receita vai **junto com as suas ligações**
   (os ingredientes dela): elas não têm carimbo próprio.
2. **Lápide mais nova que o registro o apaga.** Se alguém editou o registro
   *depois* da exclusão, a edição vence (o registro "ressuscita").
3. **Ingredientes com o mesmo nome são fundidos.** Celular e computador
   criaram "tomate" offline, com UUIDs diferentes. Fica o de **menor id**; o
   outro ganha lápide, e os itens da geladeira e as receitas que apontavam
   para ele passam a apontar para o que ficou. Se a geladeira ficar com dois
   tomates, fica o item mais novo.
4. O estado final (`mesclado`) é comparado com cada lado → `paraLocal` e
   `paraNuvem`.

**Determinismo.** Toda escolha, inclusive os desempates, depende só dos
dados, nunca de "qual aparelho está rodando". O teste "empate de horário"
roda a mesma regra com os lados trocados e confere que o resultado é igual.
Sem isso, o celular escolheria A, o computador escolheria B, e os dois
ficariam desfazendo a escolha um do outro a cada sincronização.

**Convergência.** O último teste aplica o plano nos dois lados e sincroniza
de novo: a segunda rodada não pode ter nada a fazer. É a propriedade mais
importante, e vale a pena ler o teste.

### 4. Lápides em vez de *soft delete*

Sem registro da exclusão, "existe na nuvem e não existe aqui" é ambíguo:
apaguei aqui, ou nunca tive aqui? A lápide desfaz a dúvida. Ela fica numa
**tabela separada** (`exclusoes`), e não num campo `apagadoEm` do próprio
registro, porque um registro "apagado mas presente" continuaria ocupando os
índices únicos (tirar o tomate da geladeira e pô-lo de volta daria erro).

- **No aparelho**, `removerDaDespensa`, `removerIngredientesDaDespensa` (o
  "Cozinhei!") e `excluirReceita` gravam a lápide **na mesma transação** da
  exclusão. Depois de enviadas, as lápides locais são apagadas.
- **Na nuvem**, as lápides ficam para sempre (são poucos bytes cada): um
  aparelho que passou meses offline ainda precisa delas. O app nem tem
  permissão de apagá-las (não há `grant delete`, e o teste SQL confere).

### 5. Armadilhas encontradas

1. **O mesmo instante em dois textos.** O app grava
   `2026-12-13T10:00:00.000Z`, e o Postgres devolve
   `2026-12-13T10:00:00+00:00`. Comparar como texto diria "diferente" e
   geraria escritas inúteis a cada rodada. A regra compara os **instantes**
   (`Date.parse`), e a tradução normaliza o formato.
2. **`null` × campo ausente.** Na nuvem, "sem validade" é `null`; no app, o
   campo não existe. Ao **enviar**, o ausente vira `null` explícito. Se o
   campo fosse simplesmente omitido, o *upsert* manteria a validade antiga
   na nuvem, porque ele só altera as colunas enviadas.
3. **Usuário mexendo durante a rodada.** Entre baixar e gravar, o usuário
   pode pôr um tomate na geladeira. O passo final lê o banco de novo dentro
   da transação. Se ele mudou, não grava nada e pede outra rodada (o teste
   simula isso).
4. **Permissões "de brinde" (achado pelo CI da 6.5a).** O teste SQL
   esperava que um usuário logado não pudesse apagar lápides, e o CI
   reprovou: o `delete` passou. O Supabase aplica **privilégios padrão**
   (*default privileges*) a toda tabela nova do esquema `public`, e os
   nossos `grant` **somavam** permissões a esse padrão, em vez de
   defini-las. Pior: o padrão é **diferente** no Supabase local e no
   hospedado. Consultando `information_schema.role_table_grants` no dev, o
   `authenticated` tinha também `TRUNCATE` em todas as tabelas. O
   `TRUNCATE` ignora a RLS. A API do app não o oferece, então não havia
   brecha prática, mas a camada de GRANT não era a documentada. A correção
   foi uma migration nova (`permissoes_exatas`): `revoke all` e depois
   `grant` só do necessário. O teste agora confere as permissões com
   `has_table_privilege`. É o testbench pagando o investimento da 6.5a na
   primeira PR que mexeu no banco.
   Analogia: não confiar no valor de reset de um registrador que a
   especificação não define; escrever o valor desejado.
5. **Sincronização disparando sincronização.** Se o gatilho fosse "o banco
   mudou" (o `liveQuery` do Dexie), as escritas da própria sincronização a
   disparariam de novo, sem fim. Por isso só as ações do **usuário** avisam
   (`db/mudancas.ts`), e a sincronização grava direto nas tabelas.

### 6. A ordem do envio

A nuvem não tem uma transação que cubra várias requisições. Então a ordem
(`passosDeEnvio`, com teste próprio) é escolhida para que uma interrupção no
meio nunca piore o estado da nuvem:

1. **lápides primeiro**: se a conexão cair depois de apagar e antes de
   registrar a lápide, outro aparelho "ressuscitaria" o registro;
2. **apagar** (ligações → itens → receitas → ingredientes), antes de gravar,
   por causa dos índices únicos;
3. **gravar** (ingredientes → receitas → itens → ligações): o alvo de uma
   chave estrangeira precisa existir antes de quem aponta para ele.

### 7. Quando sincroniza

`db/sincronizador.ts`, ligado pelo `App` enquanto houver alguém logado:

- ao entrar (e ao abrir o app já logado);
- 2 segundos depois de uma mudança (várias mudanças seguidas = uma rodada);
- quando a internet volta (evento `online`);
- quando o app volta para a frente da tela (`visibilitychange`);
- quando o app sai da tela, se houver mudança esperando os 2 segundos
  (acrescentado em 02/01/2027);
- pelo botão **Sincronizar agora**, na tela Conta.

O estado ("Sincronizando...", "Dados sincronizados às 14:05", "Sem
conexão"...) mora fora do React, e a tela o lê com `useSyncExternalStore`.

### 8. Decisões de produto

**O dono dos dados do aparelho.** O banco do aparelho (IndexedDB) é UM por
navegador, e não um por conta. A primeira versão desta PR juntava sempre os
dados do aparelho com os da conta que entrasse. Num aparelho compartilhado
(o tablet da cozinha), isso misturava as contas:

1. A Ana entra no tablet; as receitas dela descem.
2. A Ana sai; as receitas continuam no tablet.
3. O Beto entra. A sincronização vê "30 receitas no tablet que a nuvem do
   Beto não tem" e as **envia para a conta do Beto**.

A Row Level Security não impede isso: quem envia é o app logado **como
Beto**, com dados que estão no aparelho. Ela protege uma conta da outra
*na nuvem*, não o aparelho.

A solução escolhida (opção C, de quatro avaliadas) foi o aparelho guardar o
**dono dos dados** (tabela `metadados`, Dexie versão 5). Ao entrar, a regra
pura `decidirSobreODono` (domain/donoDoAparelho.ts) decide:

| Situação | Decisão |
|---|---|
| A conta que entrou já é a dona | **seguir**: sincroniza |
| Ninguém entrou aqui antes (inclusive quem usou sem conta) | **adotar**: vira a dona, os dados sobem |
| Outra conta é a dona, mas o aparelho está vazio | **adotar** |
| Outra conta é a dona, e há dados | **perguntar**: a sincronização para |

Na pergunta, a tela Conta oferece:

- **Usar só os meus dados**: esvazia o aparelho (sem lápides: a nuvem da
  outra conta não é tocada) e baixa os da conta. O que a outra conta não
  chegou a sincronizar se perde, e o texto avisa.
- **Juntar com os meus**: a conta adota os dados do aparelho. É o
  comportamento antigo, agora só quando o usuário escolhe.

Analogia: a TAG de dono de uma linha de cache. Sem ela, quando outro
processo assume o cache, as linhas do anterior parecem dele.

As opções descartadas: **apagar ao sair** (perderia mudanças feitas offline
e não enviadas) e **um banco por conta** (bem mais complexo, e confuso para
os dados criados antes do primeiro login).

Outras decisões:

- **Ao sair**: os dados **ficam** no aparelho (ainda com o dono anterior),
  e a sincronização para. Se a mesma conta voltar, segue normalmente.

Limitações conhecidas (aceitas por ora; veja as
[decisões pendentes](#decisões-pendentes) F e G):

- **Relógio dos aparelhos.** "A última escrita vence" confia na hora de cada
  aparelho; um com a hora adiantada vence indevidamente.
- **Dois aparelhos sincronizando no mesmo instante.** O envio não confere a
  versão na nuvem, então um pode sobrescrever o outro; a rodada seguinte
  quase sempre corrige.
- **Lápides locais sem conta.** Quem nunca entra numa conta acumula uma
  lápide por exclusão no aparelho (poucos bytes cada). Elas só são limpas
  depois de enviadas.
- **Importar backup** (recurso removido em 02/01/2027) substitui os dados
  do aparelho, mas não cria lápides.
  Com a conta conectada, a sincronização seguinte junta o backup com a
  nuvem.
- **Limitação aceita**: "a última escrita vence" confia no relógio dos
  aparelhos. Um aparelho com a hora errada pode vencer indevidamente.

### 9. Como foi aplicado e testado

- **Migrations**: as duas foram aplicadas no projeto **dev** pelo MCP
  (`apply_migration`). Os arquivos foram renomeados para as versões
  registradas no banco (`20261213163925` e `20261213164658`), como na PR
  6.2. Os tipos foram regerados e o
  advisor de segurança não apontou nada novo.
- **CI do banco** (`banco.yml`): aplica as quatro migrations num Supabase
  local e roda o `rls.test.sql`, que agora também confere a tabela de
  lápides (isolamento entre a Ana e o Beto, lápide forjada recusada,
  `check` da coluna `tabela`, *upsert* sem `user_id`, lápides que não se
  apagam) e as permissões exatas (nenhum `TRUNCATE`, nada para `anon`).
  A primeira execução **reprovou**: veja a armadilha 4.
- **Testes do app**: regra (19), tradução e ordem do envio, rodada completa
  contra uma **nuvem falsa** em memória (`sync.test.ts`), e o sincronizador
  com **relógio falso** (`vi.useFakeTimers`).
- **Injeção de falha** na regra: desligar o reapontamento dos ingredientes
  "mortos" e trocar o desempate determinístico por "fica o local". Nos dois
  casos o teste correspondente reprovou.

**Teste manual (com dois aparelhos ou dois navegadores):**

1. No computador, entre com o seu e-mail e ponha "tomate" na geladeira.
   Na tela Conta deve aparecer "Dados sincronizados às ...".
2. No celular (ou numa janela anônima), entre com o mesmo e-mail. O tomate
   deve aparecer.
3. Tire o tomate no celular e volte ao computador (troque de aba e volte):
   ele some lá também.
4. Desligue a internet do celular, crie uma receita, ligue de novo e veja a
   receita chegar ao computador.
5. **Aparelho compartilhado**: no computador, saia e entre com **outro**
   e-mail. A tela Conta deve perguntar o que fazer com os dados da outra
   conta, e nada deve ser enviado antes da escolha.

### 10. Exercícios

1. Em `sincronizacao.test.ts`, escreva o cenário: "a receita foi editada no
   celular e apagada no computador, e a exclusão é mais nova". Quem vence?
2. Troque o `>=` da comparação entre lápide e registro por `>` e rode os
   testes. Algum reprova? Se nenhum reprovar, escreva um que reprove
   (injeção de falha: prove que o teste enxerga o bug).
3. Abra o DevTools (Application → IndexedDB → boteco-tringo → exclusoes),
   apague um item da geladeira **sem internet** e veja a lápide. Volte a
   ficar online e veja-a sumir.
4. No painel do Supabase (Table Editor), veja as tabelas com os seus dados.
   Por que a coluna `user_id` é igual em todas as linhas?

### 11. Referências

- Sincronização offline-first (conceitos): <https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation>
- `upsert` no Supabase: <https://supabase.com/docs/reference/javascript/upsert>
- Paginação com `range`: <https://supabase.com/docs/reference/javascript/range>
- `useSyncExternalStore`: <https://react.dev/reference/react/useSyncExternalStore>
- Temporizadores falsos no Vitest: <https://vitest.dev/guide/mocking.html#timers>
- `structuredClone`: <https://developer.mozilla.org/pt-BR/docs/Web/API/Window/structuredClone>
- Evento `online`: <https://developer.mozilla.org/pt-BR/docs/Web/API/Window/online_event>
- `visibilitychange`: <https://developer.mozilla.org/pt-BR/docs/Web/API/Document/visibilitychange_event>
- Novas versões do schema no Dexie: <https://dexie.org/docs/Tutorial/Design#database-versioning>
- *Tombstones* (lápides) em sistemas distribuídos: <https://en.wikipedia.org/wiki/Tombstone_(data_store)>

---

## PR 6.5b: deploy das migrations na produção

Depois do merge, um workflow aplica no Supabase de **produção** as
migrations que faltam. Nenhuma linha do app mudou.

### 1. Arquivos

```
.github/workflows/
  deploy-banco.yml     # NOVO: aplica as migrations no projeto prod
```

### 2. Como funciona

| Workflow | Quando | Banco | Analogia |
|---|---|---|---|
| `banco.yml` | na PR | local, descartável | regressão |
| `deploy-banco.yml` | após o merge na `main` | produção | tape-out |

O `supabase db push` compara os arquivos de `supabase/migrations/` com o
histórico guardado no banco e aplica só os que faltam, em ordem.

Proteções: não roda em PRs, só aceita a `main`, recusa o código do projeto
dev, lista o que vai aplicar antes de aplicar e nunca cancela um deploy em
andamento.

### 3. Roteiro para ligar a produção (nesta ordem)

1. **Criar o projeto** em <https://supabase.com/dashboard>, com o nome
   `boteco-tringo-prod`. Guarde a senha do banco. Não crie tabelas à mão.
   Em "Data access":

   | Opção | Escolha | Por quê |
   |---|---|---|
   | Enable Data API | ligar | o app conversa com o banco por ela |
   | Grant API access to new tables automatically | desligar | as migrations já dão as permissões exatas |
   | Enable RLS on new tables automatically | ligar | rede de segurança, se uma migration esquecer |

2. **Cadastrar 3 segredos** no GitHub (Settings → Secrets and variables →
   Actions → New repository secret):

   | Nome | Onde achar |
   |---|---|
   | `SUPABASE_PROJECT_ID` | o código no endereço do projeto **novo** |
   | `SUPABASE_DB_PASSWORD` | a senha criada no passo 1 |
   | `SUPABASE_ACCESS_TOKEN` | <https://supabase.com/dashboard/account/tokens> |

   Nunca os cole no código, numa PR ou num chat.
3. **Merge da PR 6.5b.** O workflow roda sozinho e aplica as 4 migrations.
   Confira na aba Actions, em "Deploy do banco".
4. **Configurar o login no projeto novo**: SMTP e modelos de e-mail, como
   na PR 6.3, seção 5 (decisão C). O `db push` leva só o schema, não isso.
5. **Ligar na Vercel**: criar `VITE_SUPABASE_URL` e
   `VITE_SUPABASE_PUBLISHABLE_KEY`, com os valores do prod, só no ambiente
   **Production**, e publicar de novo (o Vite as fixa no build).
   A Vercel avisa sobre o prefixo `VITE_`: mantenha-o (veja a seção 4).
6. **Testar com dois aparelhos** na mesma conta: um item criado num deles
   aparece no outro, e um item apagado some dos dois.

### 4. Lições

- **O padrão de uma ferramenta muda.** O esboço em `sync-nuvem.md` usava
  `supabase db push`. Na CLI 3.6.0, isso mira o banco **local**; para a
  nuvem é preciso `--remote`. Leia o `--help` da versão que você fixou.
- **O deploy não é testável na PR.** Ele precisa dos segredos e da
  produção, então a primeira execução real acontece após o merge.
- **O aviso da Vercel sobre `VITE_`.** Ela alerta que variáveis com esse
  prefixo ficam visíveis no navegador. Seguimos o aviso, tiramos o prefixo,
  e o app publicado passou a dizer "O login não está configurado": o Vite só
  entrega ao app as variáveis `VITE_*`. Aqui o prefixo é correto, porque o
  endereço e a chave *publishable* são públicos por projeto; quem protege os
  dados é a RLS. O aviso vale para segredos: uma chave `sb_secret_...`
  **nunca** pode ter esse prefixo.
- **Como achamos a causa.** O Vite põe no nome do arquivo um *hash* do
  conteúdo. O build local sem as variáveis gerou o mesmo
  `index-BWg4O5XR.js` da produção; com elas, outro nome. Mesmo hash, mesmo
  conteúdo: o código estava certo e faltava a configuração. É como comparar
  a assinatura (CRC) de dois bitstreams.
- **Se falhar**, corrija a causa e use Actions → Deploy do banco → Run
  workflow. As migrations já aplicadas não se repetem.

### 5. Exercícios

1. Rode o workflow à mão sem migration nova. O que o passo "Mostrar o que
   será aplicado" imprime?
2. Por que `cancel-in-progress` é `true` no `banco.yml` e `false` aqui?

### 6. Referências

- Deploy de migrations: <https://supabase.com/docs/guides/deployment/database-migrations>
- `supabase db push`: <https://supabase.com/docs/reference/cli/supabase-db-push>
- Segredos no GitHub Actions: <https://docs.github.com/pt/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions>
- Variáveis de ambiente na Vercel: <https://vercel.com/docs/environment-variables>
- Variáveis de ambiente no Vite: <https://vite.dev/guide/env-and-mode>
