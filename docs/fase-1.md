# Fase 1: Modelo de dados e normalização (guia de estudo)

Nesta fase não há nada novo na tela. Construímos a **fundação** que as
próximas fases vão usar: o formato dos dados, as regras para reconhecer que
"Tomates" e "tomate" são o mesmo ingrediente, e o banco de dados local.

É como fazer o RTL de um bloco e o testbench dele antes de integrá-lo no
chip: o bloco foi verificado isoladamente e só depois ganha uma "tela".

---

## 1. Arquivos criados

```
src/
  domain/                      # lógica pura (sem React, sem banco)
    tipos.ts                   # o modelo de dados (tipos TypeScript)
    normalizacao.ts            # texto → forma canônica (acentos, plural)
    normalizacao.test.ts
    ingredientes.ts            # sinônimos, básicos, criar/achar ingrediente
    ingredientes.test.ts
  db/                          # banco de dados local
    db.ts                      # schema do Dexie (tabelas e índices)
    ingredientes.ts            # buscar / obter-ou-criar ingrediente
    ingredientes.test.ts
  test/setup.ts                # + IndexedDB falso para os testes
```

A regra de dependência é de mão única:

```
UI (fases 2+)  ──►  db/  ──►  domain/
      └──────────────────────►  domain/
```

O `domain/` não importa nada de `db/` nem de React. Por isso os testes de
`domain/` são simples: entrada → saída, sem preparar banco nem tela.

---

## 2. O modelo de dados (`domain/tipos.ts`)

| Tipo | O que representa |
|---|---|
| `Ingrediente` | Um ingrediente "do mundo" (tomate, mandioca). Único e compartilhado. |
| `ItemDespensa` | "Eu tenho este ingrediente" (quantidade e validade opcionais). |
| `Receita` | Nome, modo de preparo, porções, tempo, tags. |
| `IngredienteReceita` | Liga receita ↔ ingrediente (relação muitos-para-muitos). |

**Decisão importante:** a despensa e as receitas **não guardam o nome** do
ingrediente, e sim o `ingredienteId`. Comparar textos livres ("Tomate" vs
"tomates") seria frágil. Comparar ids é exato.

