# Catálogo de receitas (guia)

Uma lista de receitas que vem **dentro do app**, igual para todos, para que
quem acabou de chegar já receba sugestões. Analogia: o catálogo é uma ROM; as
receitas do usuário (Dexie) são a RAM.

As receitas aparecem na tela "Sugestões", com a etiqueta "Catálogo".

## Arquivos

| Arquivo | Conteúdo |
|---|---|
| `Receitas/receitas.json` | as 45 receitas |
| `Receitas/fontes.json` | os links de origem, ligados pelo `id` (4 receitas não têm) |
| `src/domain/catalogo.ts` | liga o catálogo aos ingredientes do usuário |
| `src/domain/catalogo.test.ts` | confere os dados e as funções |
| `src/features/sugestoes/dadosDoCatalogo.ts` | carrega os JSONs |

O PDF original fica só na máquina do dono (está no `.gitignore`).

## Formato

```json
{
  "id": "marmita-de-frango-glaceado-oriental-com-arroz-e-brocolis",
  "titulo": "Marmita de frango glaceado oriental com arroz e brócolis",
  "categoria": "Comida",
  "noCatalogo": true,
  "tempo": "45 min",
  "porcoes": "6 porções",
  "incompleta": false,
  "aviso": null,
  "ingredientes": [
    {
      "texto": "1 kg de peito de frango em cubos",
      "itens": [{ "nome": "frango", "quantidade": 1, "unidade": "kg" }]
    }
  ]
}
```

- **`texto`** é a linha original e nunca muda. **`itens`** é a leitura dela.
  Guardar os dois permite conferir um contra o outro a qualquer momento.
- Uma linha pode ter vários itens ("Cebolinha e gergelim") ou nenhum
  ("Espetos de madeira" não é ingrediente).
- **`grupo`** separa as partes da receita ("Massa", "Molho").
- **`noCatalogo: false`**: fica no arquivo, mas não vai para o app. São a
  Margarita (sem ingredientes) e três coletâneas de ideias.
- **`aviso`** diz o que falta nas 14 receitas incompletas.

## Regras da separação

1. **O nome é o que se compra**, sem preparo nem marca: "cenouras médias em
   julienne" → `cenoura`; "suco de 1 limão" → `limão`.
2. **Um nome só por ingrediente**: "molho de soja" → `shoyu`; "mussarela" →
   `muçarela`; "peito de frango" e "frango desfiado" → `frango`.
3. **Unidade no singular**, da lista que está no teste.
4. **Sem quantidade na fonte, sem quantidade aqui.** Nada é inventado.
5. **Alternativas**: vale a primeira ("azeite ou manteiga vegetal" →
   `azeite`). O `texto` mostra as outras.
6. **Opcional** quando a fonte diz. Exceção nossa: `gelo` e "temperos"
   genéricos também são opcionais, para não travar uma sugestão.

## Como o app usa o catálogo

```
Receitas/*.json ─► ligarCatalogo() ─┐
                                    ├─► sugerirReceitas() ─► tela Sugestões
receitas do usuário (Dexie) ────────┘
```

O algoritmo compara ingredientes pelo **id**, e o catálogo só tem **nomes**.
`ligarCatalogo` (`src/domain/catalogo.ts`) faz a ponte: usa o ingrediente que
o usuário já tem ou cria um "virtual", só na memória. Assim o algoritmo é o
mesmo para as duas origens. Analogia: um adaptador de protocolo.

Decisões:

- **Equivalências** (`SERVEM_COMO`): quem tem "peito de frango" ou "molho de
  soja" casa com `frango` e `shoyu`. Valem num sentido só e não alteram o que
  está gravado: `queijo` aceita muçarela, mas `muçarela` não aceita qualquer
  queijo.
- **Repetidos** são juntados: mesma unidade soma; unidades diferentes viram
  texto ("2 colheres de sopa + 60 ml").
- **Só aparece o que usa algo da geladeira.** Senão, receitas de dois
  ingredientes estariam sempre em "Falta pouco".
- **Salvar cria uma cópia com ids novos.** Na nuvem, o id é único entre todos
  os usuários: um id fixo faria a sincronização da segunda pessoa falhar.
- **Receita com o mesmo nome** de uma do usuário some do catálogo. Se ele
  renomear ou apagar a cópia, a do catálogo volta a aparecer.
- **Tempo e porções** mostram o texto original. Os números, usados para
  ordenar e na cópia salva, são aproximados: o tempo soma as etapas citadas, e
  sem rendimento informado a cópia fica com 1 porção (o preparo registra "não
  informado").

## Como acrescentar uma receita

1. Copie uma receita de `receitas.json`, mude o `id` e preencha os campos.
2. Separe cada linha em `itens`, seguindo as regras acima.
3. Se houver link, acrescente-o em `fontes.json` com o mesmo `id`.
4. Rode `npm run test:run`: os testes acusam unidade desconhecida, id
   repetido ou ingrediente escrito de duas formas.

## Exercícios

1. Acrescente uma receita sua ao catálogo.
2. Escreva "colheres de sopa" numa unidade e veja qual teste falha.
3. Tire o filtro de `cobertura > 0` em `sugestoes.ts`. O que muda na tela
   com a geladeira vazia?

## Referências

- JSON: <https://developer.mozilla.org/pt-BR/docs/Learn_web_development/Core/Scripting/JSON>
- Importar JSON no Vite: <https://vite.dev/guide/features.html#json>
