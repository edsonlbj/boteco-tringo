/**
 * db/despensa.ts — Acesso à despensa ("Minha geladeira") no banco
 * ================================================================
 * A despensa guarda só o `ingredienteId` de cada item. Para mostrar na tela
 * precisamos também do NOME, que está na tabela de ingredientes. Juntar
 * informações de duas tabelas é o que em SQL se chama de JOIN; no IndexedDB
 * fazemos isso "à mão", buscando os ingredientes pelos ids.
 *
 * Docs:
 *   Dexie bulkGet: https://dexie.org/docs/Table/Table.bulkGet()
 *   Transações:    https://dexie.org/docs/Dexie/Dexie.transaction()
 */
import { agoraISO, novoId } from '../domain/ids'
import type { Id, Ingrediente, ItemDespensa } from '../domain/tipos'
import { db } from './db'
import type { DespensaRemovida } from './desfazer'
import { obterOuCriarIngrediente } from './ingredientes'
import { avisarMudancaLocal } from './mudancas'

/**
 * Um item da despensa já "juntado" com o seu ingrediente: é o formato que a
 * tela usa. Fica aqui (e não em domain/tipos.ts) porque é um formato de
 * CONSULTA, não uma entidade guardada no banco.
 */
export type ItemDaGeladeira = {
  item: ItemDespensa
  ingrediente: Ingrediente
}

/** Resultado de `adicionarNaDespensa`, para a tela saber o que aconteceu. */
export type ResultadoAdicao = {
  ingrediente: Ingrediente
  /** `true` se o ingrediente já estava na despensa (nada foi gravado). */
  jaEstava: boolean
}

/**
 * Coloca um ingrediente na despensa, a partir do nome digitado.
 *
 * 1. Obtém (ou cria) o Ingrediente: "Tomates" e "tomate" dão o mesmo registro.
 * 2. Se ele já estiver na despensa, não duplica: avisa com `jaEstava: true`.
 * 3. Senão, grava o item.
 *
 * Tudo numa transação sobre as DUAS tabelas, para que "procurar e gravar"
 * seja atômico. `obterOuCriarIngrediente` abre a sua própria transação, que
 * o Dexie aninha dentro desta (é permitido porque esta já inclui a tabela
 * de ingredientes em modo 'rw').
 *
 * Rejeita a Promise se o nome não tiver letras nem números.
 */
export async function adicionarNaDespensa(nome: string): Promise<ResultadoAdicao> {
  const resultado = await db.transaction('rw', db.ingredientes, db.despensa, async () => {
    const ingrediente = await obterOuCriarIngrediente(nome)

    const existente = await db.despensa.where('ingredienteId').equals(ingrediente.id).first()
    if (existente) {
      return { ingrediente, jaEstava: true }
    }

    await db.despensa.add({ id: novoId(), ingredienteId: ingrediente.id, atualizadoEm: agoraISO() })
    return { ingrediente, jaEstava: false }
  })
  // Avisa DEPOIS da transação terminar (commit): só então a mudança é real.
  if (!resultado.jaEstava) avisarMudancaLocal()
  return resultado
}

/**
 * Tira um item da despensa. O Ingrediente continua existindo no banco
 * (pode estar em receitas); só deixa de estar "na geladeira".
 *
 * Desde a Fase 6.4, apagar também deixa uma LÁPIDE na tabela `exclusoes`,
 * na mesma transação: sem ela, a próxima sincronização acharia o item na
 * nuvem e o traria de volta. Veja domain/sincronizacao.ts.
 *
 * Devolve a foto do que saiu, para o "Desfazer" (db/desfazer.ts). Se o item
 * já não estava lá (um clique duplo, por exemplo), a foto vem sem itens.
 */
export async function removerDaDespensa(itemId: Id): Promise<DespensaRemovida> {
  return removerItens(() => db.despensa.where('id').equals(itemId).toArray())
}

/**
 * O miolo das duas remoções: acha os itens, tira a foto, apaga e deixa uma
 * lápide para cada um, tudo na mesma transação. `acharItens` é a única parte
 * que muda entre elas, e por isso entra como parâmetro (uma função).
 */
