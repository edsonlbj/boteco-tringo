# Fase 4: Algoritmo e tela de sugestões (guia de estudo)

Esta é a fase do **MVP**: o app finalmente responde à pergunta que dá sentido
a ele, *"o que dá para cozinhar com o que eu tenho?"*. Ela junta as duas
metades construídas antes: a **geladeira** (Fase 2, o que o usuário tem) e as
**receitas** (Fase 3, o que ele sabe fazer).

A barra de navegação ganha uma terceira tela, **Sugestões**, com dois grupos:

- **✅ Dá para fazer agora**: você tem todos os ingredientes obrigatórios.
- **🛒 Falta pouco**: faltam 1 ou 2, e o cartão diz quais.

---

## 1. Arquivos

```
src/
  domain/
    sugestoes.ts                # o algoritmo (função pura) + datas ISO
    sugestoes.test.ts           # 20 testes unitários
  features/sugestoes/
    TelaSugestoes.tsx           # lê o banco, chama o algoritmo, desenha os grupos
    CartaoSugestao.tsx          # uma receita sugerida (falta, vence, ingredientes)
    TelaSugestoes.test.tsx      # testes de integração (tela + banco falso)
  App.tsx                       # 3ª tela; mapa "id da tela → componente"
  App.test.tsx
```

Fluxo:

```
IndexedDB (despensa, receitas, ingredientes, ingredientesReceita)
  └─► useLiveQuery(carregarSugestoes)          (TelaSugestoes)
        ├─► listarDespensa() + listarReceitas()   (db/, já existiam)
        ├─► hoje = paraDataISO(new Date())
        └─► sugerirReceitas(despensa, receitas, hoje)   (domain/, puro)
              └─► { agora: Sugestao[], faltaPouco: Sugestao[] }
                    └─► <Grupo> ─► <CartaoSugestao> (um por receita)
```

Nenhuma mudança no banco foi necessária. O trabalho das fases anteriores
(ingrediente como **entidade única e compartilhada**) é o que permite
comparar receita e geladeira pelo `id`, sem comparar textos.

---

## 2. O algoritmo (`domain/sugestoes.ts`)

Para cada receita:

1. **Obrigatórios**: os ingredientes que não são opcionais nem básicos (sal,
   água, óleo, açúcar são considerados sempre à mão).
2. **Faltando**: os obrigatórios que não estão na despensa.
3. **Cobertura** = (obrigatórios − faltando) ÷ obrigatórios.
4. **Vencendo**: ingredientes da receita que estão na despensa e vencem entre
   hoje e daqui a 3 dias (os já vencidos não contam).

Depois, agrupa (faltando = 0 → "agora"; 1 a 2 → "falta pouco"; 3 ou mais →
fora) e ordena cada grupo por:

| Critério | Ordem | Por quê |
|---|---|---|
| ingredientes vencendo | mais primeiro | cozinhar antes que estrague |
| cobertura | maior primeiro | mais perto de dar certo |
| tempo de preparo | menor primeiro (sem tempo vai pro fim) | o mais rápido |
| nome | alfabética (pt-BR) | desempate estável |

Os limites (`MAXIMO_FALTANDO = 2`, `DIAS_PERTO_DO_VENCIMENTO = 3`) são
constantes no topo do arquivo: dados separados da lógica.

> A tela para **informar a validade** só chega na Fase 5. Mas o algoritmo já
> sabe usá-la, e os testes já cobrem esse critério com datas fixas.

### Casos de borda que os testes cobrem
- **Divisão por zero**: uma receita só com básicos e opcionais tem 0
  obrigatórios. `0 / 0` em JavaScript dá `NaN` (*Not a Number*), e qualquer
  comparação com `NaN` é falsa, o que bagunçaria a ordenação **sem dar erro**.
  Tratamos à parte: sem obrigatórios, nada falta, então a cobertura é 100%.
- **`Infinity - Infinity` também é `NaN`**: receitas sem tempo usam
  `Infinity` como tempo (para ir para o fim). Por isso a comparação de tempos
  usa `<` e `>`, e não uma subtração.
- Listas vazias, despensa vazia, ingrediente na despensa que nenhuma receita
  usa, viradas de mês/ano e ano bissexto nas datas.

