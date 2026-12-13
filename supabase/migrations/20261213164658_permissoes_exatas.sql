-- =============================================================================
-- Migration: permissões EXATAS para o papel `authenticated` (Fase 6, PR 6.4)
-- =============================================================================
-- O QUE O CI DESCOBRIU. O teste de RLS esperava que um usuário logado NÃO
-- pudesse apagar lápides (a migration das exclusões só deu `grant select,
-- insert, update`). No Supabase local do CI, o `delete` passou.
--
-- A CAUSA: o Supabase configura "privilégios padrão" (default privileges)
-- para o esquema `public`: toda tabela NOVA já nasce com permissões para os
-- papéis `anon` e `authenticated`. Os nossos `grant` SOMAVAM permissões a
-- esse padrão, em vez de defini-las. E o padrão não é igual em todo lugar:
-- conferido no projeto dev (information_schema.role_table_grants), o
-- `authenticated` tinha também REFERENCES, TRIGGER e TRUNCATE em todas as
-- tabelas; no Supabase local, tinha ainda DELETE na de lápides.
--
-- O `TRUNCATE` é o mais delicado: ele esvazia a tabela inteira e IGNORA a
-- Row Level Security. A API do Supabase (PostgREST) não oferece TRUNCATE,
-- então o app não tinha como usá-lo; mas a camada de GRANT deve dizer
-- exatamente o que documentamos, e não "isso e mais o que vier de padrão".
--
-- A CORREÇÃO: `revoke all` e depois `grant` só do necessário. Assim o
-- resultado é o mesmo em qualquer ambiente, qualquer que seja o padrão.
-- Analogia: não confiar no valor de reset de um registrador que a
-- especificação não define; escrever o valor desejado explicitamente.
--
-- Por que uma migration NOVA? As anteriores já foram aplicadas (no dev):
-- o banco só evolui para a frente.
--
-- Docs: https://www.postgresql.org/docs/current/sql-alterdefaultprivileges.html
--       https://www.postgresql.org/docs/current/sql-truncate.html
-- =============================================================================

revoke all on table
  public.ingredientes,
  public.despensa,
  public.receitas,
  public.ingredientes_receita,
  public.exclusoes
from anon, authenticated;

grant select, insert, update, delete on table
  public.ingredientes,
  public.despensa,
  public.receitas,
  public.ingredientes_receita
to authenticated;

-- Lápides: sem delete. Elas precisam continuar na nuvem para os aparelhos
-- que ainda não sincronizaram.
grant select, insert, update on table public.exclusoes to authenticated;
