/**
 * Testes da regra de sincronização (função pura, sem banco nem rede).
 *
 * Cada teste monta duas "fotos" (aparelho e nuvem) à mão e confere o plano.
 * Analogia: testes dirigidos do modelo de referência do protocolo de
 * coerência, um cenário de corrida por teste.
 */
import { describe, expect, it } from 'vitest'
import {
  diferencaVazia,
  fotoVazia,
  mesclar,
  planejarSincronizacao,
  type Foto,
} from './sincronizacao'
import type { Ingrediente, IngredienteReceita, ItemDespensa, Receita } from './tipos'

// ---------------------------------------------------------------------------
// Fábricas de dados de teste: só os campos que importam em cada teste.
// ---------------------------------------------------------------------------

// Ids fixos e legíveis. A ORDEM importa na fusão de ingredientes (vence o
// menor), por isso "a..." < "b..." < "c...".
const ID_A = 'aaaaaaaa-0000-4000-8000-000000000000'
const ID_B = 'bbbbbbbb-0000-4000-8000-000000000000'
const ID_C = 'cccccccc-0000-4000-8000-000000000000'
const ID_D = 'dddddddd-0000-4000-8000-000000000000'
const ID_R = 'eeeeeeee-0000-4000-8000-000000000000'

const ONTEM = '2026-12-12T10:00:00.000Z'
const HOJE = '2026-12-13T10:00:00.000Z'
const AGORA = '2026-12-13T12:00:00.000Z'

function ingrediente(id: string, nome: string, atualizadoEm = ONTEM): Ingrediente {
  return { id, nome, nomeNormalizado: nome.toLowerCase(), sinonimos: [], atualizadoEm }
}

function item(
  id: string,
  ingredienteId: string,
  atualizadoEm = ONTEM,
  extra: Partial<ItemDespensa> = {},
): ItemDespensa {
  return { id, ingredienteId, atualizadoEm, ...extra }
}

function receita(id: string, nome: string, atualizadoEm = ONTEM): Receita {
  return { id, nome, modoPreparo: 'Misture.', porcoes: 2, tags: [], atualizadoEm }
}

function ligacao(receitaId: string, ingredienteId: string, ordem = 0): IngredienteReceita {
  return { receitaId, ingredienteId, opcional: false, ordem }
}

/** Uma foto com só alguns campos preenchidos. */
function foto(parcial: Partial<Foto>): Foto {
  return { ...fotoVazia(), ...parcial }
}

// ---------------------------------------------------------------------------

describe('planejarSincronizacao: casos básicos', () => {
  it('dois lados vazios: nada a fazer', () => {
    const plano = planejarSincronizacao(fotoVazia(), fotoVazia(), AGORA)
    expect(diferencaVazia(plano.paraLocal)).toBe(true)
    expect(diferencaVazia(plano.paraNuvem)).toBe(true)
    expect(plano.lapidesParaNuvem).toEqual([])
  })

  it('primeira sincronização: o que só existe no aparelho sobe para a nuvem', () => {
    const tomate = ingrediente(ID_A, 'Tomate')
    const local = foto({ ingredientes: [tomate], despensa: [item(ID_B, ID_A)] })

    const plano = planejarSincronizacao(local, fotoVazia(), AGORA)

    expect(plano.paraNuvem.ingredientes.gravar).toEqual([tomate])
    expect(plano.paraNuvem.despensa.gravar).toHaveLength(1)
    expect(diferencaVazia(plano.paraLocal)).toBe(true)
  })

  it('aparelho novo: o que só existe na nuvem desce para o aparelho', () => {
    const nuvem = foto({
      ingredientes: [ingrediente(ID_A, 'Tomate')],
      receitas: [receita(ID_R, 'Molho')],
      ingredientesReceita: [ligacao(ID_R, ID_A)],
    })

    const plano = planejarSincronizacao(fotoVazia(), nuvem, AGORA)

    expect(plano.paraLocal.ingredientes.gravar).toHaveLength(1)
    expect(plano.paraLocal.receitas.gravar).toHaveLength(1)
    expect(plano.paraLocal.ingredientesReceita.gravar).toEqual([ligacao(ID_R, ID_A)])
    expect(diferencaVazia(plano.paraNuvem)).toBe(true)
  })
})

