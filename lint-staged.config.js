/**
 * lint-staged.config.js — O que rodar nos arquivos de cada commit
 * ================================================================
 * O lint-staged pega só os arquivos "staged" (os que passaram pelo `git add`)
 * e entrega cada um aos comandos abaixo, conforme a extensão. Quem o chama é
 * o hook .husky/pre-commit.
 *
 * Os comandos de uma lista rodam em ordem. Se um falha, o commit é cancelado
 * e os arquivos voltam a ser o que eram. Se tudo passa, o que o Prettier
 * corrigiu entra no próprio commit, sem precisar de outro `git add`.
 *
 * Guia: docs/qualidade.md
 * Referência: https://github.com/lint-staged/lint-staged#configuration
 */

/** @type {import('lint-staged').Configuration} */
export default {
  // Código: primeiro formata, depois procura problemas. `--deny-warnings`
  // faz um simples aviso também travar (como tratar warning como erro no lint).
  '*.{ts,tsx,js}': ['prettier --write', 'oxlint --deny-warnings'],

  // Estilos, página e configurações: só formatação.
  '*.{css,html,json,jsonc,yml}': 'prettier --write',
}
