-- =============================================================================
-- Migration: índice para a chave estrangeira receita → ligações (Fase 6, PR 6.2)
-- =============================================================================
-- Apontado pelo "advisor" de desempenho do Supabase (o "lint do banco"):
-- a chave estrangeira (receita_id, user_id) de `ingredientes_receita` não
-- tinha um índice que a cobrisse. A chave primária (receita_id,
-- ingrediente_id) começa por receita_id, mas não contém o par inteiro.
--
-- Sem o índice, apagar uma receita obriga o Postgres a varrer a tabela de
-- ligações inteira para achar as que o `on delete cascade` deve apagar.
--
-- Por que uma migration NOVA, e não editar a anterior? Porque a anterior já
-- foi aplicada (no projeto dev). Uma migration aplicada é como um bitstream
-- já gravado: a correção vai num passo seguinte, aplicado em todo banco.
--
-- Docs: https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys
-- =============================================================================

create index ingredientes_receita_receita_idx
  on public.ingredientes_receita (receita_id, user_id);