describe('a última escrita vence', () => {
  it('edição mais nova no aparelho vai para a nuvem', () => {
    const naNuvem = receita(ID_R, 'Molho', ONTEM)
    const noAparelho = { ...receita(ID_R, 'Molho da vó', HOJE) }

    const plano = planejarSincronizacao(
      foto({ receitas: [noAparelho] }),
      foto({ receitas: [naNuvem] }),
      AGORA,
    )

    expect(plano.paraNuvem.receitas.gravar).toEqual([noAparelho])
    expect(plano.paraLocal.receitas.gravar).toEqual([])
  })

  it('edição mais nova na nuvem desce para o aparelho', () => {
    const naNuvem = receita(ID_R, 'Molho da vó', HOJE)
    const noAparelho = receita(ID_R, 'Molho', ONTEM)

    const plano = planejarSincronizacao(
      foto({ receitas: [noAparelho] }),
      foto({ receitas: [naNuvem] }),
      AGORA,
    )

    expect(plano.paraLocal.receitas.gravar).toEqual([naNuvem])
    expect(plano.paraNuvem.receitas.gravar).toEqual([])
  })

  it('empate de horário com conteúdo diferente: os dois aparelhos escolhem o MESMO', () => {
    const versao1 = receita(ID_R, 'Molho', HOJE)
    const versao2 = receita(ID_R, 'Molho da vó', HOJE)

    // "Celular" e "computador" rodando a mesma regra com os lados trocados.
    const noCelular = mesclar(foto({ receitas: [versao1] }), foto({ receitas: [versao2] }), AGORA)
    const noComputador = mesclar(
      foto({ receitas: [versao2] }),
      foto({ receitas: [versao1] }),
      AGORA,
    )

    expect(noCelular.receitas).toEqual(noComputador.receitas)
  })
})

describe('diferenças de formato que NÃO são diferenças de conteúdo', () => {
  it('o mesmo instante escrito de dois jeitos (".000Z" e "+00:00") é igual', () => {
    const noAparelho = ingrediente(ID_A, 'Tomate', '2026-12-13T10:00:00.000Z')
    const naNuvem = { ...noAparelho, atualizadoEm: '2026-12-13T10:00:00+00:00' }

    const plano = planejarSincronizacao(
      foto({ ingredientes: [noAparelho] }),
      foto({ ingredientes: [naNuvem] }),
      AGORA,
    )

    expect(diferencaVazia(plano.paraLocal)).toBe(true)
    expect(diferencaVazia(plano.paraNuvem)).toBe(true)
  })

  it('campo ausente no aparelho e `basico: false` na nuvem são iguais', () => {
    const noAparelho = ingrediente(ID_A, 'Tomate') // sem `basico`
    const naNuvem = { ...noAparelho, basico: false }

    const plano = planejarSincronizacao(
      foto({ ingredientes: [noAparelho] }),
      foto({ ingredientes: [naNuvem] }),
      AGORA,
    )

    expect(diferencaVazia(plano.paraNuvem)).toBe(true)
  })

  it('a ordem das ligações não importa', () => {
    const r = receita(ID_R, 'Salada')
    const ligacoes = [ligacao(ID_R, ID_A, 0), ligacao(ID_R, ID_B, 1)]
    const ingredientes = [ingrediente(ID_A, 'Alface'), ingrediente(ID_B, 'Tomate')]

    const plano = planejarSincronizacao(
      foto({ ingredientes, receitas: [r], ingredientesReceita: ligacoes }),
      foto({ ingredientes, receitas: [r], ingredientesReceita: [...ligacoes].reverse() }),
      AGORA,
    )

    expect(diferencaVazia(plano.paraLocal)).toBe(true)
    expect(diferencaVazia(plano.paraNuvem)).toBe(true)
  })
})