Conceitos de TypeScript usados:
- `type X = { ... }`: o formato de um objeto. Só existe na checagem e some
  no JavaScript final. 📚 [Object types](https://www.typescriptlang.org/docs/handbook/2/objects.html)
- `campo?: tipo`: campo opcional.
- `Omit<Ingrediente, 'id'>`: "Ingrediente sem o campo id", para um registro
  que ainda não foi salvo. 📚 [Utility types](https://www.typescriptlang.org/docs/handbook/utility-types.html)
- `import type`: importa só o tipo. 📚 [Type-only imports](https://www.typescriptlang.org/docs/handbook/modules/reference.html#type-only-imports-and-exports)

A validade é texto `"AAAA-MM-DD"`, não um `Date`. Texto ISO ordena certo como
string, vira JSON sem conversão e não sofre com fuso horário.

---

## 3. Normalização (`domain/normalizacao.ts`)

`normalizarNome("  Grãos-de-Bico ")` → `"grao de bico"`, em etapas:

1. minúsculas
2. sem acentos: `normalize('NFD')` separa "ã" em "a" + "~", e a regex
   `/\p{M}/gu` apaga as marcas.
   📚 [String.normalize](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/String/normalize)
3. o que não for letra nem número vira espaço (hífen, vírgula...)
4. espaços repetidos colapsados
5. cada palavra no singular, com uma **tabela de regras** (`oes→ao`,
   `res→r`, `s→""`...) aplicadas por **prioridade**: a primeira que casar
   vence. Se a regra genérica `s→""` viesse primeiro, "limoes" viraria
   "limoe". É o mesmo cuidado de um encoder de prioridade.

📚 [Expressões regulares (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Guide/Regular_expressions)

**Limitação conhecida (de propósito):** a singularização é uma heurística, não
um dicionário. Ela erra casos raros: "meses" vira "mese", e "lebres" vira
"lebr". Para palavras que terminam em "s" no singular há uma lista de exceções
(`PALAVRAS_INVARIAVEIS`: brócolis, ananás, lápis...). Quando aparecer um
erro real, a correção é acrescentar a palavra na lista **e um teste**.

## 4. Sinônimos e básicos (`domain/ingredientes.ts`)

- **Sinônimos** ficam em grupos, e o primeiro nome do grupo é o canônico:
  `['mandioca', 'aipim', 'macaxeira']`. `chaveDoIngrediente('Aipins')`
  devolve `'mandioca'`.
- **Básicos** (sal, água, óleo, açúcar) recebem `basico: true` e, na Fase 4,
  serão considerados sempre disponíveis.
- **Dados separados da lógica:** para acrescentar um sinônimo ou um básico,
  basta editar a lista, sem mexer nas funções.

A "chave" de um ingrediente (`nomeNormalizado`) é o resultado da normalização
com o sinônimo já resolvido. Duas grafias do mesmo ingrediente têm a mesma
chave, e é por ela que o banco impede duplicatas.

---

## 5. O banco de dados (`db/`)

### IndexedDB e Dexie
O **IndexedDB** é um banco de dados que todo navegador tem. Os dados ficam no
aparelho do usuário: é o que torna o app *local-first*. A API nativa é
verbosa, então usamos o **Dexie**, uma camada fina com `async/await` e tipos.

📚 [IndexedDB (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/API/IndexedDB_API) ·
[Dexie](https://dexie.org/docs/Tutorial/React)

### O schema

```ts
db.version(1).stores({
  ingredientes:        '++id, &nomeNormalizado, *sinonimos',
  despensa:            '++id, &ingredienteId, validade',
  receitas:            '++id, nome, *tags',
  ingredientesReceita: '[receitaId+ingredienteId], receitaId, ingredienteId',
})
```

| Símbolo | Significado |
|---|---|
| `++id` | chave primária auto-incrementada |
| `&campo` | índice **único** (o banco recusa valores repetidos) |
| `*campo` | índice **multiEntry**: cada item de uma lista vira uma entrada |
| `[a+b]` | chave/índice **composto** |

Só campos indexados podem ser usados em `where()`. Um índice é como uma CAM ao
lado da memória: acelera a busca, mas custa espaço e escrita, então indexamos
só o necessário.

A **versão** do schema importa: quando precisarmos mudar o schema, criaremos
`db.version(2)`, e o Dexie migra os dados de quem já usa o app. Nunca se
edita uma versão já publicada.
📚 [Version.stores()](https://dexie.org/docs/Version/Version.stores())

### Promises, async/await
Operações de banco são **assíncronas**: a função devolve uma `Promise` (um
valor que chega "depois"), e `await` espera por ele sem travar a tela.
Analogia: disparar uma transação no barramento e aguardar o handshake.
📚 [Promises (MDN)](https://developer.mozilla.org/pt-BR/docs/Learn/JavaScript/Asynchronous/Promises)

### Transação e condição de corrida
`obterOuCriarIngrediente` faz "procura; se não achou, cria". Sem cuidado,
duas chamadas simultâneas com "cebola" poderiam **ambas** não achar e
**ambas** criar: uma *race condition*, como um read-modify-write sem lock.
A `db.transaction('rw', ...)` torna as duas etapas atômicas. O teste
"não duplica quando chamado várias vezes ao mesmo tempo" verifica isso.
O índice único `&nomeNormalizado` é a segunda linha de defesa: mesmo um
código com bug não consegue gravar a duplicata.
📚 [Dexie.transaction()](https://dexie.org/docs/Dexie/Dexie.transaction())

---

## 6. Testes

- **`it.each`** roda o mesmo teste com uma tabela de entradas (teste
  dirigido por vetores). 📚 [test.each](https://vitest.dev/api/#test-each)
- **Testes assíncronos**: `it('...', async () => { await ... })`.
- **Testar erro**: `expect(() => f()).toThrow()` para funções síncronas e
  `await expect(promessa).rejects.toThrow()` para Promises.
  📚 [rejects](https://vitest.dev/api/expect.html#rejects)
- **IndexedDB falso**: o jsdom não tem IndexedDB, então `src/test/setup.ts`
  carrega o [fake-indexeddb](https://github.com/dumbmatter/fakeIndexedDB),
  uma implementação em memória. É como usar um modelo comportamental de
  memória no lugar da SRAM real.
- **Reset entre testes**: os testes de `db/` esvaziam as tabelas no
  `beforeEach`. Sem isso, um teste veria os registros do anterior.

---

## 7. Dependências adicionadas

| Pacote | Tipo | Por quê |
|---|---|---|
| `dexie` | dependência do app | acesso ao IndexedDB (já previsto na stack) |
| `fake-indexeddb` | só desenvolvimento | IndexedDB em memória para os testes |

---

## 8. Exercícios

1. Acrescente o grupo de sinônimos `['abobrinha', 'abobrinha italiana']` em
   `ingredientes.ts` e escreva o teste correspondente. Rode `npm test` e veja
   o teste ficar vermelho antes da mudança e verde depois.
2. Encontre uma palavra que a singularização erra (dica: "lebres"). Escreva
   primeiro um teste que falha e depois corrija (lista de exceções ou regra
   nova). Isso é TDD: o teste vem antes da correção.
3. Em `db/ingredientes.ts`, remova temporariamente o `db.transaction(...)`
   (chame direto o corpo da função) e rode os testes. O teste de chamadas
   simultâneas deve falhar. Depois, desfaça a mudança. É uma forma de
   "mutação": provar que o teste realmente detecta o bug que deveria pegar.
4. Abra o app (`npm run dev`), as DevTools do navegador (F12) →
   **Application → IndexedDB**. Por enquanto o banco nem aparece, porque nada
   o usa ainda. Volte aqui na Fase 2 e veja as tabelas.
