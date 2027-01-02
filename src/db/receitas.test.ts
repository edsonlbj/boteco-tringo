/**
 * Testes do acesso às receitas no banco (IndexedDB falso, ver src/test/setup.ts).
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { ehUuid } from '../domain/ids'
import type { RascunhoReceita } from '../domain/receitas'
import { db } from './db'
import { adicionarNaDespensa } from './despensa'
import { excluirReceita, listarReceitas, salvarReceita } from './receitas'

// Reset do "DUT" (o banco) antes de cada teste.
beforeEach(async () => {
  await Promise.all(db.tables.map((tabela) => tabela.clear()))
})

/** Uma receita de exemplo, já validada. Cada teste pode sobrescrever campos. */
function rascunho(extra: Partial<RascunhoReceita> = {}): RascunhoReceita {
  return {
    nome: 'Omelete',
    porcoes: 1,
    tempo: 10,
    tags: ['rápida'],
    modoPreparo: 'Bata os ovos e frite.',
    ingredientes: [
      { nome: 'Ovos', quantidade: 2, unidade: 'un', opcional: false },
      { nome: 'Cebolinha', opcional: true },
    ],
    ...extra,
  }
}

/** Os nomes dos ingredientes de cada receita, na ordem da lista. */
async function resumo() {
  return (await listarReceitas()).map(({ receita, ingredientes }) => ({
    nome: receita.nome,
    ingredientes: ingredientes.map(({ ingrediente }) => ingrediente.nome),
  }))
}

/** A receita como a tela a conhece (com os ingredientes). */
async function completa(id: string) {
  const achada = (await listarReceitas()).find(({ receita }) => receita.id === id)
  if (!achada) throw new Error(`Receita ${id} não está no banco`)
  return achada
}

describe('salvarReceita', () => {
  it('cria a receita, os ingredientes e as ligações entre eles', async () => {
    const id = await salvarReceita(rascunho())

    expect(ehUuid(id)).toBe(true) // Fase 6: id gerado no aparelho
    expect(await db.receitas.get(id)).toMatchObject({ nome: 'Omelete', porcoes: 1, tempo: 10 })
    expect(await db.ingredientes.count()).toBe(2)

    const [completa] = await listarReceitas()
    expect(completa.ingredientes.map(({ uso }) => uso)).toEqual([
      expect.objectContaining({ quantidade: 2, unidade: 'un', opcional: false, ordem: 0 }),
      expect.objectContaining({ opcional: true, ordem: 1 }),
    ])
  })

  it('reaproveita o ingrediente que já está na geladeira (mesmo id)', async () => {
    const { ingrediente } = await adicionarNaDespensa('ovo')

    await salvarReceita(rascunho())

    const [completa] = await listarReceitas()
    expect(completa.ingredientes[0].ingrediente.id).toBe(ingrediente.id)
    // "ovo" (geladeira) e "Ovos" (receita) são o mesmo registro: 2, não 3.
    expect(await db.ingredientes.count()).toBe(2)
  })

  it('editar substitui os dados e os ingredientes da receita', async () => {
    const id = await salvarReceita(rascunho())
    // Carimbo "antigo" forçado, para ver que a edição o renova (Fase 6).
    await db.receitas.update(id, { atualizadoEm: '2000-01-01T00:00:00.000Z' })

    const mesmoId = await salvarReceita(
      rascunho({
        nome: 'Omelete de queijo',
        ingredientes: [
          { nome: 'Queijo', opcional: false },
          { nome: 'Ovo', opcional: false },
        ],
      }),
      id,
    )

    expect(mesmoId).toBe(id)
    expect(await db.receitas.count()).toBe(1)
    expect((await db.receitas.get(id))?.atualizadoEm).not.toBe('2000-01-01T00:00:00.000Z')
    expect(await resumo()).toEqual([
      { nome: 'Omelete de queijo', ingredientes: ['Queijo', 'Ovos'] },
    ])
  })

  it('não grava nada se um ingrediente for inválido (transação desfeita)', async () => {
    const promessa = salvarReceita(
      rascunho({
        ingredientes: [
          { nome: 'Ovo', opcional: false },
          { nome: '!!!', opcional: false },
        ],
      }),
    )

    await expect(promessa).rejects.toThrow('Nome de ingrediente inválido')
    expect(await db.receitas.count()).toBe(0)
    expect(await db.ingredientes.count()).toBe(0)
    expect(await db.ingredientesReceita.count()).toBe(0)
  })

  it('o banco recusa ingrediente repetido na mesma receita', async () => {
    const promessa = salvarReceita(
      rascunho({
        ingredientes: [
          { nome: 'Ovo', opcional: false },
          { nome: 'ovos', opcional: true },
        ],
      }),
    )

    await expect(promessa).rejects.toThrow()
    expect(await db.receitas.count()).toBe(0)
  })
})

describe('excluirReceita', () => {
  it('apaga a receita e as ligações, mas mantém os ingredientes', async () => {
    const id = await salvarReceita(rascunho())

    await excluirReceita(await completa(id))

    expect(await db.receitas.count()).toBe(0)
    expect(await db.ingredientesReceita.count()).toBe(0)
    expect(await db.ingredientes.count()).toBe(2)
  })

  it('deixa uma lápide da receita, para a sincronização (Fase 6.4)', async () => {
    const id = await salvarReceita(rascunho())

    await excluirReceita(await completa(id))

    expect(await db.exclusoes.toArray()).toEqual([
      { tabela: 'receitas', id, apagadoEm: expect.any(String) },
    ])
  })

  it('não mexe nas outras receitas', async () => {
    const id = await salvarReceita(rascunho())
    await salvarReceita(
      rascunho({ nome: 'Ovo cozido', ingredientes: [{ nome: 'Ovo', opcional: false }] }),
    )

    await excluirReceita(await completa(id))

    expect(await resumo()).toEqual([{ nome: 'Ovo cozido', ingredientes: ['Ovos'] }])
  })
})

describe('listarReceitas', () => {
  it('devolve lista vazia quando não há receitas', async () => {
    expect(await listarReceitas()).toEqual([])
  })

  it('ordena as receitas pelo nome (pt-BR) e mantém a ordem dos ingredientes', async () => {
    // Os ingredientes são criados nesta ordem: Ovo, Açúcar, Leite. A receita
    // "Pudim" os usa em outra ordem, que deve ser respeitada na listagem.
    await salvarReceita(
      rascunho({ nome: 'Ovo frito', ingredientes: [{ nome: 'Ovo', opcional: false }] }),
    )
    await salvarReceita(
      rascunho({
        nome: 'Pudim',
        ingredientes: [
          { nome: 'Leite', opcional: false },
          { nome: 'Açúcar', opcional: false },
          { nome: 'Ovo', opcional: false },
        ],
      }),
    )
    await salvarReceita(
      rascunho({ nome: 'arroz doce', ingredientes: [{ nome: 'Arroz', opcional: false }] }),
    )

    expect(await resumo()).toEqual([
      { nome: 'arroz doce', ingredientes: ['Arroz'] },
      { nome: 'Ovo frito', ingredientes: ['Ovo'] },
      { nome: 'Pudim', ingredientes: ['Leite', 'Açúcar', 'Ovo'] },
    ])
  })
})
