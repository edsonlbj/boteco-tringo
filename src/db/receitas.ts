/**
 * db/receitas.ts — Acesso às receitas no banco
 * =============================================
 * Uma receita ocupa DUAS tabelas:
 *   - `receitas`: nome, porções, tempo, tags, modo de preparo;
 *   - `ingredientesReceita`: uma linha por ingrediente usado, ligando
 *     `receitaId` a `ingredienteId` (com quantidade, unidade, opcional).
 * E os ingredientes em si ficam na tabela `ingredientes`, COMPARTILHADA com a
 * despensa. Por isso salvar uma receita passa por `obterOuCriarIngrediente`:
 * o "tomate" da receita é o mesmo registro do "tomate" da geladeira, o que
 * vai permitir, na Fase 4, comparar receitas com a despensa pelos ids.
 *
 * Como mexemos em várias tabelas de uma vez, toda escrita é feita numa
 * TRANSAÇÃO: ou tudo é gravado, ou nada é. Se algo falhar no meio (por
 * exemplo, no 3º ingrediente), não fica uma receita "pela metade" no banco.
 * Analogia: um commit atômico de vários registradores; ninguém observa o
 * estado intermediário.
 *
 * Docs:
 *   Transações:  https://dexie.org/docs/Dexie/Dexie.transaction()
 *   bulkAdd:     https://dexie.org/docs/Table/Table.bulkAdd()
 *   Collection.delete: https://dexie.org/docs/Collection/Collection.delete()
 */
import { agoraISO, novoId } from '../domain/ids'
import type { RascunhoReceita } from '../domain/receitas'
import type { Id, Ingrediente, IngredienteReceita, Receita } from '../domain/tipos'
import { db } from './db'
import type { ReceitaExcluida } from './desfazer'
import { obterOuCriarIngrediente } from './ingredientes'
import { avisarMudancaLocal } from './mudancas'

/** Um ingrediente usado numa receita: o ingrediente + como ele é usado. */
export type IngredienteDaReceita = {
  ingrediente: Ingrediente
  uso: IngredienteReceita
}

/**
 * Uma receita já "juntada" com os seus ingredientes: o formato que a tela
 * usa. Como `ItemDaGeladeira` (db/despensa.ts), é um formato de CONSULTA,
 * por isso mora aqui e não em domain/tipos.ts.
 */
export type ReceitaCompleta = {
  receita: Receita
  /** Na ordem em que o usuário escreveu. */
  ingredientes: IngredienteDaReceita[]
}

/**
 * Grava uma receita (já validada por `validarReceita`, do domain).
 *
 * - Sem `id`: cria uma receita nova, com um UUID gerado aqui.
 * - Com `id`: SUBSTITUI a receita existente. Para os ingredientes, o jeito
 *   mais simples (e correto) é apagar todas as ligações antigas e gravar as
 *   novas, em vez de calcular o que entrou, saiu ou mudou. Dentro da
 *   transação, ninguém vê o momento em que a receita está sem ingredientes.
 *
 * Devolve o id da receita.
 *
 * A receita deve vir sem ingredientes repetidos (a validação garante). Se
 * vier com repetição, a chave composta [receitaId+ingredienteId] recusa a
 * gravação, a transação é desfeita e a Promise é rejeitada: o banco protege
 * a sua própria consistência, como uma assertion no próprio DUT.
 */
