/**
 * Testes de exportar/importar o banco (IndexedDB falso).
 *
 * O teste mais importante é a "ida e volta": exportar, apagar tudo,
 * importar e conferir que o app enxerga exatamente os mesmos dados.
 * Analogia: salvar e restaurar um checkpoint de simulação, e comparar o
 * estado antes e depois.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { montarBackup, validarBackup } from '../domain/backup'
import { exportarDados, importarBackup } from './backup'
import { db } from './db'
import { adicionarNaDespensa, definirValidade, listarDespensa } from './despensa'
import { listarReceitas, salvarReceita } from './receitas'

beforeEach(async () => {
  await Promise.all(db.tables.map((tabela) => tabela.clear()))
})

/** Popula o banco com um pouco de tudo. */
async function popular() {
  await adicionarNaDespensa('Ovos')
  await adicionarNaDespensa('Leite')
  const [primeiro] = await listarDespensa()
  await definirValidade(primeiro.item.id, '2026-12-10')
  await salvarReceita({
    nome: 'Omelete',
    porcoes: 1,
    tempo: 10,
    tags: ['rápida'],
    modoPreparo: 'Bata e frite.',
    ingredientes: [
      { nome: 'ovo', quantidade: 2, unidade: 'un', opcional: false },
      { nome: 'Cebolinha', opcional: true },
    ],
  })
}

describe('exportarDados / importarBackup', () => {
  it('ida e volta: exporta, apaga tudo, importa e os dados voltam iguais', async () => {
    await popular()
    const despensaAntes = await listarDespensa()
    const receitasAntes = await listarReceitas()

    // Passa pelo mesmo caminho do app: objeto → texto JSON → validação.
    const texto = JSON.stringify(montarBackup(await exportarDados(), new Date()))
    await Promise.all(db.tables.map((tabela) => tabela.clear()))
    expect(await listarReceitas()).toEqual([])

    await importarBackup(validarBackup(texto))

    expect(await listarDespensa()).toEqual(despensaAntes)
    expect(await listarReceitas()).toEqual(receitasAntes)
  })

  it('importar SUBSTITUI o que havia antes', async () => {
    await popular()
    const backup = montarBackup(await exportarDados(), new Date())
    await adicionarNaDespensa('Abacaxi') // isto não está no backup

    await importarBackup(backup)

    const nomes = (await listarDespensa()).map(({ ingrediente }) => ingrediente.nome)
    expect(nomes).not.toContain('Abacaxi')
    expect(nomes).toHaveLength(2)
  })

  it('se a importação falhar no meio, os dados antigos continuam lá', async () => {
    await popular()
    const backup = montarBackup(await exportarDados(), new Date())
    // Estraga o backup DEPOIS da validação: dois ingredientes com o mesmo
    // nomeNormalizado. O índice único do banco recusa, no meio da gravação.
    backup.dados.ingredientes.push({ ...backup.dados.ingredientes[0], id: 999 })

    await expect(importarBackup(backup)).rejects.toThrow()

    // A transação foi desfeita: nada foi apagado.
    expect(await db.despensa.count()).toBe(2)
    expect(await db.receitas.count()).toBe(1)
  })

  it('depois de importar, novos registros continuam ganhando ids novos', async () => {
    await popular()
    await importarBackup(montarBackup(await exportarDados(), new Date()))
    const maiorId = Math.max(...(await db.ingredientes.toArray()).map((i) => i.id))

    const { ingrediente } = await adicionarNaDespensa('Tomate')

    expect(ingrediente.id).toBeGreaterThan(maiorId)
  })
})
