/**
 * Testes do "Desfazer": devolver ao banco o que foi apagado, inclusive quando
 * algo mudou entre o apagar e o desfazer. O efeito na nuvem é testado em
 * sync.test.ts.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { novoId } from '../domain/ids'
import type { Id } from '../domain/tipos'
import { db } from './db'
import { restaurarNaDespensa, restaurarReceita } from './desfazer'
import {
  adicionarNaDespensa,
  definirValidade,
  listarDespensa,
  removerDaDespensa,
  removerIngredientesDaDespensa,
} from './despensa'
import { aoMudarLocal } from './mudancas'
import { excluirReceita, listarReceitas, salvarReceita } from './receitas'

beforeEach(async () => {
  await Promise.all(db.tables.map((tabela) => tabela.clear()))
})

/**
 * Imita a fusão feita pela sincronização: o ingrediente some e, no lugar
 * dele, fica outro com o mesmo nome e outro id.
 */
async function fundirIngrediente(id: Id): Promise<Id> {
  const antigo = await db.ingredientes.get(id)
  if (!antigo) throw new Error('ingrediente não existe')
  const canonico = novoId()
  await db.ingredientes.delete(id)
  await db.ingredientes.add({ ...antigo, id: canonico })
  return canonico
}

describe('restaurarNaDespensa', () => {
  async function removerLeiteComValidade() {
    await adicionarNaDespensa('Leite')
    const [{ item }] = await listarDespensa()
    await definirValidade(item.id, '2026-12-10')
    return { item, removida: await removerDaDespensa(item.id) }
  }

  it('devolve o mesmo item, com a validade, e tira a lápide', async () => {
    const { item, removida } = await removerLeiteComValidade()

    await restaurarNaDespensa(removida)

    expect(await db.despensa.toArray()).toMatchObject([{ id: item.id, validade: '2026-12-10' }])
    expect(await db.exclusoes.count()).toBe(0)
  })

  it('o item volta com carimbo mais novo que o da exclusão', async () => {
    const { item, removida } = await removerLeiteComValidade()

    await restaurarNaDespensa(removida)

    const depois = await db.despensa.get(item.id)
    expect(Date.parse(depois!.atualizadoEm)).toBeGreaterThan(Date.parse(removida.apagadoEm))
  })

  it('avisa a sincronização', async () => {
    const { removida } = await removerLeiteComValidade()
    const aviso = vi.fn()
    const cancelar = aoMudarLocal(aviso)

    await restaurarNaDespensa(removida)
    cancelar()

    expect(aviso).toHaveBeenCalledTimes(1)
  })

  it('não duplica se o ingrediente já voltou para a geladeira', async () => {
    const { removida } = await removerLeiteComValidade()
    await adicionarNaDespensa('leite')
    const antes = await db.despensa.toArray()

    await restaurarNaDespensa(removida)

    expect(await db.despensa.toArray()).toEqual(antes)
  })

  it('religa pelo nome se o ingrediente foi fundido com outro', async () => {
    const { item, removida } = await removerLeiteComValidade()
    const canonico = await fundirIngrediente(item.ingredienteId)

    await restaurarNaDespensa(removida)

    expect(await db.despensa.toArray()).toMatchObject([{ ingredienteId: canonico }])
    expect(await db.ingredientes.count()).toBe(1)
  })

  it('devolve vários itens de uma vez (o caso do "Cozinhei!")', async () => {
    const { ingrediente: ovo } = await adicionarNaDespensa('ovo')
    const { ingrediente: leite } = await adicionarNaDespensa('leite')
    const removida = await removerIngredientesDaDespensa([ovo.id, leite.id])

    await restaurarNaDespensa(removida)

    expect((await listarDespensa()).map((i) => i.ingrediente.nome)).toEqual(['leite', 'ovo'])
  })

  it('remover um item que já saiu devolve uma foto vazia e não avisa', async () => {
    const { item } = await removerLeiteComValidade()
    const aviso = vi.fn()
    const cancelar = aoMudarLocal(aviso)

    const segunda = await removerDaDespensa(item.id)
    cancelar()

    expect(segunda.itens).toEqual([])
    expect(aviso).not.toHaveBeenCalled()
  })
})

describe('restaurarReceita', () => {
  async function excluirOmelete() {
    await salvarReceita({
      nome: 'Omelete',
      porcoes: 2,
      tempo: 10,
      tags: ['rápida'],
      modoPreparo: 'Bata e frite.',
      ingredientes: [
        { nome: 'Ovo', quantidade: 3, unidade: 'un', opcional: false },
        { nome: 'Cebolinha', opcional: true },
      ],
    })
    const [original] = await listarReceitas()
    return { original, excluida: await excluirReceita(original) }
  }

  it('devolve a receita igual à original; só o carimbo muda', async () => {
    const { original, excluida } = await excluirOmelete()

    await restaurarReceita(excluida)

    const [depois] = await listarReceitas()
    expect(depois).toEqual({
      ...original,
      receita: { ...original.receita, atualizadoEm: depois.receita.atualizadoEm },
    })
    expect(Date.parse(depois.receita.atualizadoEm)).toBeGreaterThan(Date.parse(excluida.apagadoEm))
    expect(await db.exclusoes.count()).toBe(0)
  })

  it('desfazer duas vezes dá o mesmo resultado que uma', async () => {
    const { excluida } = await excluirOmelete()
    await restaurarReceita(excluida)
    const antes = await listarReceitas()

    await restaurarReceita(excluida)

    expect(await listarReceitas()).toEqual(antes)
  })

  it('religa pelo nome os ingredientes que foram fundidos', async () => {
    const { original, excluida } = await excluirOmelete()
    const canonico = await fundirIngrediente(original.ingredientes[0].ingrediente.id)

    await restaurarReceita(excluida)

    const [depois] = await listarReceitas()
    expect(depois.ingredientes.map((i) => i.ingrediente.nome)).toEqual(['Ovo', 'Cebolinha'])
    expect(depois.ingredientes[0].ingrediente.id).toBe(canonico)
  })
})
