/**
 * Testes da conversão ids numéricos → UUID (função pura).
 *
 * Cobre o caso "normal" (um banco completo) e os casos de borda: listas
 * vazias, órfãos e ids que se repetem entre tabelas diferentes. A migração
 * num banco de verdade é testada em db/migracao.test.ts.
 */
import { describe, expect, it } from 'vitest'
import { converterDadosV1, type DadosV1 } from './migracaoUuid'

const AGORA = '2026-12-12T12:00:00.000Z'

/**
 * Gerador de ids previsível: "id-1", "id-2"... Não são UUIDs válidos, mas a
 * conversão não confere o formato, e assim fica fácil ver QUAL id foi parar
 * onde (como um seed fixo numa simulação).
 */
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

  it('converte um banco completo e mantém as referências apontando certo', () => {
    const dados: DadosV1 = {
      ingredientes: [
        { id: 1, nome: 'Ovo', nomeNormalizado: 'ovo', sinonimos: [] },
        { id: 2, nome: 'Sal', nomeNormalizado: 'sal', sinonimos: [], basico: true },
      ],
      despensa: [{ id: 1, ingredienteId: 1, validade: '2026-12-10' }],
      receitas: [{ id: 1, nome: 'Ovo cozido', modoPreparo: 'Cozinhe.', porcoes: 1, tags: [] }],
      ingredientesReceita: [
        { receitaId: 1, ingredienteId: 1, quantidade: 2, ordem: 0 },
        { receitaId: 1, ingredienteId: 2, opcional: true, ordem: 1 },
      ],
    }

    const convertidos = converterDadosV1(dados, geradorDeTeste(), AGORA)

    // Ordem de geração: ingredientes (id-1, id-2), receitas (id-3), despensa (id-4).
    expect(convertidos).toEqual({
      ingredientes: [
        { id: 'id-1', atualizadoEm: AGORA, nome: 'Ovo', nomeNormalizado: 'ovo', sinonimos: [] },
        {
          id: 'id-2',
          atualizadoEm: AGORA,
          nome: 'Sal',
          nomeNormalizado: 'sal',
          sinonimos: [],
          basico: true,
        },
      ],
      receitas: [
        {
          id: 'id-3',
          atualizadoEm: AGORA,
          nome: 'Ovo cozido',
          modoPreparo: 'Cozinhe.',
          porcoes: 1,
          tags: [],
        },
      ],
      despensa: [
        { id: 'id-4', atualizadoEm: AGORA, ingredienteId: 'id-1', validade: '2026-12-10' },
      ],
      ingredientesReceita: [
        { receitaId: 'id-3', ingredienteId: 'id-1', quantidade: 2, ordem: 0 },
        { receitaId: 'id-3', ingredienteId: 'id-2', opcional: true, ordem: 1 },
      ],
    })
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
