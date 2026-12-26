-- =============================================================================
-- Teste da Row Level Security (Fase 6, PRs 6.2 e 6.4)
-- =============================================================================
-- Prova que um usuário NÃO enxerga nem altera os dados de outro, e que quem
-- não fez login não acessa nada.
--
-- Analogia com verificação: é um teste dirigido (directed test) do
-- isolamento entre "mestres". Dois usuários de mentira, Ana e Beto; a Ana
-- grava dados e o Beto tenta ler, alterar, apagar e forjar. Cada `assert` é
-- uma assertion: se falhar, o script para com a mensagem.
--
-- COMO RODAR:
--   - Automático (PR 6.5a): o workflow .github/workflows/banco.yml sobe um
--     Supabase local no GitHub Actions, aplica as migrations e roda este
--     arquivo pelo supabase/tests/rodar.sh em toda PR que mexe em supabase/.
--   - Com Docker na sua máquina: `npx supabase start` e `npm run test:db`.
--   - À mão: no projeto de DESENVOLVIMENTO do Supabase, cole o arquivo
--     inteiro no SQL Editor (painel → SQL Editor) e execute.
-- Se terminar sem erro, todos os testes passaram. O script roda dentro de
-- uma transação que termina em `rollback`, então NÃO deixa nada gravado no
-- banco (é o "reset do DUT" ao fim do teste).
--
-- Como se "finge" um usuário logado: o Supabase decide quem é o usuário
-- pelo token (JWT) de cada requisição. Aqui fazemos o mesmo à mão:
--   set local role authenticated      → passa a agir como o papel "logado"
--   request.jwt.claims = {"sub": id}  → é daí que `auth.uid()` lê o id
-- Docs: https://supabase.com/docs/guides/database/postgres/row-level-security#testing-policies
--
-- Os códigos de erro esperados (SQLSTATE) estão em
-- https://www.postgresql.org/docs/current/errcodes-appendix.html
--   42501 insufficient_privilege  → recusado pela RLS ou falta de GRANT
--   23503 foreign_key_violation   → chave estrangeira inexistente
-- =============================================================================

begin;

-- Usuários de mentira. Só o dono do banco (postgres) pode inserir em
-- auth.users, por isso isto vem ANTES de trocar de papel.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000a0a0', 'ana@teste.invalid'),
  ('00000000-0000-4000-8000-00000000b0b0', 'beto@teste.invalid');


-- -----------------------------------------------------------------------------
-- 1. Ana grava os seus dados (tudo deve funcionar)
-- -----------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-00000000a0a0"}', true);

-- Sem `user_id`: o `default auth.uid()` preenche com o id da Ana.
insert into public.ingredientes (id, nome, nome_normalizado, atualizado_em)
  values ('11111111-1111-4111-8111-111111111111', 'Tomate', 'tomate', now());
insert into public.despensa (id, ingrediente_id, validade, atualizado_em)
  values ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', '2026-12-31', now());
insert into public.receitas (id, nome, modo_preparo, porcoes, atualizado_em)
  values ('33333333-3333-4333-8333-333333333333', 'Molho', 'Cozinhe.', 2, now());
insert into public.ingredientes_receita (receita_id, ingrediente_id, ordem)
  values ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 0);
-- Lápide (PR 6.4): "a Ana apagou um item da despensa".
insert into public.exclusoes (tabela, id, apagado_em)
  values ('despensa', '77777777-7777-4777-8777-777777777777', now());