📚 [Array.sort e a função de comparação (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Array/sort) ·
[NaN (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/NaN) ·
[Map (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Map)

### Ordenação com vários critérios
A função de comparação devolve negativo (a antes), positivo (b antes) ou zero
(empate). Cada critério só é consultado se o anterior empatou. É a mesma
ideia de comparar números de vários campos, do mais significativo para o
menos significativo, como comparar `{ano, mês, dia}`.

### Por que `hoje` é um parâmetro?
Se `sugerirReceitas` chamasse `new Date()` lá dentro, o resultado dependeria
do dia em que o teste roda, e um teste que passa hoje poderia falhar amanhã.
Recebendo `hoje` de fora, a função é **pura** e os testes usam uma data fixa
(`'2026-12-06'`). Analogia: no testbench, você controla o clock e os
estímulos; o DUT não lê o relógio da parede.

---

## 3. Tipagem estrutural

O algoritmo espera uma `ReceitaParaSugestao`, declarada no `domain/`. O banco
devolve uma `ReceitaCompleta`, declarada no `db/`. Os dois tipos têm
**exatamente o mesmo formato**, e o TypeScript aceita um no lugar do outro
sem conversão nenhuma.

Isso acontece porque o TypeScript compara tipos pela **estrutura** (os campos
e os tipos dos campos), e não pelo **nome**. Em linguagens como Java ou C#, dois
tipos com nomes diferentes são incompatíveis mesmo que sejam iguais por dentro.

Por que não simplesmente importar `ReceitaCompleta`? Porque o `domain/` **não
pode depender** do `db/` (a regra de arquitetura do projeto). Graças à
tipagem estrutural, cada camada declara o formato de que precisa, e elas se
encaixam.

Analogia: duas `interface`s de SystemVerilog declaradas em pacotes
diferentes, mas com os mesmos sinais e as mesmas larguras. Aqui o
"elaborador" aceita a ligação porque os sinais batem.

📚 [Type compatibility (TypeScript)](https://www.typescriptlang.org/docs/handbook/type-compatibility.html)

---

## 4. Datas: dia × instante, e fuso horário

A validade é guardada como texto ISO `"AAAA-MM-DD"` (decisão da Fase 1). Isso
facilita muito:

- **Comparar**: no formato ISO, a ordem alfabética é a ordem cronológica, então
  `validade <= limite` funciona direto com textos.
- **Hoje**: `paraDataISO(new Date())` usa os getters **locais**
  (`getFullYear`, `getMonth`, `getDate`). Usar `toISOString()` seria um bug:
  ele converte para UTC, e às 22h em Brasília (UTC-3) já é o dia seguinte em
  UTC.
- **Somar dias**: `somarDias` faz a conta em UTC, onde todo dia tem 24 h. No
  fuso local, o dia de início/fim do horário de verão tem 23 ou 25 h.
- **Pegadinha clássica**: `getMonth()` conta de **0** (janeiro) a 11.

📚 [Date (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Date) ·
[Date.UTC (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Date/UTC)

---

## 5. A tela

### Uma consulta, duas tabelas
`TelaSugestoes` usa **um** `useLiveQuery` que lê a despensa e as receitas
juntas (`Promise.all`) e já devolve as sugestões calculadas. Com dois
`useLiveQuery` separados, haveria um instante em que só um terminou de
carregar, e a tela mostraria sugestões erradas (ex.: "falta tudo", porque a
despensa ainda não chegou). E como o `useLiveQuery` observa todas as tabelas
lidas, a tela se atualiza sozinha quando a geladeira **ou** as receitas mudam.
📚 [useLiveQuery](https://dexie.org/docs/dexie-react-hooks/useLiveQuery()) ·
[Promise.all (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Promise/all)

### Mapa de telas no `App`
Com três telas, o ternário `a ? <B /> : <C />` virou um objeto:

```ts
const COMPONENTE_DA_TELA: Record<IdTela, ComponentType> = {
  geladeira: TelaGeladeira,
  receitas: TelaReceitas,
  sugestoes: TelaSugestoes,
}
const Tela = COMPONENTE_DA_TELA[tela]   // ... <Tela />
```

O `Record<IdTela, ...>` obriga a ter uma entrada para **cada** tela da lista
`TELAS`. Esquecer uma é erro de compilação (como a checagem de completude de
um `case` numa FSM). E a variável é `Tela`, com maiúscula: no JSX, `<tela />`
seria lido como uma tag HTML.
📚 [Record (TypeScript)](https://www.typescriptlang.org/docs/handbook/utility-types.html#recordkeys-type) ·
[Nomes de componentes (react.dev)](https://react.dev/learn/your-first-component#naming-a-component)

### `children`
O componente `Mensagem` recebe o texto **entre as tags**
(`<Mensagem>texto</Mensagem>`), pela prop especial `children`.
📚 [Passing JSX as children](https://react.dev/learn/passing-props-to-a-component#passing-jsx-as-children)

### `Intl.ListFormat`
"Falta: Leite e Farinha". Juntar uma lista com vírgulas e um "e" antes do
último item parece simples, mas tem casos (1 item, 2 itens, 3 ou mais). O
navegador já sabe fazer isso em português, sem biblioteca.
📚 [Intl.ListFormat (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Intl/ListFormat)

### Acessibilidade: não depender só de cor ou símbolo
Na lista de ingredientes do cartão, ❌/✅ são decorativos (`aria-hidden`), e o
texto "(falta)" diz a mesma coisa para quem usa leitor de tela.
📚 [aria-hidden (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/Accessibility/ARIA/Attributes/aria-hidden)

---

## 6. Testes

- `domain/sugestoes.test.ts`: o algoritmo, com dados montados por pequenas
  funções "fábrica" (`ing('ovo')`, `receita('Omelete', [ovo, queijo])`,
  `naDespensa(ovo)`). Cada teste mostra só o que importa para ele. Analogia:
  as tasks de geração de estímulo de um testbench.
- `TelaSugestoes.test.tsx`: integração (tela + IndexedDB falso). Não repete
  os casos do algoritmo: confere que a tela lê o banco, agrupa, mostra o que
  falta e **se atualiza** quando a geladeira muda (com `act`, que avisa o
  React de uma mudança vinda de fora). Teste de bloco × teste de sistema.

📚 [act (react.dev)](https://react.dev/reference/react/act)

---

## 7. Lições aprendidas

1. **Componentes devem ser puros (o lint pegou).** A primeira versão da tela
   fazia `const hoje = paraDataISO(new Date())` no corpo do componente. O
   oxlint acusou: `react(purity): Cannot call impure function during render`.
   O corpo de um componente deve desenhar sempre a mesma coisa para as mesmas
   props e o mesmo estado, e o React pode renderizá-lo mais de uma vez (no
   modo de desenvolvimento, faz isso de propósito para revelar esse tipo de
   bug). A leitura do relógio foi para dentro da consulta do `useLiveQuery`,
   que roda num momento bem definido. Analogia: usar uma entrada assíncrona
   direto na lógica combinacional, em vez de amostrá-la num registrador.
   📚 [Components and Hooks must be pure](https://react.dev/reference/rules/components-and-hooks-must-be-pure)
2. **`NaN` não dá erro, só estraga silenciosamente.** `0/0` e
   `Infinity - Infinity` dão `NaN`, e um `sort` com `NaN` na comparação
   produz uma ordem imprevisível, sem nenhuma mensagem. Por isso os testes
   cobrem a receita sem obrigatórios e as receitas sem tempo. Analogia: um
   `X` que se propaga pela simulação sem ninguém olhar.

---

## 8. Exercícios

1. Cadastre "Omelete" (ovo, queijo, cebolinha opcional) e coloque só "ovos"
   na geladeira. Veja a omelete em "Falta pouco". Adicione "queijo" na
   geladeira e volte às sugestões.
2. Mude `MAXIMO_FALTANDO` para 1 em `domain/sugestoes.ts`. Quais testes
   falham? Leia as mensagens, entenda por quê e desfaça.
3. Em DevTools → **Application → IndexedDB → despensa**, edite um item e
   acrescente `validade` com a data de amanhã (`"AAAA-MM-DD"`). Recarregue a
   página (o `useLiveQuery` não enxerga edições feitas pelo DevTools). O que
   muda na tela de sugestões?
4. Acrescente um critério de desempate: entre receitas com a mesma
   cobertura e o mesmo tempo, a que tem **menos** ingredientes vem primeiro.
   Escreva o teste antes (TDD), veja-o falhar, depois implemente.
5. Troque `paraDataISO` por `new Date().toISOString().slice(0, 10)` e
   escreva um teste com `new Date(2026, 11, 6, 23, 0)`. Por que ele falha
   no Brasil, mas passaria em Lisboa?