describe('exclusões (lápides)', () => {
  const tomate = ingrediente(ID_A, 'Tomate')

  it('apagado no aparelho: apaga na nuvem e envia a lápide', () => {
    const lapide = { tabela: 'despensa' as const, id: ID_B, apagadoEm: HOJE }
    const local = foto({ ingredientes: [tomate], exclusoes: [lapide] })
    const nuvem = foto({ ingredientes: [tomate], despensa: [item(ID_B, ID_A, ONTEM)] })

    const plano = planejarSincronizacao(local, nuvem, AGORA)

    expect(plano.paraNuvem.despensa.apagar).toEqual([ID_B])
    expect(plano.lapidesParaNuvem).toEqual([lapide])
    // E o aparelho NÃO baixa o item de volta.
    expect(plano.paraLocal.despensa.gravar).toEqual([])
  })

  it('apagado em outro aparelho (lápide na nuvem): apaga aqui', () => {
    const lapide = { tabela: 'receitas' as const, id: ID_R, apagadoEm: HOJE }
    const local = foto({
      ingredientes: [tomate],
      receitas: [receita(ID_R, 'Molho', ONTEM)],
      ingredientesReceita: [ligacao(ID_R, ID_A)],
    })
    const nuvem = foto({ ingredientes: [tomate], exclusoes: [lapide] })

    const plano = planejarSincronizacao(local, nuvem, AGORA)

    expect(plano.paraLocal.receitas.apagar).toEqual([ID_R])
    expect(plano.paraLocal.ingredientesReceita.apagar).toEqual([
      { receitaId: ID_R, ingredienteId: ID_A },
    ])
    expect(plano.paraNuvem.receitas.gravar).toEqual([])
    expect(plano.lapidesParaNuvem).toEqual([]) // a nuvem já tem
  })

  it('editado DEPOIS de apagado em outro aparelho: a edição vence', () => {
    const lapide = { tabela: 'receitas' as const, id: ID_R, apagadoEm: ONTEM }
    const editada = receita(ID_R, 'Molho', HOJE)

    const plano = planejarSincronizacao(
      foto({ receitas: [editada] }),
      foto({ exclusoes: [lapide] }),
      AGORA,
    )

    expect(plano.mesclado.receitas).toEqual([editada])
    expect(plano.paraNuvem.receitas.gravar).toEqual([editada])
  })
})

describe('receitas e ligações viajam juntas', () => {
  it('a lista de ingredientes da versão vencedora substitui a outra', () => {
    const ingredientes = [
      ingrediente(ID_A, 'Alface'),
      ingrediente(ID_B, 'Tomate'),
      ingrediente(ID_C, 'Cebola'),
    ]
    const local = foto({
      ingredientes,
      receitas: [receita(ID_R, 'Salada', ONTEM)],
      ingredientesReceita: [ligacao(ID_R, ID_A, 0), ligacao(ID_R, ID_B, 1)],
    })
    const nuvem = foto({
      ingredientes,
      receitas: [receita(ID_R, 'Salada', HOJE)],
      ingredientesReceita: [ligacao(ID_R, ID_A, 0), ligacao(ID_R, ID_C, 1)],
    })

    const plano = planejarSincronizacao(local, nuvem, AGORA)

    expect(plano.paraLocal.ingredientesReceita.gravar).toEqual([ligacao(ID_R, ID_C, 1)])
    expect(plano.paraLocal.ingredientesReceita.apagar).toEqual([
      { receitaId: ID_R, ingredienteId: ID_B },
    ])
    expect(diferencaVazia(plano.paraNuvem)).toBe(true)
  })
})

