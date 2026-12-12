# Fase 6: Sincronização na nuvem (guia de estudo)

A Fase 6 leva os dados do usuário para a nuvem (Supabase), mantendo o app
funcionando offline. O planejamento e as opções avaliadas estão em
[`sync-nuvem.md`](sync-nuvem.md). A fase é dividida em PRs pequenas, listadas na ordem
em que são feitas:

| PR | Conteúdo | Status |
|---|---|---|
| **6.1** | Ids em UUID + `atualizadoEm` (banco local, sem nuvem) | ✅ |
| **6.2** | Schema SQL + Row Level Security no Supabase | ✅ |
| 6.3 | Login opcional | a fazer |
| 6.5a | CI: aplicar as migrations e rodar `supabase/tests/` num Supabase local | a fazer |
| 6.4 | `db/sync.ts`: enviar e receber dados | a fazer |
| 6.5b | GitHub Actions aplicando as migrations na produção | a fazer |

**Por que a 6.5 foi dividida e adiantada.** O plano original deixava todo
o GitHub Actions do banco para o fim. Durante a 6.2, o teste de RLS
(`supabase/tests/rls.test.sql`) teve de ser rodado à mão no SQL Editor. A
6.3 (login) não mexe no schema, mas a 6.4 mexe (registro de exclusões).
Então a parte de **testes** do CI (6.5a) vem antes da 6.4, e a parte de
**deploy** na produção (6.5b) fica por último, quando tudo já estiver
verificado. Na analogia de verificação: primeiro se monta o testbench
automatizado, depois se mexe no RTL.

Até a 6.5a existir, a regra é: **se uma PR mexer em `supabase/migrations/`,
rode o `rls.test.sql` no SQL Editor do projeto dev antes do merge.**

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
