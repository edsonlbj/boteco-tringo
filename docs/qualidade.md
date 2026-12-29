# Hooks de qualidade: Prettier, oxlint, husky e lint-staged (guia de estudo)

Este guia explica o que roda sozinho quando você faz `git commit` e
`git push`, e o que fazer quando um deles é barrado.

---

## 1. O que é um hook do git

Um **hook** é um script que o git executa num momento definido. Se o script
termina com erro (código de saída diferente de 0), o git cancela a operação.

É como um *gate* de check-in: o código não entra no repositório sem passar
pelo lint, em vez de alguém descobrir o erro na regressão da noite.

| Momento | O que roda | O que barra |
|---|---|---|
| `git commit` ([`.husky/pre-commit`](../.husky/pre-commit)) | Prettier e oxlint nos arquivos do commit; `typecheck` no projeto inteiro | Erro de sintaxe, aviso do lint, erro de tipo |
| `git push` ([`.husky/pre-push`](../.husky/pre-push)) | `npm run test:run` | Teste falhando |
| Pull Request ([`ci.yml`](../.github/workflows/ci.yml)) | Lint, formatação, testes e build | Qualquer um deles falhando |

Os testes levam cerca de 10 segundos. Num commit, isso incentivaria a pular o
hook; por isso ficam no push.

---

## 2. As ferramentas

- **oxlint** procura **problemas** (variável não usada, hook do React mal
  usado). É o lint de RTL. Os avisos também barram (`--deny-warnings`).
- **Prettier** cuida só da **aparência** (aspas, quebras de linha). Ele não
  avisa: reescreve o arquivo. Ninguém mais discute estilo na revisão.
- **husky** liga os hooks. O git procura hooks em `.git/hooks/`, pasta que não
  é versionada. O husky aponta o git para `.husky/`, que é.
- **lint-staged** entrega às ferramentas só os arquivos que passaram pelo
  `git add`, e inclui no commit o que o Prettier corrigiu.

**E o ESLint?** Faz o mesmo papel do oxlint, que já estava no projeto e é
muito rápido. Ter os dois seria manter duas listas de regras sobrepostas. Só
valeria a pena por um plugin que o oxlint não ofereça.

### Arquivos

```
.husky/pre-commit         # o que roda no commit
.husky/pre-push           # o que roda no push
lint-staged.config.js     # qual comando para qual extensão
.prettierrc.json          # estilo
.prettierignore           # o que não formatar
.git-blame-ignore-revs    # commits de formatação que o blame deve pular
```

No `package.json`:

- `prepare`: o npm roda este script sozinho depois do `npm install`. É ele que
  ativa o husky, então quem clona o projeto já recebe os hooks.
- `format` / `format:check`: formata tudo / só verifica (usado no CI).
- O Prettier tem a versão **exata** (sem `^`): uma versão nova pode formatar
  diferente, e o CI acusaria arquivos em que ninguém mexeu.

### Escolhas de estilo (`.prettierrc.json`)

JSON não aceita comentários, então o porquê fica aqui. `semi: false` (sem
ponto e vírgula) e `singleQuote: true` (aspas simples) eram o estilo do
projeto. `printWidth: 100` foi medido: era a largura que menos mudava o código.

| Largura | Arquivos alterados (de 74) | Linhas de diff |
|---|---|---|
| 80 (padrão) | 60 | 2.891 |
| 90 | 52 | 1.453 |
| **100** | **32** | **577** |

---

## 3. Quando o commit é barrado

1. Leia a mensagem: ela diz qual comando falhou e em qual linha.
2. Corrija, faça `git add` de novo e repita o `git commit`.

Para rodar as mesmas verificações à mão:

```bash
npm run format      # formata tudo
npm run lint        # oxlint
npm run typecheck   # tipos
```

### Pular o hook

`git commit --no-verify` (ou `git push --no-verify`) pula tudo. Serve para uma
emergência, não para o dia a dia. Como o hook pode ser pulado, **quem garante
a qualidade é o CI**; o hook só avisa mais cedo.

### `npx: command not found` ao commitar

Acontece em programas gráficos, que não carregam o nvm. O husky lê um arquivo
da **sua máquina** (fora do repositório) antes de cada hook. Crie-o uma vez:

```bash
mkdir -p ~/.config/husky
cat > ~/.config/husky/init.sh <<'FIM'
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
FIM
```

### Limite conhecido

O `typecheck` lê os arquivos como estão no disco, não como estão no commit. Se
você adicionar só parte das mudanças, ele pode passar por causa de um arquivo
que ficou de fora. O CI, que só enxerga o que foi enviado, pega esse caso.

---

## 4. Lição: formatação em commit separado

A formatação inicial mudou 29 arquivos. Misturada com outra mudança, ninguém
conseguiria revisá-la. Ela foi para um commit só dela, e a prova de que nada
mudou no app foi comparar o `vite build` de antes e depois: arquivos idênticos.
É uma checagem de equivalência (LEC), como entre o RTL e a netlist.

Esse commit também apareceria como "autor" de centenas de linhas no
`git blame`. O `.git-blame-ignore-revs` resolve; ative na sua máquina com:

```bash
git config blame.ignoreRevsFile .git-blame-ignore-revs
```

O arquivo guarda o hash do commit. Por isso, PRs assim precisam entrar com
**merge commit**: "squash" e "rebase" criam commits novos, com outro hash.

---

## 5. Exercícios

1. Escreva uma linha com aspas duplas e ponto e vírgula, faça o commit e veja
   com `git show` como ela ficou.
2. Num branch de teste, escreva `const x: number = 'a'` e tente commitar. Qual
   dos três comandos barrou?
3. Rode `git blame src/db/sync.ts` com e sem
   `--ignore-revs-file .git-blame-ignore-revs` e compare.

---

## Referências

- Git hooks: https://git-scm.com/book/pt-br/v2/Customizing-Git-Git-Hooks
- husky: https://typicode.github.io/husky/
- lint-staged: https://github.com/lint-staged/lint-staged
- Prettier, opções: https://prettier.io/docs/options
- Prettier e linters: https://prettier.io/docs/integrating-with-linters
- oxlint: https://oxc.rs/docs/guide/usage/linter
- `git blame`: https://git-scm.com/docs/git-blame