do $$
begin
  assert (select user_id from public.ingredientes) = '00000000-0000-4000-8000-00000000a0a0',
    'o default auth.uid() não preencheu o user_id com o id da Ana';
  assert (select count(*) from public.ingredientes) = 1, 'Ana não vê o seu ingrediente';
  assert (select count(*) from public.despensa) = 1, 'Ana não vê a sua despensa';
  assert (select count(*) from public.receitas) = 1, 'Ana não vê a sua receita';
  assert (select count(*) from public.ingredientes_receita) = 1, 'Ana não vê a sua ligação';
  assert (select count(*) from public.exclusoes) = 1, 'Ana não vê a sua lápide';

  -- Upsert da lápide, como o app faz (PostgREST: on conflict ... do update),
  -- SEM mandar o user_id: o `default auth.uid()` o preenche antes da
  -- checagem de conflito, então a mesma lápide não duplica, só atualiza.
  insert into public.exclusoes (tabela, id, apagado_em)
    values ('despensa', '77777777-7777-4777-8777-777777777777', '2030-01-01T00:00:00Z')
    on conflict (user_id, tabela, id) do update set apagado_em = excluded.apagado_em;
  assert (select count(*) from public.exclusoes) = 1, 'o upsert duplicou a lápide';
  assert (select apagado_em from public.exclusoes) = '2030-01-01T00:00:00Z',
    'o upsert não atualizou o apagado_em';

  -- O `check` da coluna `tabela` recusa um nome de tabela inexistente.
  begin
    insert into public.exclusoes (tabela, id, apagado_em)
      values ('tabela_que_nao_existe', '88888888-8888-4888-8888-888888888888', now());
    raise exception 'FALHOU: lápide com tabela inválida foi aceita';
  exception when check_violation then
    null; -- esperado (23514)
  end;
end $$;


-- -----------------------------------------------------------------------------
-- 2. Beto tenta mexer nos dados da Ana (tudo deve ser bloqueado)
-- -----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-00000000b0b0"}', true);

do $$
declare
  linhas integer;
begin
  -- Leitura: a RLS esconde as linhas (não dá erro, só não aparecem).
  assert (select count(*) from public.ingredientes) = 0, 'Beto viu ingredientes da Ana';
  assert (select count(*) from public.despensa) = 0, 'Beto viu a despensa da Ana';
  assert (select count(*) from public.receitas) = 0, 'Beto viu receitas da Ana';
  assert (select count(*) from public.ingredientes_receita) = 0, 'Beto viu ligações da Ana';
  assert (select count(*) from public.exclusoes) = 0, 'Beto viu lápides da Ana';

  -- Alterar e apagar: as linhas da Ana não existem para o Beto, então nada
  -- é afetado. `get diagnostics` conta quantas linhas o comando atingiu.
  update public.receitas set nome = 'Hackeado' where id = '33333333-3333-4333-8333-333333333333';
  get diagnostics linhas = row_count;
  assert linhas = 0, 'Beto alterou uma receita da Ana';

  delete from public.despensa where id = '22222222-2222-4222-8222-222222222222';
  get diagnostics linhas = row_count;
  assert linhas = 0, 'Beto apagou um item da despensa da Ana';

  -- Forjar o dono: gravar uma linha com o user_id da Ana. O `with check`
  -- da política de insert recusa.
  begin
    insert into public.receitas (id, user_id, nome, modo_preparo, porcoes, atualizado_em)
      values ('44444444-4444-4444-8444-444444444444', '00000000-0000-4000-8000-00000000a0a0',
              'Forjada', '-', 1, now());
    raise exception 'FALHOU: Beto gravou uma receita em nome da Ana';
  exception when insufficient_privilege then
    null; -- esperado (42501)
  end;

  -- Forjar uma lápide em nome da Ana (apagaria dados dela nos aparelhos
  -- dela, na próxima sincronização!). O `with check` recusa.
  begin
    insert into public.exclusoes (user_id, tabela, id, apagado_em)
      values ('00000000-0000-4000-8000-00000000a0a0', 'receitas',
              '33333333-3333-4333-8333-333333333333', now());
    raise exception 'FALHOU: Beto gravou uma lápide em nome da Ana';
  exception when insufficient_privilege then
    null; -- esperado (42501)
  end;

  -- Apontar para o ingrediente da Ana, com o próprio user_id: a chave
  -- estrangeira COMPOSTA (ingrediente_id, user_id) não acha o par.
  begin
    insert into public.despensa (id, ingrediente_id, atualizado_em)
      values ('55555555-5555-4555-8555-555555555555', '11111111-1111-4111-8111-111111111111', now());
    raise exception 'FALHOU: Beto usou um ingrediente da Ana na despensa dele';
  exception when foreign_key_violation then
    null; -- esperado (23503)
  end;

  -- O mesmo "tomate" para o Beto é permitido: a unicidade é POR usuário.
  insert into public.ingredientes (id, nome, nome_normalizado, atualizado_em)
    values ('66666666-6666-4666-8666-666666666666', 'tomates', 'tomate', now());
  assert (select count(*) from public.ingredientes) = 1, 'Beto não vê o próprio tomate';
