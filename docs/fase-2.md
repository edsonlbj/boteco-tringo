# Fase 2: Tela "Minha geladeira" (guia de estudo)

A primeira tela de verdade. O usuário digita um ingrediente, ele vai para a
geladeira (salvo no IndexedDB) e aparece numa lista, de onde pode ser
removido. Os dados continuam lá depois de fechar e reabrir o app.

Esta fase usa tudo o que a Fase 1 construiu: "Tomates" e "tomate" viram o
mesmo item, e "aipim" é reconhecido como a "mandioca" que já estava lá.

---

## 1. Arquivos

```
src/
  db/
    despensa.ts                      # adicionar, remover, listar (com JOIN)
    despensa.test.ts
  features/despensa/
    FormularioAdicionar.tsx          # campo de texto + botão (estado local)
    TelaGeladeira.tsx                # a tela: lista + avisos + formulário
    TelaGeladeira.test.tsx           # testes "como usuário" (tela + banco)
  App.tsx                            # agora mostra a TelaGeladeira
  App.test.tsx
```

Fluxo de uma adição:

```
usuário digita "aipim" + Enter
  └─► FormularioAdicionar  (onSubmit → chama a prop onAdicionar)
        └─► TelaGeladeira.adicionar
              └─► db/despensa.adicionarNaDespensa  (transação)
                    ├─► db/ingredientes.obterOuCriarIngrediente
                    │     └─► domain: chaveDoIngrediente("aipim") = "mandioca"
                    └─► grava em `despensa` (se ainda não estiver lá)
  IndexedDB mudou ─► useLiveQuery roda listarDespensa de novo ─► lista redesenhada
```

---

## 2. Conceitos de React desta fase

### Estado (`useState`)
Um componente é uma função que o React executa de novo a cada mudança.
Variáveis comuns "esquecem" seu valor entre execuções. O `useState` guarda um
valor que sobrevive, e chamar `setValor(...)` faz o React redesenhar.

Analogia: o estado é um registrador dentro do módulo. O JSX é a lógica
combinacional que calcula a saída (a tela) a partir dos registradores e das
entradas (props).

