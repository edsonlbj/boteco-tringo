/**
 * Testes do algoritmo de sugestão (função pura: sem banco, sem tela).
 *
 * Montamos os dados à mão com pequenas funções "fábrica" (`ing`, `receita`,
 * `naDespensa`). Assim cada teste mostra só o que importa para ele, e o
 * resto é preenchido com valores padrão. Analogia: as tasks de geração de
 * estímulo de um testbench, que montam uma transação válida e deixam o teste
 * mudar só os campos que quer exercitar.
 */
import { describe, expect, it } from 'vitest'
import {
  compararSugestoes,
  paraDataISO,
  somarDias,
  sugerirReceitas,
  venceEmBreve,
  type ReceitaParaSugestao,
} from './sugestoes'
import type { Ingrediente, ItemDespensa } from './tipos'

// ---------------------------------------------------------------------------
// Fábricas de dados de teste
// ---------------------------------------------------------------------------

const HOJE = '2026-12-06'

let proximoId = 1

/** Um ingrediente. `basico: true` para sal, água etc. */
function ing(nome: string, basico = false): Ingrediente {
  return { id: proximoId++, nome, nomeNormalizado: nome, sinonimos: [], basico }
}

const ovo = ing('ovo')
const leite = ing('leite')
const farinha = ing('farinha')
const queijo = ing('queijo')
const tomate = ing('tomate')
const cebolinha = ing('cebolinha')
const sal = ing('sal', true)

type ItemReceita = Ingrediente | { ingrediente: Ingrediente; opcional: true }

/**
 * Uma receita. Os ingredientes podem ser passados direto (obrigatórios) ou
 * como `opc(x)` (opcionais).
 */
function receita(
  nome: string,
  itens: ItemReceita[],
  extras: { tempo?: number } = {},
): ReceitaParaSugestao {
  const id = proximoId++
  return {
    receita: { id, nome, modoPreparo: '', porcoes: 1, tags: [], ...extras },
    ingredientes: itens.map((item, ordem) => {
      // `'opcional' in item` distingue as duas formas aceitas em ItemReceita.
      const ingrediente = 'opcional' in item ? item.ingrediente : item
      return {
        ingrediente,
        uso: { receitaId: id, ingredienteId: ingrediente.id, opcional: 'opcional' in item, ordem },
      }
    }),
  }
}

function opc(ingrediente: Ingrediente) {
  return { ingrediente, opcional: true as const }
}

/** Itens de despensa para estes ingredientes (sem validade). */
function naDespensa(...ingredientes: Ingrediente[]): ItemDespensa[] {
  return ingredientes.map((ingrediente) => ({ id: proximoId++, ingredienteId: ingrediente.id }))
}

/** Os nomes das receitas de um grupo, para asserções curtas. */
function nomes(sugestoes: { receita: ReceitaParaSugestao }[]): string[] {
  return sugestoes.map((s) => s.receita.receita.nome)
}

// ---------------------------------------------------------------------------
// Datas
// ---------------------------------------------------------------------------

