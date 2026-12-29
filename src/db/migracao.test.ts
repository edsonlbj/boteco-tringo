/**
 * Teste da ATUALIZAÇÃO do banco: versão 1 (ids numéricos) → versão 3 (UUID).
 *
 * É o teste que simula o usuário que já usava o app antes da Fase 6:
 *   1. criamos um banco "antigo", só com o schema da versão 1, e o
 *      populamos como o app da Fase 5 faria;
 *   2. abrimos o banco do app (`db`), que conhece as versões 1, 2 e 3;
 *   3. o Dexie percebe que o banco está na versão 1 e roda os `upgrade`s;
 *   4. conferimos que os dados continuam lá, com UUIDs, e que as
 *      referências entre tabelas continuam certas.
 * Analogia: um teste de compatibilidade com o "firmware" antigo: carregar
 * um estado salvo pela versão anterior e conferir que a nova o lê.
 *
 * Docs:
 *   Dexie.delete: https://dexie.org/docs/Dexie/Dexie.delete()
 *   Version.upgrade: https://dexie.org/docs/Version/Version.upgrade()
 */
import Dexie from 'dexie'
import { beforeEach, describe, expect, it } from 'vitest'
import { ehUuid } from '../domain/ids'
import { db } from './db'
import { listarDespensa } from './despensa'
import { listarReceitas } from './receitas'

/** Cria o banco como ele era na Fase 5 (versão 1), com alguns dados. */
async function criarBancoDaFase5() {
  const antigo = new Dexie(db.name)
  // Cópia EXATA do schema da versão 1 (veja db.ts).
  antigo.version(1).stores({
    ingredientes: '++id, &nomeNormalizado, *sinonimos',
    despensa: '++id, &ingredienteId, validade',
    receitas: '++id, nome, *tags',
    ingredientesReceita: '[receitaId+ingredienteId], receitaId, ingredienteId',
  })
  // Sem passar o id: o auto-incremento dá 1, 2, 3... como na Fase 5.
  const ovo = await antigo
    .table('ingredientes')
    .add({ nome: 'Ovo', nomeNormalizado: 'ovo', sinonimos: [] })
  const sal = await antigo
    .table('ingredientes')
    .add({ nome: 'Sal', nomeNormalizado: 'sal', sinonimos: [], basico: true })
  await antigo.table('despensa').add({ ingredienteId: ovo, validade: '2026-12-20' })
  const receita = await antigo
    .table('receitas')
    .add({ nome: 'Ovo cozido', modoPreparo: 'Cozinhe.', porcoes: 1, tags: [] })
  await antigo.table('ingredientesReceita').bulkAdd([
    { receitaId: receita, ingredienteId: ovo, ordem: 0 },
    { receitaId: receita, ingredienteId: sal, opcional: true, ordem: 1 },
  ])
  antigo.close()
}

beforeEach(async () => {
  // Começa do zero: fecha o banco do app e apaga o arquivo inteiro.
  db.close()
  await Dexie.delete(db.name)
})

describe('atualização do banco para ids UUID (Fase 6)', () => {
  it('preserva os dados e troca os ids, mantendo as referências', async () => {
    await criarBancoDaFase5()

    await db.open() // aqui rodam os upgrades das versões 2 e 3

    const despensa = await listarDespensa()
    const [receita] = await listarReceitas()

    expect(despensa.map(({ ingrediente }) => ingrediente.nome)).toEqual(['Ovo'])
    expect(despensa[0].item.validade).toBe('2026-12-20')
    expect(receita.receita.nome).toBe('Ovo cozido')
    expect(receita.ingredientes.map(({ ingrediente }) => ingrediente.nome)).toEqual(['Ovo', 'Sal'])

    // Todos os ids viraram UUID e todos os registros ganharam atualizadoEm.
    const registros = [
      ...(await db.ingredientes.toArray()),
      ...(await db.despensa.toArray()),
      ...(await db.receitas.toArray()),
    ]
    expect(registros).toHaveLength(4)
    for (const registro of registros) {
      expect(ehUuid(registro.id)).toBe(true)
      expect(registro.atualizadoEm).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    }

    // O "ovo" da geladeira e o da receita continuam sendo o MESMO registro.
    expect(despensa[0].ingrediente.id).toBe(receita.ingredientes[0].ingrediente.id)
  })

  it('não deixa para trás a tabela temporária da migração', async () => {
    await criarBancoDaFase5()

    await db.open()

    expect(db.tables.map((tabela) => tabela.name).sort()).toEqual([
      'despensa',
      'exclusoes',
      'ingredientes',
      'ingredientesReceita',
      'metadados',
      'receitas',
    ])
  })

  it('os índices únicos continuam valendo depois da migração', async () => {
    await criarBancoDaFase5()
    await db.open()
    const [ovo] = await db.ingredientes.where('nomeNormalizado').equals('ovo').toArray()

    // Um segundo "ovo" com outro id: o índice único &nomeNormalizado recusa.
    await expect(db.ingredientes.add({ ...ovo, id: crypto.randomUUID() })).rejects.toThrow()
  })

  it('instalação nova (sem banco antigo) começa vazia e funcionando', async () => {
    await db.open()

    expect(await listarReceitas()).toEqual([])
    expect(db.verno).toBe(5)
  })
})
