/**
 * Testes do acesso à despensa no banco (IndexedDB falso, ver src/test/setup.ts).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { agoraISO, ehUuid, novoId } from '../domain/ids'
import { db } from './db'
import {
  adicionarNaDespensa,
  definirValidade,
  listarDespensa,
  removerDaDespensa,
  removerIngredientesDaDespensa,
} from './despensa'
import { aoMudarLocal } from './mudancas'

// Reset do "DUT" (o banco) antes de cada teste.
beforeEach(async () => {
  await Promise.all(db.tables.map((tabela) => tabela.clear()))
})

describe('adicionarNaDespensa', () => {
  it('cria o ingrediente e o coloca na despensa', async () => {
    const resultado = await adicionarNaDespensa('Tomates')

    expect(resultado.jaEstava).toBe(false)
    expect(resultado.ingrediente.nomeNormalizado).toBe('tomate')
    expect(await db.despensa.count()).toBe(1)
  })

  it('não duplica quando o ingrediente já está na despensa', async () => {
    await adicionarNaDespensa('tomate')
    const segunda = await adicionarNaDespensa('TOMATES')

    expect(segunda.jaEstava).toBe(true)
    expect(await db.despensa.count()).toBe(1)
  })

  it('reconhece sinônimos como o mesmo item', async () => {
    await adicionarNaDespensa('Mandioca')
    const resultado = await adicionarNaDespensa('Aipim')

    expect(resultado.jaEstava).toBe(true)
    expect(resultado.ingrediente.nome).toBe('Mandioca')
  })

  it('reaproveita um ingrediente que já existia fora da despensa', async () => {
    // Ex.: o ingrediente foi criado por uma receita, mas não está na geladeira.
    const id = novoId()
    await db.ingredientes.add({
      id,
      atualizadoEm: agoraISO(),
      nome: 'Ovo',
      nomeNormalizado: 'ovo',
      sinonimos: [],
    })

    const resultado = await adicionarNaDespensa('ovos')

    expect(resultado.ingrediente.id).toBe(id)
    expect(await db.ingredientes.count()).toBe(1)
  })

  it('recusa nome sem letras nem números, sem gravar nada', async () => {
    await expect(adicionarNaDespensa('  ')).rejects.toThrow('Nome de ingrediente inválido')
    expect(await db.despensa.count()).toBe(0)
  })
})

describe('removerDaDespensa', () => {
  it('tira o item da despensa, mas mantém o ingrediente', async () => {
    await adicionarNaDespensa('cebola')
    const [{ item }] = await listarDespensa()

    await removerDaDespensa(item.id)

    expect(await db.despensa.count()).toBe(0)
    expect(await db.ingredientes.count()).toBe(1)
  })
  it('deixa uma lápide do item, para a sincronização (Fase 6.4)', async () => {
    await adicionarNaDespensa('cebola')
    const [{ item }] = await listarDespensa()

    await removerDaDespensa(item.id)

    const [lapide] = await db.exclusoes.toArray()
    expect(lapide).toMatchObject({ tabela: 'despensa', id: item.id })
    expect(ehUuid(lapide.id)).toBe(true)
  })

  it('avisa a sincronização de que os dados mudaram', async () => {
    await adicionarNaDespensa('cebola')
    const [{ item }] = await listarDespensa()
    const aviso = vi.fn()
    const cancelar = aoMudarLocal(aviso)

    await removerDaDespensa(item.id)
    cancelar()

    expect(aviso).toHaveBeenCalledTimes(1)
  })
})

describe('listarDespensa', () => {
  it('devolve lista vazia quando a despensa está vazia', async () => {
    expect(await listarDespensa()).toEqual([])
  })

  it('junta cada item com o seu ingrediente, em ordem alfabética (pt-BR)', async () => {
    await adicionarNaDespensa('Tomate')
    await adicionarNaDespensa('Açúcar')
    await adicionarNaDespensa('banana')
    await adicionarNaDespensa('Zucchini')

    const nomes = (await listarDespensa()).map(({ ingrediente }) => ingrediente.nome)

    // "Açúcar" fica no "A", e "banana" (minúscula) no "B".
    expect(nomes).toEqual(['Açúcar', 'banana', 'Tomate', 'Zucchini'])
  })
})

describe('definirValidade', () => {
  it('grava e depois apaga a validade de um item', async () => {
    await adicionarNaDespensa('Leite')
    const [{ item }] = await listarDespensa()

    await definirValidade(item.id, '2026-12-10')
    expect((await db.despensa.get(item.id))?.validade).toBe('2026-12-10')

    await definirValidade(item.id, undefined)
    const depois = await db.despensa.get(item.id)
    // O campo SOME do registro (não fica `validade: undefined` guardado).
    expect(depois).toBeDefined()
    expect(depois && 'validade' in depois).toBe(false)
  })

  it('renova o atualizadoEm do item (Fase 6)', async () => {
    await adicionarNaDespensa('Leite')
    const [{ item }] = await listarDespensa()
    // Um carimbo "antigo" forçado, para a mudança ser visível no teste
    // (as duas gravações reais poderiam cair no mesmo milissegundo).
    await db.despensa.update(item.id, { atualizadoEm: '2000-01-01T00:00:00.000Z' })

    await definirValidade(item.id, '2026-12-10')

    const depois = await db.despensa.get(item.id)
    expect(depois?.atualizadoEm).not.toBe('2000-01-01T00:00:00.000Z')
  })
})

describe('removerIngredientesDaDespensa', () => {
  it('tira só os ingredientes pedidos e diz quantos saíram', async () => {
    const { ingrediente: ovo } = await adicionarNaDespensa('ovo')
    const { ingrediente: leite } = await adicionarNaDespensa('leite')
    await adicionarNaDespensa('tomate')

    const naoEsta = novoId()
    const removidos = await removerIngredientesDaDespensa([ovo.id, leite.id, naoEsta])

    expect(removidos.itens).toHaveLength(2) // `naoEsta` não estava lá: não conta
    expect((await listarDespensa()).map(({ ingrediente }) => ingrediente.nome)).toEqual(['tomate'])
  })

  it('deixa uma lápide para cada item tirado (Fase 6.4)', async () => {
    const { ingrediente: ovo } = await adicionarNaDespensa('ovo')
    const { ingrediente: leite } = await adicionarNaDespensa('leite')
    await adicionarNaDespensa('arroz')

    await removerIngredientesDaDespensa([ovo.id, leite.id])

    expect(await db.exclusoes.count()).toBe(2)
  })

  it('com a lista vazia, não faz nada', async () => {
    await adicionarNaDespensa('ovo')

    expect((await removerIngredientesDaDespensa([])).itens).toEqual([])
    expect(await db.despensa.count()).toBe(1)
  })
})
