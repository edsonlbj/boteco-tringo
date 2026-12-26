# Catálogo de receitas (guia)

Uma lista de receitas que vem **dentro do app**, igual para todos, para que
quem acabou de chegar já receba sugestões. Analogia: o catálogo é uma ROM; as
receitas do usuário (Dexie) são a RAM.

**Estado:** os dados estão prontos. O app ainda não os usa.

## Arquivos

| Arquivo | Conteúdo |
|---|---|
| `Receitas/receitas.json` | as 45 receitas |
| `Receitas/fontes.json` | os links de origem, ligados pelo `id` (4 receitas não têm) |
| `src/domain/catalogo.test.ts` | confere os dados |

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
      "itens": [{ "nome": "peito de frango", "quantidade": 1, "unidade": "kg" }]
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
   `muçarela`; "frango desfiado" → `peito de frango`.
3. **Unidade no singular**, da lista que está no teste.
4. **Sem quantidade na fonte, sem quantidade aqui.** Nada é inventado.
5. **Alternativas**: vale a primeira ("azeite ou manteiga vegetal" →
   `azeite`). O `texto` mostra as outras.
6. **Opcional** quando a fonte diz. Exceção nossa: `gelo` e "temperos"
   genéricos também são opcionais, para não travar uma sugestão.

## O que falta para usar no app

- Somar as repetições: `shoyu` aparece no tempero e no molho, mas o app
  aceita cada ingrediente uma vez por receita.
- Converter `tempo` e `porcoes` (textos) nos números que o app usa.
- Pôr a unidade no plural ao mostrar ("2 colheres de sopa").
- Ao salvar uma receita do catálogo, gerar **ids novos**: na nuvem, o id é
  único entre todos os usuários.
- Tratar "molho de soja" = "shoyu" e "maisena" = "amido de milho" como
  sinônimos, com cuidado para não duplicar ingredientes já gravados.

## Referências

- JSON: <https://developer.mozilla.org/pt-BR/docs/Learn_web_development/Core/Scripting/JSON>
- Importar JSON no Vite: <https://vite.dev/guide/features.html#json>
