/**
 * db.ts — O banco de dados local (IndexedDB, via Dexie)
 * ======================================================
 * O app é "local-first": os dados ficam NO APARELHO do usuário, sem servidor.
 * Para isso usamos o IndexedDB, um banco de dados que todo navegador tem.
 *
 * A API nativa do IndexedDB é antiga e verbosa (baseada em eventos). O Dexie
 * é uma biblioteca fina por cima dela, com uma API moderna (Promises,
 * async/await) e boa integração com TypeScript.
 *
 * Conceitos-chave do IndexedDB:
 *   - O banco tem "object stores" (o Dexie as chama de TABELAS).
 *   - Cada registro é um objeto JavaScript (não há colunas fixas, como em SQL).
 *   - Só os campos declarados como ÍNDICE podem ser usados em buscas rápidas
 *     (`where(...)`). Os demais campos são guardados, mas não indexados.
 *   - O schema tem uma VERSÃO. Para mudá-lo no futuro (novo índice, nova
 *     tabela), criamos `db.version(2)` sem apagar a versão 1: o Dexie migra
 *     os dados de quem já tem o app instalado.
 *
 * Analogia com hardware: um índice é como uma CAM/tabela de lookup ao lado
 * da memória principal. Acelera a busca por aquele campo, mas ocupa espaço e
 * precisa ser atualizado a cada escrita. Por isso indexamos só o necessário.
 *
 * Docs:
 *   IndexedDB (MDN):  https://developer.mozilla.org/pt-BR/docs/Web/API/IndexedDB_API
 *   Dexie (início):   https://dexie.org/docs/Tutorial/React
 *   Sintaxe do schema: https://dexie.org/docs/Version/Version.stores()
 */
import Dexie, { type EntityTable, type Table } from 'dexie'
import type { Id, Ingrediente, IngredienteReceita, ItemDespensa, Receita } from '../domain/tipos'

/**
 * Criamos a instância do banco e dizemos ao TypeScript quais tabelas ela tem
 * e o tipo dos registros de cada uma.
 *
 * - `EntityTable<T, 'id'>`: tabela de T cuja chave primária é o campo `id`,
 *   gerado pelo banco. Por isso, ao inserir (`add`), o `id` é opcional.
 * - `Table<T, [Id, Id]>`: tabela cuja chave é um PAR de ids (chave composta).
 *
 * O `as` ("type assertion") diz ao TypeScript: "confie em mim, este objeto
 * também tem estas tabelas". Quem as cria de fato é o `stores()` logo abaixo.
 * Docs: https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#type-assertions
 */
export const db = new Dexie('boteco-tringo') as Dexie & {
  ingredientes: EntityTable<Ingrediente, 'id'>
  despensa: EntityTable<ItemDespensa, 'id'>
  receitas: EntityTable<Receita, 'id'>
  ingredientesReceita: Table<IngredienteReceita, [Id, Id]>
}

/**
 * Schema, versão 1. Em cada string, o PRIMEIRO item é a chave primária e os
 * demais são índices. Símbolos:
 *   ++id     chave primária numérica auto-incrementada (1, 2, 3...)
 *   &campo   índice ÚNICO: o banco recusa dois registros com o mesmo valor
 *   *campo   índice "multiEntry": para campos que são listas; cada item da
 *            lista vira uma entrada no índice (busca "quem tem X na lista")
 *   [a+b]    índice/chave COMPOSTA pelos campos a e b
 *
 * Campos que não aparecem aqui (ex.: `basico`, `modoPreparo`) são gravados
 * normalmente, só não servem para `where()`. Observação: o IndexedDB nem
 * permite indexar booleanos, então `basico` ficaria de fora de qualquer jeito.
 *
 * Consequência prática: acrescentar um campo NÃO indexado a um tipo (como o
 * `ordem` de IngredienteReceita, na Fase 3) não exige versão nova do schema.
 * Só é preciso `db.version(2)` ao criar/remover tabelas ou índices.
 */
db.version(1).stores({
  // Chave normalizada única: impede ingredientes duplicados ("Tomate" e
  // "tomates" são o mesmo registro). `*sinonimos` permite achar "aipim".
  ingredientes: '++id, &nomeNormalizado, *sinonimos',

  // Um item por ingrediente (`&ingredienteId`): a despensa responde "tenho
  // ou não tenho". `validade` indexada para listar o que vence primeiro.
  despensa: '++id, &ingredienteId, validade',

  receitas: '++id, nome, *tags',

  // A chave composta [receitaId+ingredienteId] impede repetir o mesmo
  // ingrediente na mesma receita. Os índices simples permitem as duas
  // perguntas: "ingredientes desta receita?" e "receitas com este ingrediente?".
  ingredientesReceita: '[receitaId+ingredienteId], receitaId, ingredienteId',
})
