/**
 * db/desfazer.ts — Devolve ao banco o que o usuário acabou de apagar
 * ===================================================================
 * Quem apaga (`removerDaDespensa`, `removerIngredientesDaDespensa`,
 * `excluirReceita`) devolve uma FOTO do que saiu. A tela guarda a foto
 * enquanto mostra o botão "Desfazer" e, se ele for usado, a entrega a uma das
 * funções daqui.
 * Analogia: um checkpoint tirado logo antes da escrita, para o rollback.
 *
 * Por que não basta gravar a foto de volta? Porque entre o "apagar" e o
 * "desfazer" a sincronização (Fase 6.4) pode ter rodado:
 *
 *   1. A LÁPIDE pode já estar na nuvem, e lá ela não se apaga. Ela mata todo
 *      registro com carimbo mais antigo OU IGUAL. Por isso o registro volta
 *      com um carimbo MAIS NOVO que ela: para a regra "a última escrita
 *      vence", desfazer é uma edição feita depois da exclusão.
 *   2. O INGREDIENTE pode ter sido fundido com outro de mesmo nome, vindo de
 *      outro aparelho, e o id da foto não existir mais. Nesse caso
 *      procuramos o ingrediente pelo nome.
 *   3. O registro (ou outro igual) pode já ter VOLTADO. Então não mexemos: o
 *      que está no banco é mais recente que a foto. Isso também torna
 *      inofensivo um clique duplo em "Desfazer" (operação idempotente).
 *
 * Docs: https://dexie.org/docs/Dexie/Dexie.transaction()
 */
import { agoraISO, carimboDepoisDe } from '../domain/ids'
import type { Id, Ingrediente, IngredienteReceita } from '../domain/tipos'
import { db } from './db'
// `import type`: só os TIPOS, que somem na compilação. Assim este arquivo não
// depende de despensa.ts nem de receitas.ts quando o app roda.
import type { ItemDaGeladeira } from './despensa'
import { obterOuCriarIngrediente } from './ingredientes'
import { avisarMudancaLocal } from './mudancas'
import type { ReceitaCompleta } from './receitas'

/** Foto do que saiu da despensa (um item, ou vários no "Cozinhei!"). */
export type DespensaRemovida = {
  itens: ItemDaGeladeira[]
  /** O carimbo das lápides deixadas pela remoção. */
  apagadoEm: string
}

/** Foto de uma receita excluída, com os ingredientes dela. */
export type ReceitaExcluida = ReceitaCompleta & { apagadoEm: string }

/**
 * O id atual de um ingrediente da foto: o mesmo, se ele ainda existe; senão,
 * o do ingrediente com o mesmo nome (criado de novo, em último caso).
 * Deve rodar dentro de uma transação que inclua `db.ingredientes`.
 */
async function idAtual(ingrediente: Ingrediente): Promise<Id> {
  if (await db.ingredientes.get(ingrediente.id)) return ingrediente.id
  return (await obterOuCriarIngrediente(ingrediente.nome)).id
}

/** Põe de volta na despensa o que saiu, com validade e quantidade. */
export async function restaurarNaDespensa({ itens, apagadoEm }: DespensaRemovida): Promise<void> {
  await db.transaction('rw', db.ingredientes, db.despensa, db.exclusoes, async () => {
    const atualizadoEm = carimboDepoisDe(apagadoEm, agoraISO())
    for (const { item, ingrediente } of itens) {
      const ingredienteId = await idAtual(ingrediente)
      // Só cabe um item por ingrediente (índice único `&ingredienteId`).
      const jaVoltou = await db.despensa.where('ingredienteId').equals(ingredienteId).first()
      if (jaVoltou) continue
      await db.despensa.put({ ...item, ingredienteId, atualizadoEm })
      // Se a lápide ainda não foi enviada, nem precisa ir para a nuvem.
      await db.exclusoes.delete(['despensa', item.id])
    }
  })
  avisarMudancaLocal()
}

/** Põe de volta uma receita excluída, com todas as ligações. */
export async function restaurarReceita(excluida: ReceitaExcluida): Promise<void> {
  const { receita, ingredientes, apagadoEm } = excluida
  await db.transaction(
    'rw',
    [db.receitas, db.ingredientes, db.ingredientesReceita, db.exclusoes],
    async () => {
      if (await db.receitas.get(receita.id)) return // já voltou

      // Map por ingrediente: se dois ingredientes da receita foram fundidos
      // num só, fica o primeiro uso (a mesma escolha da sincronização). Duas
      // ligações iguais violariam a chave [receitaId+ingredienteId].
      const ligacoes = new Map<Id, IngredienteReceita>()
      for (const { ingrediente, uso } of ingredientes) {
        const ingredienteId = await idAtual(ingrediente)
        if (!ligacoes.has(ingredienteId)) ligacoes.set(ingredienteId, { ...uso, ingredienteId })
      }

      await db.receitas.add({
        ...receita,
        atualizadoEm: carimboDepoisDe(apagadoEm, agoraISO()),
      })
      await db.ingredientesReceita.bulkAdd([...ligacoes.values()])
      await db.exclusoes.delete(['receitas', receita.id])
    },
  )
  avisarMudancaLocal()
}
