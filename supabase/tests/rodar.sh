#!/usr/bin/env bash
# =============================================================================
# Roda os testes do banco (supabase/tests/*.test.sql) no Supabase LOCAL
# =============================================================================
# Pré-requisito: o Supabase local já está de pé, com as migrations aplicadas
# (`supabase start`, que precisa de Docker). No CI isso é feito pelo workflow
# .github/workflows/banco.yml; na sua máquina: `npx supabase start` e depois
# `npm run test:db`.
#
# Analogia com verificação: este script é o "run_regression.sh". Ele acha
# todos os testes, roda um por um e para no primeiro que falhar. O código de
# saída (0 = passou, diferente de 0 = falhou) é o que o GitHub Actions usa
# para pintar o check de ✅ ou ❌.
#
# Por que `psql` e não `supabase test db`? O `supabase test db` espera testes
# no formato pgTAP (que imprime "ok 1", "not ok 2"...). Nossos testes usam
# `assert` do PL/pgSQL e terminam em `rollback`, o que é mais simples e é o
# mesmo arquivo que já rodava à mão no SQL Editor. O `psql` só executa o SQL.
#   psql:  https://www.postgresql.org/docs/current/app-psql.html
#   pgTAP: https://supabase.com/docs/guides/database/extensions/pgtap
# =============================================================================

# Modo "estrito" do bash: `-e` para no primeiro comando que falhar, `-u` acusa
# variável não definida (pega erro de digitação), `-o pipefail` faz um
# `a | b` falhar se `a` falhar. É o "fail fast" de um script de regressão.
set -euo pipefail

# Endereço do Postgres local. A porta 54322 e a senha "postgres" são os
# padrões do `supabase start` (ver "db.port" em supabase/config.jsonc). Não é
# segredo: esse banco só existe dentro da máquina e é descartável.
# A sintaxe ${VAR:-padrão} usa a variável de ambiente se ela existir.
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"

# Pasta deste script, para funcionar de qualquer diretório de onde for chamado.
PASTA="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Glob que não acha nada vira lista vazia (em vez do texto "*.test.sql").
shopt -s nullglob
testes=("$PASTA"/*.test.sql)

if [ ${#testes[@]} -eq 0 ]; then
  echo "Nenhum teste encontrado em $PASTA" >&2
  exit 1
fi

for teste in "${testes[@]}"; do
  echo "▶ $(basename "$teste")"
  # -v ON_ERROR_STOP=1  sem isto o psql segue em frente depois de um erro e
  #                     termina com código 0: um teste falho passaria "verde"!
  #                     Com isto, o primeiro erro (ex.: um `assert` falso)
  #                     aborta e o código de saída vira 3.
  # -q                  modo silencioso (sem ecoar BEGIN, INSERT 0 1...).
  # -X                  ignora um ~/.psqlrc que mude o comportamento.
  # -f                  arquivo a executar.
  psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f "$teste"
done

echo "✅ Todos os ${#testes[@]} teste(s) do banco passaram."
