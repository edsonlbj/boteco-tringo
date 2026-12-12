-- =============================================================================
-- Migration: schema inicial da nuvem (Fase 6, PR 6.2)
-- =============================================================================
-- Cria, no Postgres do Supabase, as tabelas que vão guardar a cópia na nuvem
-- dos dados de cada usuário, com Row Level Security (RLS) ligada.
--
-- O que é uma migration: um passo de mudança do banco, num arquivo SQL
-- versionado no git. O nome começa com data e hora (AAAAMMDDHHMMSS) para que
-- os passos sejam aplicados sempre na mesma ordem. Uma migration aplicada
-- NUNCA é editada: mudanças futuras viram uma migration nova (ex.: a PR 6.4
-- vai acrescentar o registro de exclusões). É o mesmo princípio das versões
-- do Dexie em src/db/db.ts.
-- Analogia: o histórico de revisões de um mapa de registradores.
--
-- Convenções:
--   - Nomes em snake_case (`nome_normalizado`), o padrão do Postgres, que não
--     diferencia maiúsculas de minúsculas em nomes sem aspas. No app (Dexie)
--     o mesmo campo é `nomeNormalizado`; a tradução fica em src/db/sync.ts
--     (PR 6.4).
--   - Campo opcional no app (`?` no TypeScript) = coluna que aceita NULL.
--
-- Docs:
--   Tabelas no Supabase:   https://supabase.com/docs/guides/database/tables
--   Row Level Security:    https://supabase.com/docs/guides/database/postgres/row-level-security
--   CREATE TABLE:          https://www.postgresql.org/docs/current/sql-createtable.html
--   Tipos de dados:        https://www.postgresql.org/docs/current/datatype.html
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Tabelas
-- -----------------------------------------------------------------------------
--
-- Toda tabela tem `user_id`: o DONO da linha. É a coluna que a RLS usa para
-- separar os dados de cada usuário.
--
--   default auth.uid()
--       `auth.uid()` é uma função do Supabase que devolve o id do usuário
--       logado que fez a requisição (lido do token de login, o JWT). Com o
--       `default`, o app nem precisa mandar o `user_id`: o banco preenche.
--   references auth.users (id) on delete cascade
--       Chave estrangeira para a tabela de usuários do Supabase Auth. Se a
--       conta for apagada, as linhas dela são apagadas junto ("cascade").
--
-- Os ids (`uuid`) NÃO têm default: são gerados no aparelho (crypto.randomUUID,
-- PR 6.1), e a nuvem guarda o mesmo id que o Dexie. É isso que permite
-- reconhecer "o mesmo registro" nos dois lados.
--
-- `atualizado_em` é `timestamptz` (instante com fuso, guardado em UTC) e vem
-- do APARELHO, não do servidor: é o carimbo da última edição feita pelo
-- usuário, base do "a última escrita vence". Se o servidor carimbasse a hora
-- da chegada, um aparelho que passou o dia offline "venceria" com edições
-- velhas só por ter sincronizado por último.

create table public.ingredientes (
  id               uuid        primary key,
  user_id          uuid        not null default auth.uid()
                               references auth.users (id) on delete cascade,
  nome             text        not null,
  nome_normalizado text        not null,
  -- `text[]`: lista de textos (array do Postgres). Vazia por padrão.
  sinonimos        text[]      not null default '{}',
  -- No app, `basico` ausente equivale a false; aqui guardamos sempre um valor.
  basico           boolean     not null default false,
  atualizado_em    timestamptz not null,

  -- Mesma regra do índice único `&nomeNormalizado` do Dexie, mas POR
  -- USUÁRIO: dois usuários podem ter cada um o seu "tomate".
  -- Isso também vai DETECTAR o caso "o celular e o computador criaram
  -- 'tomate' offline, com UUIDs diferentes": o segundo envio é recusado, e a
  -- PR 6.4 trata a fusão dos dois.
  unique (user_id, nome_normalizado),

  -- Redundante para a unicidade (o `id` sozinho já é único), mas OBRIGATÓRIO
  -- para as chaves estrangeiras compostas das outras tabelas (ver abaixo):
  -- o Postgres só deixa uma FK apontar para colunas com restrição unique.
  unique (id, user_id)
);

create table public.despensa (
  id             uuid        primary key,
  user_id        uuid        not null default auth.uid()
                             references auth.users (id) on delete cascade,
  ingrediente_id uuid        not null,
  -- `numeric`: número decimal exato (ex.: 0.5 kg), sem erro de arredondamento.
  quantidade     numeric,
  unidade        text,
  -- `date`: só o DIA, sem hora e sem fuso. No app é o texto "AAAA-MM-DD".
  validade       date,
  atualizado_em  timestamptz not null,

  -- Um item por ingrediente, por usuário (o `&ingredienteId` do Dexie).
  unique (user_id, ingrediente_id),

  -- Chave estrangeira COMPOSTA: o par (ingrediente_id, user_id) precisa
  -- existir em `ingredientes`. Com uma FK simples (só ingrediente_id), um
  -- usuário poderia apontar para o ingrediente de OUTRO usuário. Assim, o
  -- próprio banco garante que o item e o ingrediente têm o mesmo dono.
  -- Analogia: checar o par {endereço, id do mestre}, e não só o endereço.
  foreign key (ingrediente_id, user_id)
    references public.ingredientes (id, user_id) on delete cascade
);

create table public.receitas (
  id            uuid        primary key,
  user_id       uuid        not null default auth.uid()
                            references auth.users (id) on delete cascade,
  nome          text        not null,
  modo_preparo  text        not null,
  porcoes       integer     not null,
  -- Tempo de preparo em minutos (opcional).
  tempo         integer,
  tags          text[]      not null default '{}',
  atualizado_em timestamptz not null,

  unique (id, user_id)
);

