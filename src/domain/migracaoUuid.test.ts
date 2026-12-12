/**
 * Testes da conversão ids numéricos → UUID (função pura).
 *
 * O caso "normal" (backup completo) já é coberto em backup.test.ts. Aqui
 * ficam os casos de borda: listas vazias, órfãos e ids que se repetem entre
 * tabelas diferentes.
 */
import { describe, expect, it } from 'vitest'
import { converterDadosV1, type DadosV1 } from './migracaoUuid'

const AGORA = '2026-12-12T12:00:00.000Z'

/** Gerador previsível: "id-1", "id-2"... (veja backup.test.ts). */
function geradorDeTeste(): () => string {
  let n = 0
  return () => `id-${++n}`
}

function vazio(): DadosV1 {
  return { ingredientes: [], despensa: [], receitas: [], ingredientesReceita: [] }
}

describe('converterDadosV1', () => {
  it('banco vazio continua vazio', () => {
    expect(converterDadosV1(vazio(), geradorDeTeste(), AGORA)).toEqual(vazio())
  })

  it('o mesmo número em tabelas diferentes vira UUIDs diferentes', () => {
    // No formato antigo, cada tabela contava a partir de 1: o ingrediente 1 e
    // a receita 1 eram coisas diferentes com o mesmo número.
    const dados: DadosV1 = {
      ...vazio(),
      ingredientes: [{ id: 1, nome: 'Ovo', nomeNormalizado: 'ovo', sinonimos: [] }],
      receitas: [{ id: 1, nome: 'Ovo cozido', modoPreparo: '', porcoes: 1, tags: [] }],
      ingredientesReceita: [{ receitaId: 1, ingredienteId: 1 }],
    }

    const convertidos = converterDadosV1(dados, geradorDeTeste(), AGORA)

    expect(convertidos.ingredientes[0].id).toBe('id-1')
    expect(convertidos.receitas[0].id).toBe('id-2')
    expect(convertidos.ingredientesReceita).toEqual([{ receitaId: 'id-2', ingredienteId: 'id-1' }])
  })

  it('todos os registros principais ganham o atualizadoEm informado', () => {
    const dados: DadosV1 = {
      ...vazio(),
      ingredientes: [{ id: 5, nome: 'Ovo', nomeNormalizado: 'ovo', sinonimos: [] }],
      despensa: [{ id: 9, ingredienteId: 5 }],
    }

    const convertidos = converterDadosV1(dados, geradorDeTeste(), AGORA)

    expect(convertidos.ingredientes[0].atualizadoEm).toBe(AGORA)
    expect(convertidos.despensa[0].atualizadoEm).toBe(AGORA)
  })

  it('descarta "órfãos" (referências para algo que não existe) sem falhar', () => {
    const dados: DadosV1 = {
      ...vazio(),
      ingredientes: [{ id: 1, nome: 'Ovo', nomeNormalizado: 'ovo', sinonimos: [] }],
      receitas: [{ id: 1, nome: 'Ovo cozido', modoPreparo: '', porcoes: 1, tags: [] }],
      despensa: [
        { id: 1, ingredienteId: 1 },
        { id: 2, ingredienteId: 42 }, // ingrediente 42 não existe
      ],
      ingredientesReceita: [
        { receitaId: 1, ingredienteId: 1 },
        { receitaId: 7, ingredienteId: 1 }, // receita 7 não existe
      ],
    }

    const convertidos = converterDadosV1(dados, geradorDeTeste(), AGORA)

    expect(convertidos.despensa).toHaveLength(1)
    expect(convertidos.ingredientesReceita).toHaveLength(1)
  })

  it('mantém os outros campos como estavam', () => {
    const dados: DadosV1 = {
      ...vazio(),
      ingredientes: [{ id: 1, nome: 'Sal', nomeNormalizado: 'sal', sinonimos: [], basico: true }],
      despensa: [{ id: 1, ingredienteId: 1, quantidade: 2, unidade: 'kg', validade: '2027-01-01' }],
    }

    const convertidos = converterDadosV1(dados, geradorDeTeste(), AGORA)

    expect(convertidos.ingredientes[0]).toMatchObject({ nome: 'Sal', basico: true })
    expect(convertidos.despensa[0]).toMatchObject({
      quantidade: 2,
      unidade: 'kg',
      validade: '2027-01-01',
    })
  })
})