📚 [State: a component's memory](https://react.dev/learn/state-a-components-memory)

### Input controlado
`<input value={texto} onChange={e => setTexto(e.target.value)} />`: o estado
é a fonte da verdade, e o campo só o exibe. Para limpar o campo, basta
`setTexto('')`.
📚 [Controlando um input](https://react.dev/reference/react-dom/components/input#controlling-an-input-with-a-state-variable)

### Formulário e `preventDefault`
Usar `<form onSubmit>` faz o **Enter** enviar, sem código extra. Mas, por
padrão, enviar um form recarrega a página (herança da web antiga). O
`evento.preventDefault()` cancela isso.
📚 [preventDefault (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/API/Event/preventDefault)

### Comunicação filho → pai por props-função
O `FormularioAdicionar` não sabe nada de banco: recebe uma função
`onAdicionar` e a chama com o texto. Quem decide o que fazer é o pai
(`TelaGeladeira`). Analogia: o módulo do formulário tem uma porta de saída
(um "evento"), e quem o instancia liga essa porta onde quiser.
📚 [Passando props](https://react.dev/learn/passing-props-to-a-component) ·
[Respondendo a eventos](https://react.dev/learn/responding-to-events)

### Renderização condicional
- `{aviso && <p>...</p>}`: só desenha se houver aviso.
- `cond ? A : B`: escolhe entre duas saídas. Encadeado, escolhe entre
  "Carregando...", "geladeira vazia" e a lista.

📚 [Conditional rendering](https://react.dev/learn/conditional-rendering)

---

## 3. Dados reativos com `useLiveQuery`

**Nova dependência: `dexie-react-hooks`.** É o pacote oficial do Dexie para
React, com um único hook: `useLiveQuery(consulta)`. Ele:

1. executa a consulta e devolve o resultado (ou `undefined` enquanto carrega);
2. observa as tabelas lidas e roda a consulta de novo quando alguém grava nelas.

Sem ele, cada ação (adicionar, remover) teria que recarregar a lista
manualmente, e seria fácil esquecer um caso. Com ele, a lista é sempre um
reflexo do banco. Analogia: um monitor ligado ao barramento de escrita da
memória, que reage a cada escrita.

📚 [useLiveQuery()](https://dexie.org/docs/dexie-react-hooks/useLiveQuery())

### JOIN "à mão"
A despensa guarda só `ingredienteId`. Para mostrar o nome, `listarDespensa`
busca os ingredientes com `bulkGet(ids)` e junta item + ingrediente. No SQL
seria um `JOIN`; o IndexedDB não tem isso, então fazemos no código.

### Ordenação em português
`'Açúcar'.localeCompare('banana', 'pt-BR', { sensitivity: 'base' })`: ordena
como um humano espera ("Açúcar" no A, maiúsculas e minúsculas juntas). A
comparação padrão (`<`) compara códigos de caractere e poria "Á" depois do "z".
📚 [localeCompare (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/String/localeCompare)

---

## 4. Acessibilidade (e por que ela ajuda os testes)

- `<label htmlFor={id}>` ligado ao `<input id={id}>` (com `useId`): clicar no
  rótulo foca o campo, e o leitor de tela anuncia "Ingrediente".
- `role="status"`: a área de avisos é uma *live region*, e leitores de tela
  anunciam quando o texto muda.
- `aria-label="Remover Tomate"`: o botão mostra só "Remover", mas o nome
  acessível diz **o quê** remover.

Os testes usam exatamente esses nomes (`getByLabelText('Ingrediente')`,
`getByRole('button', { name: 'Remover Tomate' })`). Se a tela for acessível,
é fácil de testar, e vice-versa.
📚 [Acessibilidade (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/Accessibility) ·
[Queries por prioridade](https://testing-library.com/docs/queries/about#priority)

---

## 5. Testes da tela

- **`userEvent`** simula o usuário de verdade: digita tecla por tecla
  (`'Tomates{Enter}'`) e clica.
  📚 [user-event](https://testing-library.com/docs/user-event/intro)
- **`findBy...`** espera o elemento aparecer. É necessário porque o banco
  responde de forma assíncrona. Analogia: `wait until (cond)` com timeout, em
  vez de checar no mesmo ciclo.
  📚 [findBy](https://testing-library.com/docs/dom-testing-library/api-async#findby-queries)
- **`unmount` + `render`** de novo: simula fechar e reabrir a tela, para
  verificar que os dados persistem.
- No `App.test.tsx`, cada teste espera a geladeira terminar de carregar. Sem
  isso, a atualização assíncrona aconteceria depois do fim do teste e o React
  emitiria um aviso.

---

## 6. Lições aprendidas

1. **Mensagens com gênero.** A primeira versão dizia "Tomate adicionado",
   o que fica errado com "Farinha adicionado". Em vez de tentar descobrir o
   gênero de cada ingrediente, a frase foi reescrita de forma neutra: "Farinha
   foi para a geladeira." / "Farinha saiu da geladeira.". Textos com variáveis
   precisam ser pensados para **todos** os valores possíveis, como um teste
   que cobre os dois lados de um mux.
2. **Teste frágil.** Uma versão inicial do teste lia os nomes da lista
   navegando pelo HTML (`item.firstChild.firstChild`). Bastaria mudar a
   estrutura dos `<span>` para o teste quebrar, sem nenhum bug real. Trocamos
   por uma consulta pelo nome acessível dos botões, que é o que o usuário
   percebe. Analogia: checar a saída do DUT pelas portas, e não por um
   caminho hierárquico interno que muda a cada refatoração.

---

## 7. Exercícios

1. Rode `npm run dev`, adicione alguns ingredientes e abra as DevTools
   (F12) → **Application → IndexedDB → boteco-tringo**. Veja as tabelas
   `ingredientes` e `despensa` e como uma aponta para a outra pelo id.
2. Recarregue a página (F5): os itens continuam lá. Agora apague o banco
   pelas DevTools e recarregue de novo.
3. Abra o app em **duas abas**. Adicione um ingrediente numa delas e veja a
   outra se atualizar sozinha: é o `useLiveQuery` funcionando entre abas.
4. Faça o aviso sumir sozinho depois de 3 segundos. Dica: `useEffect` com
   `setTimeout`, e não esqueça de cancelar o timer na função de limpeza.
   📚 [useEffect](https://react.dev/reference/react/useEffect)