-- Ligações receita ↔ ingrediente. Como no app, não têm id nem
-- `atualizado_em` próprios: pertencem à receita e viajam junto com ela.
create table public.ingredientes_receita (
  receita_id     uuid    not null,
  ingrediente_id uuid    not null,
  user_id        uuid    not null default auth.uid()
                         references auth.users (id) on delete cascade,
  quantidade     numeric,
  unidade        text,
  opcional       boolean not null default false,
  ordem          integer,

  -- Chave primária composta, como o [receitaId+ingredienteId] do Dexie.
  primary key (receita_id, ingrediente_id),

  -- Apagar a receita apaga as suas ligações (como `excluirReceita` faz no app).
  foreign key (receita_id, user_id)
    references public.receitas (id, user_id) on delete cascade,
  foreign key (ingrediente_id, user_id)
    references public.ingredientes (id, user_id) on delete cascade
);


-- -----------------------------------------------------------------------------
-- 2. Índices
-- -----------------------------------------------------------------------------
-- As restrições `unique` acima já criam índices que começam por `user_id`
-- em ingredientes e despensa. Faltam receitas e as ligações, que serão
-- filtradas por usuário (pela RLS) em toda consulta.
-- Docs: https://supabase.com/docs/guides/database/postgres/row-level-security#add-indexes
create index receitas_user_id_idx on public.receitas (user_id);
create index ingredientes_receita_user_id_idx on public.ingredientes_receita (user_id);
-- Para "em quais receitas este ingrediente aparece" e para o `cascade` da FK.
create index ingredientes_receita_ingrediente_idx
  on public.ingredientes_receita (ingrediente_id, user_id);
create index despensa_ingrediente_idx on public.despensa (ingrediente_id, user_id);


-- -----------------------------------------------------------------------------
-- 3. Permissões (GRANT) e Row Level Security (RLS)
-- -----------------------------------------------------------------------------
--
-- No Supabase, o app fala com o banco DIRETO do navegador, pela API REST
-- (PostgREST), usando um de dois papéis (roles) do Postgres:
--   anon          quem não fez login
--   authenticated quem fez login
--
-- São DUAS camadas de proteção, como em hardware a proteção por região de
-- memória (MPU) somada à checagem de permissão em cada acesso:
--
--   GRANT  decide QUAIS TABELAS e OPERAÇÕES um papel pode usar.
--          Aqui: `anon` não tem acesso nenhum (o app sem login é só local);
--          `authenticated` pode ler, inserir, alterar e apagar.
--   RLS    decide QUAIS LINHAS cada usuário enxerga e altera. Com a RLS
--          ligada e SEM nenhuma política, ninguém vê nada ("negar por
--          padrão"). As políticas abaixo abrem só as linhas do próprio dono.
--
-- `(select auth.uid())` em vez de `auth.uid()`: com o `select`, o Postgres
-- calcula o valor UMA vez por consulta, e não uma vez por linha. Mesmo
-- resultado, mais rápido. Recomendação da documentação do Supabase:
-- https://supabase.com/docs/guides/database/postgres/row-level-security#call-functions-with-select
--
-- Cada política vale para uma operação:
--   using (...)       filtro das linhas EXISTENTES que o usuário alcança
--                     (select, update, delete)
--   with check (...)  regra para a linha NOVA ou alterada (insert, update):
--                     impede gravar uma linha em nome de outro usuário, ou
--                     "doar" uma linha mudando o seu user_id.
-- Docs: https://www.postgresql.org/docs/current/sql-createpolicy.html

-- Mesmo bloco para as quatro tabelas. Repetido de propósito, por legibilidade:
-- dá para ler a regra de cada tabela sem decifrar um laço.

-- ingredientes ---------------------------------------------------------------
revoke all on table public.ingredientes from anon;
grant select, insert, update, delete on table public.ingredientes to authenticated;
alter table public.ingredientes enable row level security;

create policy "dono lê os seus ingredientes" on public.ingredientes
  for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "dono cria os seus ingredientes" on public.ingredientes
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "dono altera os seus ingredientes" on public.ingredientes
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "dono apaga os seus ingredientes" on public.ingredientes
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- despensa -------------------------------------------------------------------
revoke all on table public.despensa from anon;
grant select, insert, update, delete on table public.despensa to authenticated;
alter table public.despensa enable row level security;

create policy "dono lê a sua despensa" on public.despensa
  for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "dono cria itens na sua despensa" on public.despensa
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "dono altera a sua despensa" on public.despensa
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "dono apaga itens da sua despensa" on public.despensa
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- receitas -------------------------------------------------------------------
revoke all on table public.receitas from anon;
grant select, insert, update, delete on table public.receitas to authenticated;
alter table public.receitas enable row level security;

create policy "dono lê as suas receitas" on public.receitas
  for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "dono cria as suas receitas" on public.receitas
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "dono altera as suas receitas" on public.receitas
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "dono apaga as suas receitas" on public.receitas
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ingredientes_receita -------------------------------------------------------
revoke all on table public.ingredientes_receita from anon;
grant select, insert, update, delete on table public.ingredientes_receita to authenticated;
alter table public.ingredientes_receita enable row level security;

create policy "dono lê as ligações das suas receitas" on public.ingredientes_receita
  for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "dono cria ligações nas suas receitas" on public.ingredientes_receita
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "dono altera as ligações das suas receitas" on public.ingredientes_receita
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "dono apaga as ligações das suas receitas" on public.ingredientes_receita
  for delete to authenticated
  using ((select auth.uid()) = user_id);
