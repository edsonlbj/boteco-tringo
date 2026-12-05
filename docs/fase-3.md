# Fase 3: Cadastro de receitas (guia de estudo)

Nesta fase o app ganha uma segunda tela, **Receitas**, e uma barra de
navegação para alternar entre ela e a **Geladeira**. Na tela de receitas o
usuário cadastra, edita e exclui receitas. Cada receita tem nome, porções,
tempo, etiquetas, modo de preparo e uma lista de ingredientes (com
quantidade, unidade e a marcação "opcional").

O ponto mais importante: os ingredientes das receitas são os **mesmos
registros** dos ingredientes da geladeira. Os "Ovos" de uma receita e o
"ovo" da geladeira apontam para o mesmo `id`. É isso que vai permitir, na
Fase 4, comparar receitas com a despensa para sugerir o que cozinhar.

---

## 1. Arquivos

```
src/
  domain/
    receitas.ts                 # textos do formulário → receita válida (ou erros)
    receitas.test.ts
    tipos.ts                    # + campo `ordem` em IngredienteReceita
  db/
    receitas.ts                 # salvar (criar/editar), excluir, listar (JOIN de 3 tabelas)
    receitas.test.ts
    ingredientes.ts             # + listarIngredientes (para as sugestões)
  components/
    Aviso.tsx                   # área de avisos, extraída da TelaGeladeira
  features/receitas/
    FormularioReceita.tsx       # formulário com lista dinâmica de ingredientes
    CartaoReceita.tsx           # uma receita na lista (+ confirmação de exclusão)
    TelaReceitas.tsx            # a tela: lista ↔ formulário
    TelaReceitas.test.tsx
  App.tsx                       # navegação entre as telas
  App.test.tsx
```

Fluxo de um cadastro:

```
usuário preenche o formulário e clica em "Salvar receita"
  └─► FormularioReceita.enviar
        └─► domain: validarReceita(campos)          (função pura)
              ├─ { ok: false, erros } ─► mostra a lista de erros (role="alert")
              └─ { ok: true, receita } ─► onSalvar(receita)
                    └─► TelaReceitas.salvar
                          └─► db: salvarReceita     (transação em 3 tabelas)
                                ├─► grava/atualiza em `receitas`
                                ├─► obterOuCriarIngrediente (para cada um)
                                └─► grava as ligações em `ingredientesReceita`
  IndexedDB mudou ─► useLiveQuery roda listarReceitas de novo ─► lista redesenhada
```

---

## 2. Validação: do texto digitado à receita

Tudo o que vem de um `<input>` é **texto**, inclusive números. A função
`validarReceita` (em `domain/`) recebe os textos e devolve **ou** a receita
pronta, **ou** a lista de erros. Ela é pura, então os testes não precisam de
tela nem de banco.