async function removerItens(acharItens: () => Promise<ItemDespensa[]>): Promise<DespensaRemovida> {
  const removida = await db.transaction(
    'rw',
    db.ingredientes,
    db.despensa,
    db.exclusoes,
    async () => {
      const itens = await acharItens()
      const apagadoEm = agoraISO()
      const foto = await juntarIngredientes(itens)
      await db.exclusoes.bulkPut(
        itens.map((item) => ({ tabela: 'despensa' as const, id: item.id, apagadoEm })),
      )
      await db.despensa.bulkDelete(itens.map((item) => item.id))
      return { itens: foto, apagadoEm }
    },
  )
  if (removida.itens.length > 0) avisarMudancaLocal()
  return removida
}

/** Junta cada item com o seu ingrediente (o "JOIN" feito à mão). */
async function juntarIngredientes(itens: ItemDespensa[]): Promise<ItemDaGeladeira[]> {
  // Busca todos os ingredientes de uma vez (mais eficiente que um por um).
  // O resultado vem na MESMA ordem dos ids pedidos, então `ingredientes[i]`
  // corresponde a `itens[i]`.
  const ingredientes = await db.ingredientes.bulkGet(itens.map((item) => item.ingredienteId))

  const juntos: ItemDaGeladeira[] = []
  itens.forEach((item, i) => {
    const ingrediente = ingredientes[i]
    // Se o ingrediente sumiu do banco (não deveria acontecer), pulamos o
    // item em vez de quebrar a tela inteira.
    if (ingrediente) juntos.push({ item, ingrediente })
  })
  return juntos
}

/**
 * Lista os itens da despensa com seus ingredientes, em ordem alfabética.
 *
 * Ordenamos com `localeCompare` em 'pt-BR' para que "Açúcar" fique junto
 * dos "A" (uma comparação simples de códigos de caractere poria as letras
 * acentuadas no fim). `sensitivity: 'base'` também ignora maiúsculas.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/String/localeCompare
 */
export async function listarDespensa(): Promise<ItemDaGeladeira[]> {
  return db.transaction('r', db.ingredientes, db.despensa, async () => {
    const juntos = await juntarIngredientes(await db.despensa.toArray())
    return juntos.sort((a, b) =>
      a.ingrediente.nome.localeCompare(b.ingrediente.nome, 'pt-BR', { sensitivity: 'base' }),
    )
  })
}

/**
 * Define (ou apaga) a validade de um item da despensa (Fase 5).
 *
 * `update` muda só os campos informados, sem regravar o registro inteiro.
 * Passar `validade: undefined` faz o Dexie APAGAR o campo do registro, o que
 * é exatamente "sem validade" (campo opcional ausente).
 * Docs: https://dexie.org/docs/Table/Table.update()
 *
 * Toda alteração também atualiza o `atualizadoEm` (Fase 6). Atenção: aqui o
 * TypeScript NÃO obriga a lembrar disso, porque `update` aceita mudar só
 * alguns campos. Por isso há um teste conferindo o carimbo.
 *
 * @param validade "AAAA-MM-DD", ou `undefined` para tirar a validade
 */
export async function definirValidade(itemId: Id, validade: string | undefined): Promise<void> {
  await db.despensa.update(itemId, { validade, atualizadoEm: agoraISO() })
  avisarMudancaLocal()
}

/**
 * Tira vários ingredientes da despensa de uma vez: usado pelo "Cozinhei!"
 * (Fase 5), para tirar o que a receita gastou. Recebe ids de INGREDIENTES
 * (é o que a sugestão conhece), não de itens da despensa.
 *
 * `where('ingredienteId').anyOf(ids)` usa o índice para achar os itens.
 * Devolve a foto do que saiu, para o "Desfazer" (db/desfazer.ts).
 * Docs: https://dexie.org/docs/WhereClause/WhereClause.anyOf()
 */
export async function removerIngredientesDaDespensa(
  ingredienteIds: readonly Id[],
): Promise<DespensaRemovida> {
  return removerItens(() => db.despensa.where('ingredienteId').anyOf(ingredienteIds).toArray())
}
