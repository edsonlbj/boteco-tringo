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
import { compararSugestoes, sugerirReceitas, type ReceitaParaSugestao } from './sugestoes'
import type { Ingrediente, ItemDespensa } from './tipos'

// ---------------------------------------------------------------------------
// Fábricas de dados de teste
// ---------------------------------------------------------------------------

const HOJE = '2026-12-06'

/** O algoritmo não olha para o `atualizadoEm`; qualquer valor serve. */
const CARIMBO = '2026-12-01T10:00:00.000Z'

/**
 * Ids de teste: "id-1", "id-2"... Desde a Fase 6 o id é um texto (UUID). O
 * algoritmo só compara ids entre si, então não precisam ser UUIDs de verdade.
 */
let contador = 0
function proximoId(): string {
  contador += 1
  return `id-${contador}`
}

/** Um ingrediente. `basico: true` para sal, água etc. */
function ing(nome: string, basico = false): Ingrediente {
  return {
    id: proximoId(),
    atualizadoEm: CARIMBO,
    nome,
    nomeNormalizado: nome,
    sinonimos: [],
    basico,
  }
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
  const id = proximoId()
  return {
    receita: { id, atualizadoEm: CARIMBO, nome, modoPreparo: '', porcoes: 1, tags: [], ...extras },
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
  return ingredientes.map((ingrediente) => ({
    id: proximoId(),
    atualizadoEm: CARIMBO,
    ingredienteId: ingrediente.id,
  }))
}

/** Os nomes das receitas de um grupo, para asserções curtas. */
function nomes(sugestoes: { receita: ReceitaParaSugestao }[]): string[] {
  return sugestoes.map((s) => s.receita.receita.nome)
}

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

describe('sugerirReceitas: naGeladeira (para o "Cozinhei!")', () => {
  it('lista o que a receita usa e está na despensa, inclusive opcionais, sem básicos', () => {
    const omelete = receita('Omelete', [ovo, queijo, sal, opc(cebolinha)])

    const { agora } = sugerirReceitas(
      naDespensa(ovo, queijo, cebolinha, sal, tomate),
      [omelete],
      HOJE,
    )

    // Nem o sal (básico) nem o tomate (fora da receita) entram.
    expect(agora[0].naGeladeira).toEqual([ovo, queijo, cebolinha])
  })

  it('não inclui o que falta', () => {
    const bolo = receita('Bolo', [ovo, leite])

    const { faltaPouco } = sugerirReceitas(naDespensa(ovo), [bolo], HOJE)

    expect(faltaPouco[0].naGeladeira).toEqual([ovo])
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
    const receitas = [
      receita('Ovo frito', [ovo]),
      receita('Abobrinha', [ovo]),
      receita('Égua', [ovo]),
    ]

    const { agora } = sugerirReceitas(naDespensa(ovo), receitas, HOJE)

    // "Égua" fica entre "Abobrinha" e "Ovo frito", e não no fim da lista.
    expect(nomes(agora)).toEqual(['Abobrinha', 'Égua', 'Ovo frito'])
  })

  it('põe primeiro quem usa ingredientes perto do vencimento', () => {
    const despensa: ItemDespensa[] = [
      { id: 'item-900', atualizadoEm: CARIMBO, ingredienteId: ovo.id, validade: '2027-01-30' },
      { id: 'item-901', atualizadoEm: CARIMBO, ingredienteId: leite.id, validade: '2026-12-07' }, // vence amanhã
      { id: 'item-902', atualizadoEm: CARIMBO, ingredienteId: queijo.id },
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
      { id: 'item-910', atualizadoEm: CARIMBO, ingredienteId: tomate.id, validade: HOJE }, // vence hoje
      { id: 'item-911', atualizadoEm: CARIMBO, ingredienteId: queijo.id },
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