end $$;


-- -----------------------------------------------------------------------------
-- 3. "Doar" uma linha: Ana tenta trocar o dono da sua receita para o Beto
-- -----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-00000000a0a0"}', true);

do $$
begin
  begin
    update public.receitas set user_id = '00000000-0000-4000-8000-00000000b0b0'
      where id = '33333333-3333-4333-8333-333333333333';
    raise exception 'FALHOU: Ana mudou o dono da receita';
  exception when insufficient_privilege then
    null; -- esperado: o `with check` da política de update recusa
  end;

  -- E os dados da Ana continuam intactos depois das tentativas do Beto.
  assert (select nome from public.receitas) = 'Molho', 'a receita da Ana foi alterada';
  assert (select count(*) from public.despensa) = 1, 'o item da despensa da Ana sumiu';
  assert (select count(*) from public.ingredientes) = 1, 'Ana passou a ver o tomate do Beto';

  -- Lápides não se apagam pelo app: não há GRANT de delete (PR 6.4).
  begin
    delete from public.exclusoes;
    raise exception 'FALHOU: Ana conseguiu apagar lápides';
  exception when insufficient_privilege then
    null; -- esperado (42501)
  end;
end $$;


-- -----------------------------------------------------------------------------
-- 4. Sem login (papel anon): nenhum acesso
-- -----------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{}', true);

do $$
begin
  begin
    perform 1 from public.receitas;
    raise exception 'FALHOU: anon conseguiu ler a tabela de receitas';
  exception when insufficient_privilege then
    null; -- esperado: sem GRANT para anon
  end;
  begin
    perform 1 from public.exclusoes;
    raise exception 'FALHOU: anon conseguiu ler a tabela de exclusões';
  exception when insufficient_privilege then
    null;
  end;
end $$;


-- -----------------------------------------------------------------------------
-- 5. Permissões exatas (PR 6.4): nada além do necessário
-- -----------------------------------------------------------------------------
-- `has_table_privilege(papel, tabela, privilégio)` responde se o papel tem
-- a permissão. Confere a camada de GRANT diretamente, sem depender da RLS.
-- O TRUNCATE importa em especial: ele ignora a RLS.
reset role;

do $$
declare
  tabela text;
begin
  foreach tabela in array array['ingredientes', 'despensa', 'receitas', 'ingredientes_receita', 'exclusoes'] loop
    assert not has_table_privilege('authenticated', 'public.' || tabela, 'TRUNCATE'),
      format('authenticated pode dar TRUNCATE em %s', tabela);
    assert not has_table_privilege('anon', 'public.' || tabela, 'SELECT'),
      format('anon pode ler %s', tabela);
  end loop;
  assert not has_table_privilege('authenticated', 'public.exclusoes', 'DELETE'),
    'authenticated pode apagar lápides';
end $$;


-- Chegou aqui: todas as assertions passaram.
select 'RLS: todos os testes passaram ✅' as resultado;

-- Desfaz tudo (usuários e dados de teste).
rollback;