describe('ingrediente duplicado entre aparelhos', () => {
  it('"tomate" criado offline nos dois: funde no de menor id e reaponta tudo', () => {
    // Celular criou o tomate B e o pôs na geladeira e numa receita.
    const local = foto({
      ingredientes: [ingrediente(ID_B, 'Tomate')],
      despensa: [item(ID_C, ID_B)],
      receitas: [receita(ID_R, 'Molho')],
      ingredientesReceita: [ligacao(ID_R, ID_B)],
    })
    // Computador criou o tomate A (menor id) e já sincronizou.
    const nuvem = foto({ ingredientes: [ingrediente(ID_A, 'Tomate')] })

    const plano = planejarSincronizacao(local, nuvem, AGORA)

    expect(plano.mesclado.ingredientes.map((i) => i.id)).toEqual([ID_A])
    expect(plano.mesclado.despensa).toEqual([item(ID_C, ID_A, AGORA)])
    expect(plano.mesclado.ingredientesReceita).toEqual([ligacao(ID_R, ID_A)])
    // A receita mudou (a ligação), então ganha carimbo novo.
    expect(plano.mesclado.receitas[0].atualizadoEm).toBe(AGORA)
    // O tomate B vira lápide, para os outros aparelhos também o apagarem.
    expect(plano.lapidesParaNuvem).toContainEqual({
      tabela: 'ingredientes',
      id: ID_B,
      apagadoEm: AGORA,
    })
    expect(plano.paraLocal.ingredientes.apagar).toEqual([ID_B])
    expect(plano.paraLocal.ingredientes.gravar.map((i) => i.id)).toEqual([ID_A])
  })

  it('tomate na geladeira dos dois aparelhos: fica UM item (o mais novo)', () => {
    const local = foto({
      ingredientes: [ingrediente(ID_B, 'Tomate')],
      despensa: [item(ID_D, ID_B, ONTEM)],
    })
    const nuvem = foto({
      ingredientes: [ingrediente(ID_A, 'Tomate')],
      despensa: [item(ID_C, ID_A, HOJE, { validade: '2026-12-20' })],
    })

    const plano = planejarSincronizacao(local, nuvem, AGORA)

    // O item D foi reapontado (ganhou carimbo AGORA, mais novo que o C)...
    expect(plano.mesclado.despensa).toHaveLength(1)
    expect(plano.mesclado.despensa[0].id).toBe(ID_D)
    // ...e o C vira lápide.
    expect(plano.lapidesParaNuvem).toContainEqual({
      tabela: 'despensa',
      id: ID_C,
      apagadoEm: AGORA,
    })
  })

  it('aparelho atrasado ainda aponta para o tomate que outro aparelho já fundiu', () => {
    // Na nuvem: o tomate B já foi enterrado (fundido no A) por outro aparelho.
    const nuvem = foto({
      ingredientes: [ingrediente(ID_A, 'Tomate')],
      exclusoes: [{ tabela: 'ingredientes', id: ID_B, apagadoEm: HOJE }],
    })
    // Neste aparelho, a geladeira ainda aponta para o B.
    const local = foto({
      ingredientes: [ingrediente(ID_B, 'Tomate', ONTEM)],
      despensa: [item(ID_C, ID_B)],
    })

    const plano = planejarSincronizacao(local, nuvem, AGORA)

    // O item NÃO se perde: passa a apontar para o A.
    expect(plano.mesclado.despensa).toEqual([item(ID_C, ID_A, AGORA)])
  })

  it('a mesma receita com os dois tomates: fica uma ligação só', () => {
    const local = foto({
      ingredientes: [ingrediente(ID_A, 'Tomate'), ingrediente(ID_B, 'Tomate')],
      receitas: [receita(ID_R, 'Molho')],
      ingredientesReceita: [ligacao(ID_R, ID_B, 0), ligacao(ID_R, ID_A, 1)],
    })

    const mesclado = mesclar(local, fotoVazia(), AGORA)

    expect(mesclado.ingredientesReceita).toEqual([ligacao(ID_R, ID_A, 0)])
  })
})

describe('integridade', () => {
  it('item da despensa sem ingrediente é descartado (não violaria a chave estrangeira)', () => {
    const mesclado = mesclar(foto({ despensa: [item(ID_C, ID_A)] }), fotoVazia(), AGORA)
    expect(mesclado.despensa).toEqual([])
  })
})

describe('convergência', () => {
  it('depois de aplicar o plano nos dois lados, a próxima sincronização não tem nada a fazer', () => {
    // Um cenário com um pouco de tudo.
    const local = foto({
      ingredientes: [ingrediente(ID_B, 'Tomate'), ingrediente(ID_C, 'Cebola', HOJE)],
      despensa: [item(ID_D, ID_B)],
      receitas: [receita(ID_R, 'Molho', HOJE)],
      ingredientesReceita: [ligacao(ID_R, ID_B, 0), ligacao(ID_R, ID_C, 1)],
    })
    const nuvem = foto({
      ingredientes: [ingrediente(ID_A, 'Tomate'), ingrediente(ID_C, 'Cebola roxa', ONTEM)],
      receitas: [receita(ID_R, 'Molho velho', ONTEM)],
      ingredientesReceita: [ligacao(ID_R, ID_A, 0)],
    })

    const plano = planejarSincronizacao(local, nuvem, AGORA)
    // "Aplicar" = os dois lados passam a ter o estado mesclado. O aparelho
    // não guarda lápides depois de enviá-las; a nuvem guarda todas.
    const localDepois = { ...plano.mesclado, exclusoes: [] }
    const nuvemDepois = plano.mesclado

    const segunda = planejarSincronizacao(localDepois, nuvemDepois, '2026-12-14T00:00:00.000Z')

    expect(diferencaVazia(segunda.paraLocal)).toBe(true)
    expect(diferencaVazia(segunda.paraNuvem)).toBe(true)
    expect(segunda.lapidesParaNuvem).toEqual([])
  })
})