### Números no formato brasileiro
`Number('1,5')` dá `NaN`, porque o JavaScript só entende ponto decimal. E
`Number('')` dá `0`, o que transformaria um campo vazio em zero. Por isso
existe `lerNumero`, que aceita `"1,5"`, `"1.5"` e `"1/2"` e diferencia
**vazio** (`'vazio'`) de **inválido** (`'invalido'`). O caminho inverso,
`formatarNumero`, preenche o formulário na edição (`1.5` → `"1,5"`).
📚 [Number (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Number) ·
[Expressões regulares (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Guide/Regular_expressions)

### Ingrediente repetido
"Tomate" e "Tomates", ou "Mandioca" e "Aipim", têm a mesma **chave**
(`chaveDoIngrediente`, da Fase 1). A validação acusa a repetição com uma
mensagem que cita os dois nomes e a linha. O banco também recusaria (a chave
composta `[receitaId+ingredienteId]` não aceita duplicata), mas é melhor
avisar o usuário com uma mensagem clara do que mostrar um erro do banco.

### Todos os erros de uma vez
A validação não para no primeiro problema: junta todos numa lista, para o
usuário corrigir tudo de uma vez. É como um relatório de lint, que lista
todas as violações e não só a primeira.

### União discriminada
```ts
type ResultadoValidacao =
  | { ok: true; receita: RascunhoReceita }
  | { ok: false; erros: string[] }
```
O campo `ok` diz qual das duas formas o objeto tem. Depois de
`if (resultado.ok)`, o TypeScript **sabe** que `resultado.receita` existe.
Ler `resultado.receita` sem checar `ok` é erro de compilação. Analogia: o bit
de `valid` de um barramento, só que aqui o compilador garante que ninguém lê
o payload sem olhar o bit. A `TelaReceitas` usa a mesma ideia para os seus
modos (`lista`, `nova`, `editando` + a receita).
📚 [Discriminated unions](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#discriminated-unions)

---

## 3. Banco: uma receita em três tabelas

| Tabela | O que guarda |
|---|---|
| `receitas` | nome, porções, tempo, tags, modo de preparo |
| `ingredientes` | os ingredientes, **compartilhados** com a despensa |
| `ingredientesReceita` | uma linha por ingrediente usado (receitaId, ingredienteId, quantidade, unidade, opcional, ordem) |

- **Transação**: `salvarReceita` e `excluirReceita` mexem em várias tabelas
  dentro de uma transação. Se algo falhar no meio, nada é gravado (há um
  teste para isso: um ingrediente inválido no meio da lista desfaz tudo).
- **Editar = apagar as ligações antigas e gravar as novas.** É mais simples
  e menos sujeito a erro do que calcular o que entrou, saiu ou mudou.
- **Campo `ordem`**: sem ele, os ingredientes viriam na ordem da chave do
  banco, ou seja, na ordem em que cada ingrediente foi **criado** no app, e
  não na ordem da receita. Como `ordem` não é um índice, **o schema não
  precisou de versão nova**. `db.version(2)` só é necessário para criar ou
  remover tabelas e índices.
- **JOIN de três tabelas**: `listarReceitas` lê receitas e ligações, busca os
  ingredientes de uma vez com `bulkGet` e agrupa tudo com `Map`.

📚 [Dexie: transações](https://dexie.org/docs/Dexie/Dexie.transaction()) ·
[Map (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Map)

---

## 4. Conceitos de React desta fase

### Lista dinâmica de campos e a prop `key`
As linhas de ingrediente ficam num estado do tipo lista. Cada linha tem uma
`chave` única (um contador), usada como `key`. Usar a **posição** como key
daria um bug: removendo a 1ª linha, o React acharia que a última sumiu, e o
texto poderia "pular" de linha. O teste "remove uma linha de ingrediente sem
misturar o texto das outras" cobre esse caso.
📚 [Por que o React precisa de keys](https://react.dev/learn/rendering-lists#why-does-react-need-keys)

### Imutabilidade
`linhas[0].nome = 'x'` **não** redesenha a tela. Sempre criamos uma lista
nova (`map`, `filter`, `[...atuais, nova]`) e a passamos ao `setLinhas`.
📚 [Atualizando listas no estado](https://react.dev/learn/updating-arrays-in-state)

### `set` com função e inicializador preguiçoso
- `setLinhas((atuais) => [...atuais, novaLinha()])`: "a partir do valor
  atual, calcule o próximo". É o jeito seguro quando o novo valor depende do
  anterior.
- `useState(() => valorInicialCaro())`: a função só roda na primeira
  renderização.

📚 [useState](https://react.dev/reference/react/useState)

### Resetar um componente com `key`
O formulário recebe `key={id da receita}`. Quando a key muda, o React
descarta o formulário antigo e cria um novo. Sem isso, editar a receita A,
cancelar e editar a B poderia mostrar os campos de A.
📚 [Resetting state with a key](https://react.dev/learn/preserving-and-resetting-state#option-2-resetting-state-with-a-key)

### Componente compartilhado
A área de avisos já existia na `TelaGeladeira`. Quando a tela de receitas
precisou da mesma coisa, ela virou o componente `components/Aviso.tsx`, em vez
de ser copiada. Regra prática: na primeira vez, escreva onde precisa; na
segunda, extraia.

### Navegação sem roteador
Com duas telas, um `useState` com a tela atual resolve. Apps maiores usam um
roteador (ex.: React Router), que dá um endereço a cada tela e faz o botão
"voltar" funcionar. Fica para quando houver necessidade.

---

## 5. HTML útil (e nativo)

- `<datalist>`: sugestões ao digitar o nome do ingrediente, sem biblioteca.
  📚 [datalist (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/datalist)
- `<fieldset>` + `<legend>`: agrupa os campos de ingredientes.
  📚 [fieldset (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/fieldset)
- `<details>` + `<summary>`: abre e fecha o modo de preparo, sem estado.
  📚 [details (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/details)
- `inputMode="decimal"`: teclado numérico no celular, num campo de texto.
  📚 [inputmode (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/HTML/Global_attributes/inputmode)
- `type="button"` nos botões que não salvam: dentro de um `<form>`, um
  `<button>` sem tipo é `submit`. Sem isso, "Cancelar" também salvaria.
- `aria-current="page"` no botão da tela atual, e a variante do Tailwind
  `aria-[current=page]:bg-orange-700` para destacá-lo.
  📚 [aria-current (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/Accessibility/ARIA/Attributes/aria-current) ·
  [Tailwind: estados ARIA](https://tailwindcss.com/docs/hover-focus-and-other-states#aria-states)

---

## 6. Lições aprendidas

1. **`*/` dentro de um comentário.** Um comentário de bloco dizia
   "testados em `features/*/Tela*.test.tsx`". O `*/` no meio do caminho
   **fecha o comentário**, e o resto da linha virou código inválido: o arquivo
   de teste nem compilou (`PARSE_ERROR: Unexpected token`). Comentários
   `/* ... */` não podem conter `*/`. Analogia: um delimitador que aparece
   dentro do próprio payload sem escape, como um byte de fim de quadro no meio
   dos dados.
2. **`type="number"` não é o campo ideal para números.** Ele trata a vírgula
   de modo diferente em cada navegador, e a roda do mouse altera o valor sem
   querer. Usamos `type="text"` + `inputMode` + a nossa validação.
3. **`crypto.randomUUID()` só existe em contexto seguro** (https ou
   localhost). Abrindo o app pelo IP da rede local, para testar no celular,
   ele seria `undefined`. Para as keys das linhas, um contador simples basta.
4. **Classes do Tailwind em conflito.** A primeira versão tinha uma constante
   de classes com `w-full`, e o campo de quantidade acrescentava `w-20`. Com
   `className="... w-full w-20"`, **não** vence a última escrita, e sim a que
   vem por último no CSS gerado, uma ordem que não controlamos. A largura saiu
   da constante, e cada campo declara a sua. Analogia: dois drivers no mesmo
   fio. O resultado depende de quem "ganha", e o certo é haver um só driver.
   📚 [Tailwind: conflitos de estilo](https://tailwindcss.com/docs/styling-with-utility-classes#managing-style-conflicts)

---

## 7. Exercícios

1. Cadastre uma receita com "Ovos" e depois adicione "ovo" na geladeira. Em
   DevTools → **Application → IndexedDB**, confira que existe **um** só
   ingrediente, e que `despensa` e `ingredientesReceita` apontam para o
   mesmo `ingredienteId`.
2. Tente salvar uma receita com "Tomate" e "tomates". Leia a mensagem de erro
   e encontre, em `domain/receitas.ts`, a linha que a gera.
3. Escreva um teste em `domain/receitas.test.ts` para uma fração com espaços
   e vírgula, como `"1 / 2"` ou `"0,25"`. Ele passa? Por quê?
4. Faça o tempo aparecer como "1 h 30 min" quando passar de 60 minutos.
   Dica: crie uma função pura em `domain/` e teste-a antes de usá-la no
   `CartaoReceita`.
5. Use `<input type="number">` no lugar do campo de porções, abra o app no
   navegador e tente digitar "1,5" e girar a roda do mouse sobre o campo.
   Depois, desfaça a mudança.
