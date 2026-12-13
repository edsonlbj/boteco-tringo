-- =============================================================================
-- Migration: registro de exclusões, as "lápides" (Fase 6, PR 6.4)
-- =============================================================================
-- O PROBLEMA. A sincronização compara o que há no aparelho com o que há na
-- nuvem. Se o celular apaga a receita X e depois sincroniza, a nuvem ainda
-- tem X. Sem nenhum registro da exclusão, a sincronização não sabe se:
--   (a) o celular APAGOU X (então a nuvem deve apagar também), ou
--   (b) o celular NUNCA TEVE X (então o celular deve baixar X).
-- As duas situações parecem iguais: "X existe lá e não existe aqui".
--
-- A SOLUÇÃO: ao apagar, guardar uma LÁPIDE (tombstone) dizendo "o registro
-- X da tabela T foi apagado no instante Z". Com ela, o caso (a) fica
-- distinguível do (b).
--
-- POR QUE UMA TABELA SEPARADA, e não uma coluna `apagado_em` em cada tabela
-- ("soft delete")? Porque um registro "apagado mas presente" continuaria
-- ocupando os índices únicos: tirar o tomate da geladeira e colocá-lo de
-- volta esbarraria no `unique (user_id, ingrediente_id)`. Veja fase-6.md.
--
-- Analogia com hardware: num protocolo de coerência de cache, invalidar uma
-- linha é um EVENTO que precisa ser propagado (o "invalidate" no
-- barramento); não basta a linha sumir de um cache só.
--
-- As ligações receita ↔ ingrediente não têm lápide: elas pertencem à
-- receita e são enviadas junto com ela (veja src/domain/sincronizacao.ts).
--
-- Docs: https://www.postgresql.org/docs/current/ddl-constraints.html#DDL-CONSTRAINTS-CHECK-CONSTRAINTS
-- =============================================================================

create table public.exclusoes (
  user_id    uuid        not null default auth.uid()
                         references auth.users (id) on delete cascade,
  -- De qual tabela era o registro apagado. O `check` limita aos valores
  -- possíveis: um erro de digitação no app vira erro no banco, não lixo.
  tabela     text        not null
                         check (tabela in ('ingredientes', 'despensa', 'receitas')),
  -- O id do registro apagado. SEM chave estrangeira, de propósito: o
  -- registro já não existe (é justamente isso que a lápide registra).
  id         uuid        not null,
  -- Quando foi apagado (relógio do APARELHO, como o `atualizado_em`). É
  -- comparado com o `atualizado_em` do registro: se alguém editou o
  -- registro DEPOIS da exclusão, a edição vence e ele "ressuscita".
  apagado_em timestamptz not null,

  primary key (user_id, tabela, id)
);

-- Mesmas duas camadas das outras tabelas (veja a migration do schema
-- inicial): GRANT só para `authenticated` e RLS "cada um vê as suas".
-- Sem política de `delete`: o app nunca apaga lápides (elas precisam
-- continuar lá para os aparelhos que ainda não sincronizaram).
revoke all on table public.exclusoes from anon;
grant select, insert, update on table public.exclusoes to authenticated;
alter table public.exclusoes enable row level security;

create policy "dono lê as suas exclusões" on public.exclusoes
  for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "dono registra as suas exclusões" on public.exclusoes
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
-- `update` é necessário para o "upsert" (inserir ou, se já existir,
-- atualizar o `apagado_em`).
create policy "dono atualiza as suas exclusões" on public.exclusoes
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
