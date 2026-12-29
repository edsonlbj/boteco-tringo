/**
 * Testes do "driver" da nuvem sem rede: a tradução entre os formatos e a
 * ORDEM dos passos de envio (a execução no Supabase de verdade é coberta
 * pelo teste manual descrito em docs/fase-6.md).
 */
import { describe, expect, it } from 'vitest'
import { fotoVazia, diferencas } from '../domain/sincronizacao'
import type { ItemDespensa } from '../domain/tipos'
import {
  deLinhaItem,
  deLinhaLapide,
  normalizarInstante,
  paraLinhaItem,
  passosDeEnvio,
} from './nuvem'

const ID_ITEM = '11111111-1111-4111-8111-111111111111'
const ID_TOMATE = '22222222-2222-4222-8222-222222222222'

describe('tradução entre o app e a nuvem', () => {
  it('normaliza o instante do Postgres para o formato do app', () => {
    expect(normalizarInstante('2026-12-13T10:00:00+00:00')).toBe('2026-12-13T10:00:00.000Z')
    expect(normalizarInstante('2026-12-13T07:00:00.123-03:00')).toBe('2026-12-13T10:00:00.123Z')
  })

  it('ao baixar, `null` vira campo ausente', () => {
    const item = deLinhaItem({
      id: ID_ITEM,
      ingrediente_id: ID_TOMATE,
      quantidade: null,
      unidade: null,
      validade: '2026-12-31',
      atualizado_em: '2026-12-13T10:00:00+00:00',
      user_id: 'qualquer',
    })

    expect(item).toEqual({
      id: ID_ITEM,
      ingredienteId: ID_TOMATE,
      validade: '2026-12-31',
      atualizadoEm: '2026-12-13T10:00:00.000Z',
    })
    expect('quantidade' in item).toBe(false)
  })

  it('ao enviar, campo ausente vira `null` explícito (para APAGAR o valor antigo na nuvem)', () => {
    const item: ItemDespensa = {
      id: ID_ITEM,
      ingredienteId: ID_TOMATE,
      atualizadoEm: '2026-12-13T10:00:00.000Z',
    }

    expect(paraLinhaItem(item)).toMatchObject({ quantidade: null, unidade: null, validade: null })
  })

  it('ida e volta preservam o item', () => {
    const item: ItemDespensa = {
      id: ID_ITEM,
      ingredienteId: ID_TOMATE,
      quantidade: 0.5,
      unidade: 'kg',
      atualizadoEm: '2026-12-13T10:00:00.000Z',
    }
    const linha = { ...paraLinhaItem(item), user_id: 'qualquer' } as Parameters<
      typeof deLinhaItem
    >[0]

    expect(deLinhaItem(linha)).toEqual(item)
  })

  it('lápide com tabela desconhecida é ignorada', () => {
    expect(
      deLinhaLapide({
        tabela: 'outra',
        id: ID_ITEM,
        apagado_em: '2026-12-13T10:00:00+00:00',
        user_id: 'x',
      }),
    ).toBeUndefined()
  })
})

describe('passosDeEnvio', () => {
  it('nada a enviar: nenhum passo', () => {
    expect(passosDeEnvio(diferencas(fotoVazia(), fotoVazia()), [])).toEqual([])
  })

  it('ordem: lápides, apagar (ligações → itens → receitas → ingredientes), gravar (ingredientes → receitas → itens → ligações)', () => {
    const quando = '2026-12-13T10:00:00.000Z'
    const ingrediente = {
      id: ID_TOMATE,
      nome: 'Tomate',
      nomeNormalizado: 'tomate',
      sinonimos: [],
      atualizadoEm: quando,
    }
    const receita = {
      id: 'r',
      nome: 'Molho',
      modoPreparo: '-',
      porcoes: 1,
      tags: [],
      atualizadoEm: quando,
    }
    const de = {
      ...fotoVazia(),
      ingredientes: [{ ...ingrediente, id: 'velho' }],
      despensa: [{ id: 'item-velho', ingredienteId: 'velho', atualizadoEm: quando }],
      receitas: [{ ...receita, id: 'receita-velha' }],
      ingredientesReceita: [{ receitaId: 'receita-velha', ingredienteId: 'velho' }],
    }
    const para = {
      ...fotoVazia(),
      ingredientes: [ingrediente],
      despensa: [{ id: ID_ITEM, ingredienteId: ID_TOMATE, atualizadoEm: quando }],
      receitas: [receita],
      ingredientesReceita: [{ receitaId: 'r', ingredienteId: ID_TOMATE }],
    }
    const lapide = { tabela: 'despensa' as const, id: 'item-velho', apagadoEm: quando }

    const passos = passosDeEnvio(diferencas(de, para), [lapide])

    expect(
      passos.map((p) => (p.tipo === 'apagarLigacoes' ? p.tipo : `${p.tipo} ${p.tabela}`)),
    ).toEqual([
      'gravar exclusoes',
      'apagarLigacoes',
      'apagar despensa',
      'apagar receitas',
      'apagar ingredientes',
      'gravar ingredientes',
      'gravar receitas',
      'gravar despensa',
      'gravar ingredientes_receita',
    ])
  })
})
