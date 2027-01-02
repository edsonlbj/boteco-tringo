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
 *   Migrações (upgrade): https://dexie.org/docs/Version/Version.upgrade()
 */
import Dexie, { type Table } from 'dexie'
import { agoraISO, novoId } from '../domain/ids'
import { converterDadosV1, type DadosConvertidos, type DadosV1 } from '../domain/migracaoUuid'
import type {
  Exclusao,
  Id,
  Ingrediente,
  IngredienteReceita,
  ItemDespensa,
  Receita,
  TabelaComLapide,
} from '../domain/tipos'

/**
 * Criamos a instância do banco e dizemos ao TypeScript quais tabelas ela tem
 * e o tipo dos registros de cada uma.
 *
 * - `Table<T, Id>`: tabela de T cuja chave primária é um `Id`.
 *   Até a Fase 5 usávamos `EntityTable<T, 'id'>`, que torna o `id` OPCIONAL
 *   ao inserir (`add`), porque quem o gerava era o banco. Desde a Fase 6 o id
 *   é um UUID gerado pelo app (`novoId()`), então ele deve ser OBRIGATÓRIO:
 *   com `Table<T, Id>`, o TypeScript recusa um `add` sem id.
 * - `Table<T, [Id, Id]>`: tabela cuja chave é um PAR de ids (chave composta).
 *
 * O `as` ("type assertion") diz ao TypeScript: "confie em mim, este objeto
 * também tem estas tabelas". Quem as cria de fato é o `stores()` logo abaixo.
 * Docs: https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#type-assertions
 */
export const db = new Dexie('boteco-tringo') as Dexie & {
  ingredientes: Table<Ingrediente, Id>
  despensa: Table<ItemDespensa, Id>
  receitas: Table<Receita, Id>
  ingredientesReceita: Table<IngredienteReceita, [Id, Id]>
  exclusoes: Table<Exclusao, [TabelaComLapide, Id]>
  metadados: Table<Metadado, string>
}

/**
 * Um dado SOBRE o banco, e não do usuário (Fase 6.4). Não é sincronizado.
 *   - `donoDosDados`: o userId da conta dona dos dados deste aparelho (veja
 *     db/donoDoAparelho.ts);
 *   - `conviteDispensadoEm`: quando o usuário tocou em "Agora não" no convite
 *     de login, em ISO (veja db/conviteLogin.ts).
 * Uma tabela chave → valor aceita novos dados sem mudar o schema.
 */
export type Metadado = { chave: 'donoDosDados' | 'conviteDispensadoEm'; valor: string }

/**
 * Schema, versão 1 (Fases 0 a 5). Em cada string, o PRIMEIRO item é a chave primária e os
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
 *
 * As versões antigas NUNCA são apagadas deste arquivo: o Dexie precisa delas
 * para saber de onde partir quando atualiza o banco de quem instalou o app
 * há muito tempo. Analogia: o histórico de revisões de um mapa de
 * registradores, em que cada revisão diz como chegar da anterior.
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

// ---------------------------------------------------------------------------
// Fase 6: ids numéricos (++id) → UUID
// ---------------------------------------------------------------------------
//
// O PROBLEMA: trocar `++id` por `id` muda a CHAVE PRIMÁRIA das tabelas, e o
// IndexedDB não permite isso numa tabela existente (a chave é a estrutura de
// endereçamento do armazenamento). O Dexie recusa com o erro "Not yet
// support for changing primary key".
//
// A SOLUÇÃO, em duas versões (as duas rodam na MESMA transação de
// atualização, então ou tudo dá certo, ou o banco continua na versão 1):
//
//   versão 2: lê as tabelas antigas, converte os dados para o formato novo
//             (função pura `converterDadosV1`) e guarda o resultado numa
//             tabela temporária. As tabelas antigas são apagadas.
//   versão 3: recria as tabelas com a chave nova (`id`, sem `++`), copia os
//             dados da tabela temporária e apaga a temporária.
//
// Analogia: para trocar o esquema de endereçamento de uma memória, copia-se
// o conteúdo para um buffer, reformata-se a memória e restaura-se o conteúdo
// a partir do buffer.
//
// Quem instala o app do zero não passa por nada disso: o Dexie cria direto
// as tabelas da última versão, e as funções de `upgrade` não rodam.
//
// `tx.table('nome')` acessa uma tabela pelo nome dentro da transação de
// atualização. Usamos isso (e não `db.ingredientes`) porque, durante a
// atualização, as tabelas que existem são as do momento da migração.

/** O conteúdo da tabela temporária `migracaoUuid` (um único registro). */
type FotoDaMigracao = { chave: 'dados'; dados: DadosConvertidos }

db.version(2)
  .stores({
    // `null` = apagar a tabela. O Dexie só apaga DEPOIS que o `upgrade`
    // abaixo termina, então ainda dá para ler os dados antigos nele.
    ingredientes: null,
    despensa: null,
    receitas: null,
    ingredientesReceita: null,
    migracaoUuid: 'chave',
  })
  .upgrade(async (tx) => {
    const antigos: DadosV1 = {
      ingredientes: await tx.table('ingredientes').toArray(),
      despensa: await tx.table('despensa').toArray(),
      receitas: await tx.table('receitas').toArray(),
      ingredientesReceita: await tx.table('ingredientesReceita').toArray(),
    }
    const foto: FotoDaMigracao = {
      chave: 'dados',
      dados: converterDadosV1(antigos, novoId, agoraISO()),
    }
    await tx.table('migracaoUuid').add(foto)
  })

db.version(3)
  .stores({
    migracaoUuid: null,
    // Mesmos índices da versão 1; só a chave primária mudou (`id`, sem `++`).
    ingredientes: 'id, &nomeNormalizado, *sinonimos',
    despensa: 'id, &ingredienteId, validade',
    receitas: 'id, nome, *tags',
    ingredientesReceita: '[receitaId+ingredienteId], receitaId, ingredienteId',
  })
  .upgrade(async (tx) => {
    const foto: FotoDaMigracao | undefined = await tx.table('migracaoUuid').get('dados')
    if (!foto) return
    await tx.table('ingredientes').bulkAdd(foto.dados.ingredientes)
    await tx.table('despensa').bulkAdd(foto.dados.despensa)
    await tx.table('receitas').bulkAdd(foto.dados.receitas)
    await tx.table('ingredientesReceita').bulkAdd(foto.dados.ingredientesReceita)
  })

// ---------------------------------------------------------------------------
// Fase 6.4: tabela de lápides (exclusões) para a sincronização
// ---------------------------------------------------------------------------
//
// Uma tabela NOVA: só isso. As outras não mudam, então não há `upgrade`
// (nenhum dado precisa ser convertido). Quem estava na versão 3 ganha a
// tabela vazia; quem instala do zero já nasce com ela.
//
// Chave composta [tabela+id]: a mesma lápide registrada duas vezes (apagar,
// recriar com o mesmo id, apagar de novo) ocupa uma linha só, e o `put`
// atualiza o `apagadoEm`. Veja db/lapides.ts e domain/sincronizacao.ts.
db.version(4).stores({
  exclusoes: '[tabela+id]',
})

// Fase 6.4: tabela de metadados (o dono dos dados deste aparelho).
// Mais uma tabela nova, sem conversão de dados: nenhum `upgrade`.
db.version(5).stores({
  metadados: 'chave',
})