describe('paraDataISO', () => {
  it('usa o dia LOCAL, com zeros à esquerda', () => {
    // new Date(ano, mês, dia, hora) usa o fuso local; o mês começa em 0.
    expect(paraDataISO(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
    expect(paraDataISO(new Date(2026, 11, 31, 0, 0))).toBe('2026-12-31')
  })
})

describe('somarDias', () => {
  it('soma dentro do mês', () => {
    expect(somarDias('2026-12-06', 3)).toBe('2026-12-09')
  })

  it('vira o mês e o ano', () => {
    expect(somarDias('2026-12-30', 3)).toBe('2027-01-02')
    expect(somarDias('2028-02-28', 1)).toBe('2028-02-29') // ano bissexto
  })

  it('aceita zero e números negativos', () => {
    expect(somarDias('2026-12-06', 0)).toBe('2026-12-06')
    expect(somarDias('2026-03-01', -1)).toBe('2026-02-28')
  })
})

describe('venceEmBreve', () => {
  it('considera de hoje até 3 dias à frente', () => {
    expect(venceEmBreve('2026-12-06', HOJE)).toBe(true)
    expect(venceEmBreve('2026-12-09', HOJE)).toBe(true)
  })

  it('ignora validade distante, já vencida ou não informada', () => {
    expect(venceEmBreve('2026-12-10', HOJE)).toBe(false)
    expect(venceEmBreve('2026-12-05', HOJE)).toBe(false)
    expect(venceEmBreve(undefined, HOJE)).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// O algoritmo
// ---------------------------------------------------------------------------

describe('sugerirReceitas: agrupamento', () => {
  const omelete = receita('Omelete', [ovo, queijo])

  it('põe em "agora" a receita com todos os ingredientes', () => {
    const { agora, faltaPouco } = sugerirReceitas(naDespensa(ovo, queijo), [omelete], HOJE)

    expect(nomes(agora)).toEqual(['Omelete'])
    expect(agora[0].cobertura).toBe(1)
    expect(agora[0].faltando).toEqual([])
    expect(faltaPouco).toEqual([])
  })

  it('põe em "falta pouco" quando falta 1, dizendo qual', () => {
    const { agora, faltaPouco } = sugerirReceitas(naDespensa(ovo), [omelete], HOJE)

    expect(agora).toEqual([])
    expect(nomes(faltaPouco)).toEqual(['Omelete'])
    expect(faltaPouco[0].faltando).toEqual([queijo])
    expect(faltaPouco[0].cobertura).toBe(0.5)
  })

  it('aceita até 2 faltando e descarta a partir de 3', () => {
    const bolo = receita('Bolo', [ovo, leite, farinha])
    const pizza = receita('Pizza', [farinha, queijo, tomate, leite])

    const { faltaPouco } = sugerirReceitas(naDespensa(ovo), [bolo, pizza], HOJE)

    // Bolo: faltam leite e farinha (2) → entra. Pizza: faltam 4 → fica de fora.
    expect(nomes(faltaPouco)).toEqual(['Bolo'])
    expect(faltaPouco[0].faltando).toEqual([leite, farinha])
  })

  it('ignora ingredientes opcionais', () => {
    const omeleteComCebolinha = receita('Omelete', [ovo, opc(cebolinha)])

    const { agora } = sugerirReceitas(naDespensa(ovo), [omeleteComCebolinha], HOJE)

    expect(nomes(agora)).toEqual(['Omelete'])
    expect(agora[0].obrigatorios).toBe(1)
  })

  it('considera os ingredientes básicos sempre disponíveis', () => {
    const ovoCozido = receita('Ovo cozido', [ovo, sal])

    const { agora } = sugerirReceitas(naDespensa(ovo), [ovoCozido], HOJE)

    expect(nomes(agora)).toEqual(['Ovo cozido'])
    expect(agora[0].faltando).toEqual([])
  })

  it('receita sem ingredientes obrigatórios dá para fazer (sem dividir por zero)', () => {
    const soBasicos = receita('Água com sal', [sal, opc(cebolinha)])
    const vazia = receita('Vazia', [])

    const { agora } = sugerirReceitas([], [soBasicos, vazia], HOJE)

    expect(nomes(agora)).toEqual(['Água com sal', 'Vazia'])
    expect(agora.every((s) => s.cobertura === 1)).toBe(true)
  })

  it('funciona com listas vazias', () => {
    expect(sugerirReceitas([], [], HOJE)).toEqual({ agora: [], faltaPouco: [] })
    expect(sugerirReceitas(naDespensa(ovo), [], HOJE)).toEqual({ agora: [], faltaPouco: [] })
  })

  it('com a despensa vazia, só sugere o que falta pouco', () => {
    const { agora, faltaPouco } = sugerirReceitas([], [omelete], HOJE)

    expect(agora).toEqual([])
    expect(faltaPouco[0].faltando).toEqual([ovo, queijo])
    expect(faltaPouco[0].cobertura).toBe(0)
  })

  it('ignora itens da despensa que nenhuma receita usa', () => {
    const { agora } = sugerirReceitas(naDespensa(ovo, queijo, tomate, leite), [omelete], HOJE)

    expect(nomes(agora)).toEqual(['Omelete'])
  })
})

describe('sugerirReceitas: ordenação', () => {
  it('ordena por cobertura e depois por tempo de preparo', () => {
    const receitas = [
      receita('Lenta', [ovo, leite], { tempo: 60 }),
      receita('Sem tempo', [ovo, leite]),
      receita('Rápida', [ovo, leite], { tempo: 10 }),
      // 2 de 3 = 67% de cobertura, contra 50% das outras.
      receita('Quase toda', [ovo, farinha, queijo], { tempo: 90 }),
    ]

    const { faltaPouco } = sugerirReceitas(naDespensa(ovo, farinha), receitas, HOJE)

    expect(nomes(faltaPouco)).toEqual(['Quase toda', 'Rápida', 'Lenta', 'Sem tempo'])
  })

  it('desempata pelo nome em ordem alfabética do português', () => {
    const receitas = [receita('Ovo frito', [ovo]), receita('Abobrinha', [ovo]), receita('Égua', [ovo])]

    const { agora } = sugerirReceitas(naDespensa(ovo), receitas, HOJE)

    // "Égua" fica entre "Abobrinha" e "Ovo frito", e não no fim da lista.
    expect(nomes(agora)).toEqual(['Abobrinha', 'Égua', 'Ovo frito'])
  })

  it('põe primeiro quem usa ingredientes perto do vencimento', () => {
    const despensa: ItemDespensa[] = [
      { id: 900, ingredienteId: ovo.id, validade: '2027-01-30' },
      { id: 901, ingredienteId: leite.id, validade: '2026-12-07' }, // vence amanhã
      { id: 902, ingredienteId: queijo.id },
    ]
    const receitas = [
      receita('Omelete', [ovo, queijo], { tempo: 5 }),
      receita('Mingau', [leite], { tempo: 30 }),
    ]

    const { agora } = sugerirReceitas(despensa, receitas, HOJE)

    // Mingau é mais demorado, mas usa o leite que vence amanhã.
    expect(nomes(agora)).toEqual(['Mingau', 'Omelete'])
    expect(agora[0].vencendo).toEqual([leite])
    expect(agora[1].vencendo).toEqual([])
  })

  it('o vencimento vem antes da cobertura', () => {
    const despensa: ItemDespensa[] = [
      { id: 910, ingredienteId: tomate.id, validade: HOJE }, // vence hoje
      { id: 911, ingredienteId: queijo.id },
    ]
    const receitas = [
      receita('Salada', [queijo, cebolinha]), // cobertura 1/2
      receita('Molho', [tomate, leite, farinha]), // cobertura 1/3, mas usa o tomate
    ]

    const { faltaPouco } = sugerirReceitas(despensa, receitas, HOJE)

    expect(nomes(faltaPouco)).toEqual(['Molho', 'Salada'])
  })

  it('compararSugestoes devolve 0 (empate) para a mesma sugestão', () => {
    const [a] = sugerirReceitas(naDespensa(ovo), [receita('X', [ovo])], HOJE).agora
    expect(compararSugestoes(a, a)).toBe(0)
  })
})