export async function salvarReceita(rascunho: RascunhoReceita, id?: Id): Promise<Id> {
  const receitaId = await db.transaction(
    'rw',
    [db.receitas, db.ingredientes, db.ingredientesReceita],
    async () => {
      // Separamos os ingredientes do resto dos campos com desestruturação:
      // `ingredientes` recebe a lista, `dados` recebe todos os OUTROS campos.
      // Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Operators/Destructuring_assignment#rest_in_object_destructuring
      const { ingredientes, ...dados } = rascunho

      // `??` ("se for undefined, use o da direita"): mantém o id de quem está
      // sendo editada, ou gera um novo para uma receita nova.
      // Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Operators/Nullish_coalescing
      const receitaId = id ?? novoId()

      // `put` grava por cima do registro com este id (ou o cria). Como agora
      // o id já é conhecido ANTES de gravar, o mesmo comando serve para criar
      // e para editar. O `atualizadoEm` é renovado nos dois casos.
      await db.receitas.put({ ...dados, id: receitaId, atualizadoEm: agoraISO() })
      if (id !== undefined) {
        await db.ingredientesReceita.where('receitaId').equals(id).delete()
      }

      // Um ingrediente de cada vez (e não em paralelo com Promise.all), para
      // que dois nomes que viram o mesmo ingrediente nunca corram juntos.
      const ligacoes: IngredienteReceita[] = []
      for (const [ordem, item] of ingredientes.entries()) {
        const ingrediente = await obterOuCriarIngrediente(item.nome)
        ligacoes.push({
          receitaId,
          ingredienteId: ingrediente.id,
          ...(item.quantidade !== undefined ? { quantidade: item.quantidade } : {}),
          ...(item.unidade !== undefined ? { unidade: item.unidade } : {}),
          opcional: item.opcional,
          ordem,
        })
      }
      await db.ingredientesReceita.bulkAdd(ligacoes)

      return receitaId
    },
  )
  avisarMudancaLocal()
  return receitaId
}

/**
 * Apaga uma receita e as suas ligações com ingredientes. Os ingredientes em
 * si continuam existindo: podem estar na geladeira ou em outras receitas.
 *
 * Deixa uma lápide da receita (Fase 6.4). As ligações não precisam de
 * lápide própria: elas pertencem à receita e somem junto com ela.
 *
 * Recebe a receita completa (como a tela a mostra) e a devolve com o carimbo
 * da exclusão: é a foto que o "Desfazer" usa (db/desfazer.ts).
 */
export async function excluirReceita(completa: ReceitaCompleta): Promise<ReceitaExcluida> {
  const { id } = completa.receita
  const apagadoEm = agoraISO()
  await db.transaction('rw', [db.receitas, db.ingredientesReceita, db.exclusoes], async () => {
    await db.ingredientesReceita.where('receitaId').equals(id).delete()
    await db.receitas.delete(id)
    await db.exclusoes.put({ tabela: 'receitas', id, apagadoEm })
  })
  avisarMudancaLocal()
  return { ...completa, apagadoEm }
}

/**
 * Lista todas as receitas com seus ingredientes, em ordem alfabética.
 *
 * É um JOIN de três tabelas feito "à mão" (o IndexedDB não tem JOIN):
 *   1. lê todas as receitas e todas as ligações;
 *   2. busca de uma vez só os ingredientes usados (`bulkGet`);
 *   3. agrupa as ligações por receita com um `Map`.
 * Ler tudo de uma vez é adequado aqui: são as receitas de UMA pessoa, ou seja,
 * dezenas ou centenas, não milhões.
 */
export async function listarReceitas(): Promise<ReceitaCompleta[]> {
  return db.transaction('r', [db.receitas, db.ingredientes, db.ingredientesReceita], async () => {
    const receitas = await db.receitas.toArray()
    const ligacoes = await db.ingredientesReceita.toArray()

    // Ids sem repetição (o mesmo ingrediente aparece em várias receitas).
    const ids = [...new Set(ligacoes.map((ligacao) => ligacao.ingredienteId))]
    const ingredientes = await db.ingredientes.bulkGet(ids)
    // Mapa id → ingrediente, para achar cada um rapidamente no passo 3.
    const ingredientePorId = new Map<Id, Ingrediente>()
    for (const ingrediente of ingredientes) {
      if (ingrediente) ingredientePorId.set(ingrediente.id, ingrediente)
    }

    // Agrupa as ligações por receita: receitaId → lista de ingredientes.
    const porReceita = new Map<Id, IngredienteDaReceita[]>()
    for (const uso of ligacoes) {
      const ingrediente = ingredientePorId.get(uso.ingredienteId)
      if (!ingrediente) continue // não deveria acontecer; não quebra a tela
      const lista = porReceita.get(uso.receitaId) ?? []
      lista.push({ ingrediente, uso })
      porReceita.set(uso.receitaId, lista)
    }

    return receitas
      .map((receita) => ({
        receita,
        ingredientes: (porReceita.get(receita.id) ?? []).sort(
          (a, b) => (a.uso.ordem ?? 0) - (b.uso.ordem ?? 0),
        ),
      }))
      .sort((a, b) =>
        a.receita.nome.localeCompare(b.receita.nome, 'pt-BR', { sensitivity: 'base' }),
      )
  })
}
