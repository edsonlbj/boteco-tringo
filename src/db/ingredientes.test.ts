/**
 * Testes do acesso a ingredientes no banco.
 *
 * Aqui o banco é o IndexedDB FALSO (fake-indexeddb, ligado em
 * src/test/setup.ts), então os testes rodam no Node, rápidos e sem navegador.
 *
 * Como as funções são assíncronas, os testes também são (`async`) e usam
 * `await`. Para conferir que uma Promise é REJEITADA (falha), usamos
 * `await expect(promessa).rejects...`.
 * Docs: https://vitest.dev/api/expect.html#rejects
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { agoraISO, ehUuid, novoId } from '../domain/ids'
import type { Ingrediente } from '../domain/tipos'
import { db } from './db'
import { buscarIngrediente, obterOuCriarIngrediente } from './ingredientes'

// Esvazia todas as tabelas antes de cada teste, para um teste não enxergar
// os dados do anterior. Analogia: o reset do DUT entre testes.
// Docs: https://vitest.dev/api/#beforeeach
beforeEach(async () => {
  await Promise.all(db.tables.map((tabela) => tabela.clear()))
})

/**
 * Um ingrediente completo, para gravar DIRETO no banco (sem passar pelas
 * funções do app). Desde a Fase 6 o id e o `atualizadoEm` são obrigatórios.
 */
function ingredienteDeTeste(
  campos: Pick<Ingrediente, 'nome' | 'nomeNormalizado' | 'sinonimos'>,
): Ingrediente {
  return { id: novoId(), atualizadoEm: agoraISO(), ...campos }
}

describe('obterOuCriarIngrediente', () => {
  it('cria o ingrediente quando ele não existe', async () => {
    const tomate = await obterOuCriarIngrediente('Tomates')

    // Fase 6: o id é um UUID gerado no aparelho, e o registro tem carimbo de tempo.
    expect(ehUuid(tomate.id)).toBe(true)
    expect(tomate.atualizadoEm).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(tomate.nomeNormalizado).toBe('tomate')
    expect(await db.ingredientes.count()).toBe(1)
  })

  it('reaproveita o mesmo registro para outra forma de escrever', async () => {
    const primeiro = await obterOuCriarIngrediente('Tomate')
    const segundo = await obterOuCriarIngrediente('  TOMATES ')

    expect(segundo.id).toBe(primeiro.id)
    expect(await db.ingredientes.count()).toBe(1)
  })

  it('reaproveita o mesmo registro para um sinônimo', async () => {
    const mandioca = await obterOuCriarIngrediente('Mandioca')
    const aipim = await obterOuCriarIngrediente('Aipim')

    expect(aipim.id).toBe(mandioca.id)
    // O nome de exibição continua o da primeira vez.
    expect(aipim.nome).toBe('Mandioca')
  })

  it('não duplica quando chamado várias vezes ao mesmo tempo', async () => {
    // Promise.all dispara as três chamadas juntas e espera todas terminarem.
    // A transação dentro de obterOuCriarIngrediente evita a "condição de
    // corrida" (race condition) que criaria três registros.
    const resultados = await Promise.all([
      obterOuCriarIngrediente('cebola'),
      obterOuCriarIngrediente('Cebolas'),
      obterOuCriarIngrediente('CEBOLA'),
    ])

    const ids = new Set(resultados.map((r) => r.id))
    expect(ids.size).toBe(1)
    expect(await db.ingredientes.count()).toBe(1)
  })

  it('grava a marca de ingrediente básico', async () => {
    await obterOuCriarIngrediente('Sal')

    const salvo = await db.ingredientes.where('nomeNormalizado').equals('sal').first()
    expect(salvo?.basico).toBe(true)
  })

  it('recusa nome sem letras nem números', async () => {
    await expect(obterOuCriarIngrediente('   ')).rejects.toThrow('Nome de ingrediente inválido')
    expect(await db.ingredientes.count()).toBe(0)
  })
})

describe('buscarIngrediente', () => {
  it('devolve undefined quando o ingrediente não existe', async () => {
    expect(await buscarIngrediente('tomate')).toBeUndefined()
  })

  it('devolve undefined para nome vazio', async () => {
    expect(await buscarIngrediente('')).toBeUndefined()
  })

  it('acha por um sinônimo guardado no registro (índice multiEntry)', async () => {
    // Sinônimo fora da lista padrão, gravado direto no registro.
    await db.ingredientes.add(
      ingredienteDeTeste({ nome: 'Feijão', nomeNormalizado: 'feijao', sinonimos: ['carioquinha'] }),
    )

    const achado = await buscarIngrediente('Carioquinhas')
    expect(achado?.nome).toBe('Feijão')
  })
})

describe('schema do banco', () => {
  it('o índice único impede dois ingredientes com a mesma chave', async () => {
    await db.ingredientes.add(
      ingredienteDeTeste({ nome: 'Ovo', nomeNormalizado: 'ovo', sinonimos: [] }),
    )

    // Gravar direto (sem obterOuCriarIngrediente) uma chave repetida: o
    // próprio banco recusa, com um erro do tipo "ConstraintError".
    // É a última linha de defesa contra duplicatas.
    await expect(
      db.ingredientes.add(
        ingredienteDeTeste({ nome: 'Ovos', nomeNormalizado: 'ovo', sinonimos: [] }),
      ),
    ).rejects.toThrow()
  })

  it('a chave composta impede repetir o ingrediente na mesma receita', async () => {
    const [receita1, receita2, ingrediente] = [novoId(), novoId(), novoId()]
    await db.ingredientesReceita.add({ receitaId: receita1, ingredienteId: ingrediente })

    await expect(
      db.ingredientesReceita.add({ receitaId: receita1, ingredienteId: ingrediente }),
    ).rejects.toThrow()
    // O mesmo ingrediente em OUTRA receita é permitido.
    await db.ingredientesReceita.add({ receitaId: receita2, ingredienteId: ingrediente })
    expect(await db.ingredientesReceita.where('ingredienteId').equals(ingrediente).count()).toBe(2)
  })

  it('um ingrediente só pode aparecer uma vez na despensa', async () => {
    const ingredienteId = novoId()
    await db.despensa.add({ id: novoId(), atualizadoEm: agoraISO(), ingredienteId })

    await expect(
      db.despensa.add({ id: novoId(), atualizadoEm: agoraISO(), ingredienteId, quantidade: 2 }),
    ).rejects.toThrow()
  })
})
