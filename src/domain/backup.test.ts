/**
 * Testes do formato e da validação do backup (puro: sem banco, sem tela).
 *
 * A validação é a "porta de entrada" de dados externos, então testamos
 * principalmente os casos RUINS: cada tipo de arquivo inválido deve ser
 * recusado com uma mensagem clara. Analogia: testes negativos de um checker
 * de protocolo (injetar erros e conferir que ele os detecta).
 */
import { describe, expect, it } from 'vitest'
import {
  ErroDeBackup,
  montarBackup,
  nomeDoArquivo,
  resumirBackup,
  validarBackup,
  type DadosDoBackup,
} from './backup'
import type { DadosV1 } from './migracaoUuid'

/**
 * UUIDs fixos e legíveis para os testes. Um UUID "de verdade" é aleatório,
 * mas aqui queremos valores previsíveis, que aparecem iguais em toda
 * execução (como um seed fixo numa simulação).
 */
const OVO = '00000000-0000-4000-8000-000000000001'
const SAL = '00000000-0000-4000-8000-000000000002'
const ITEM_OVO = '00000000-0000-4000-8000-000000000011'
const OVO_COZIDO = '00000000-0000-4000-8000-000000000021'
const NAO_EXISTE = '00000000-0000-4000-8000-000000000099'
const CARIMBO = '2026-12-01T10:00:00.000Z'

/** Um conjunto pequeno e VÁLIDO de dados, base para os testes. */
function dadosValidos(): DadosDoBackup {
  return {
    ingredientes: [
      { id: OVO, atualizadoEm: CARIMBO, nome: 'Ovo', nomeNormalizado: 'ovo', sinonimos: [] },
      {
        id: SAL,
        atualizadoEm: CARIMBO,
        nome: 'Sal',
        nomeNormalizado: 'sal',
        sinonimos: [],
        basico: true,
      },
    ],
    despensa: [{ id: ITEM_OVO, atualizadoEm: CARIMBO, ingredienteId: OVO, validade: '2026-12-10' }],
    receitas: [
      {
        id: OVO_COZIDO,
        atualizadoEm: CARIMBO,
        nome: 'Ovo cozido',
        modoPreparo: 'Cozinhe.',
        porcoes: 1,
        tags: [],
      },
    ],
    ingredientesReceita: [
      { receitaId: OVO_COZIDO, ingredienteId: OVO, quantidade: 2, ordem: 0 },
      { receitaId: OVO_COZIDO, ingredienteId: SAL, opcional: true, ordem: 1 },
    ],
  }
}

/** Os mesmos dados, no formato da versão 1 do arquivo (Fase 5: ids numéricos). */
function dadosV1(): DadosV1 {
  return {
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
}

/** Texto de um arquivo da versão 1, como o app da Fase 5 o gravava. */
function arquivoV1(dados: unknown = dadosV1()): string {
  return JSON.stringify({ app: 'boteco-tringo', versao: 1, exportadoEm: CARIMBO, dados })
}

/**
 * Gerador de ids previsível para os testes: "id-1", "id-2"... Não são UUIDs
 * válidos, mas a conversão não confere o formato (quem gera é o próprio app);
 * e assim fica fácil ver nos testes QUAL id foi parar onde.
 */
function geradorDeTeste(): () => string {
  let n = 0
  return () => `id-${++n}`
}

const AGORA = new Date('2026-12-06T21:30:00.000Z')

/** Gera o texto do arquivo, opcionalmente "estragando" alguma parte. */
function arquivo(alterar: (backup: Record<string, unknown>) => void = () => {}): string {
  const backup = montarBackup(dadosValidos(), AGORA) as unknown as Record<string, unknown>
  alterar(backup)
  return JSON.stringify(backup)
}

/** Atalho: espera que a validação recuse com esta mensagem. */
function esperaErro(texto: string, mensagem: string | RegExp) {
  expect(() => validarBackup(texto)).toThrow(ErroDeBackup)
  expect(() => validarBackup(texto)).toThrow(mensagem)
}

describe('montarBackup e nomeDoArquivo', () => {
  it('identifica o app, a versão e o momento', () => {
    const backup = montarBackup(dadosValidos(), AGORA)

    expect(backup).toMatchObject({
      app: 'boteco-tringo',
      versao: 2,
      exportadoEm: '2026-12-06T21:30:00.000Z',
    })
    expect(backup.dados.receitas).toHaveLength(1)
  })

  it('sugere um nome de arquivo com a data', () => {
    expect(nomeDoArquivo('2026-12-06')).toBe('boteco-tringo-backup-2026-12-06.json')
  })
})

describe('validarBackup: arquivos válidos', () => {
  it('ida e volta: o que foi exportado é aceito igualzinho', () => {
    const backup = montarBackup(dadosValidos(), AGORA)

    expect(validarBackup(JSON.stringify(backup))).toEqual(backup)
  })

  it('aceita um backup sem nada (tabelas vazias)', () => {
    const vazio = montarBackup(
      { ingredientes: [], despensa: [], receitas: [], ingredientesReceita: [] },
      AGORA,
    )

    expect(validarBackup(JSON.stringify(vazio)).dados.receitas).toEqual([])
  })
})

describe('validarBackup: arquivos da versão 1 (antes da Fase 6)', () => {
  it('converte para ids novos e mantém as referências apontando certo', () => {
    const backup = validarBackup(arquivoV1(), geradorDeTeste(), CARIMBO)

    // Ordem de geração: ingredientes (id-1, id-2), receitas (id-3), despensa (id-4).
    expect(backup.versao).toBe(2)
    expect(backup.dados).toEqual({
      ingredientes: [
        { id: 'id-1', atualizadoEm: CARIMBO, nome: 'Ovo', nomeNormalizado: 'ovo', sinonimos: [] },
        {
          id: 'id-2',
          atualizadoEm: CARIMBO,
          nome: 'Sal',
          nomeNormalizado: 'sal',
          sinonimos: [],
          basico: true,
        },
      ],
      receitas: [
        {
          id: 'id-3',
          atualizadoEm: CARIMBO,
          nome: 'Ovo cozido',
          modoPreparo: 'Cozinhe.',
          porcoes: 1,
          tags: [],
        },
      ],
      despensa: [
        { id: 'id-4', atualizadoEm: CARIMBO, ingredienteId: 'id-1', validade: '2026-12-10' },
      ],
      ingredientesReceita: [
        { receitaId: 'id-3', ingredienteId: 'id-1', quantidade: 2, ordem: 0 },
        { receitaId: 'id-3', ingredienteId: 'id-2', opcional: true, ordem: 1 },
      ],
    })
  })

  it('sem gerador informado, usa UUIDs de verdade', () => {
    const backup = validarBackup(arquivoV1())

    expect(backup.dados.ingredientes[0].id).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('valida com as regras da versão 1: recusa id que não é número', () => {
    const dados = dadosV1()
    ;(dados.ingredientes[0] as unknown as Record<string, unknown>).id = OVO
    esperaErro(arquivoV1(dados), 'item 1 da lista de ingredientes é inválido')
  })

  it('recusa referências quebradas antes de converter', () => {
    const dados = dadosV1()
    dados.despensa[0].ingredienteId = 99
    esperaErro(arquivoV1(dados), 'não existem nele')
  })
})

describe('validarBackup: arquivos inválidos', () => {
  it('recusa texto que não é JSON', () => {
    esperaErro('isto não é json {', 'não é um JSON válido')
  })

  it('recusa JSON de outro app ou que não é objeto', () => {
    esperaErro('[1, 2, 3]', 'não é um backup do Boteco Tringo')
    esperaErro('null', 'não é um backup do Boteco Tringo')
    esperaErro(
      arquivo((b) => (b.app = 'outro-app')),
      'não é um backup do Boteco Tringo',
    )
  })

  it('recusa versão mais nova ou desconhecida', () => {
    esperaErro(
      arquivo((b) => (b.versao = 3)),
      'versão mais nova',
    )
    esperaErro(
      arquivo((b) => (b.versao = '2')),
      'versão mais nova',
    )
    esperaErro(
      arquivo((b) => (b.versao = 0)),
      'Versão de backup desconhecida',
    )
  })

  it('recusa quando falta uma tabela', () => {
    esperaErro(
      arquivo((b) => delete (b.dados as Record<string, unknown>).receitas),
      'não tem a lista de receitas',
    )
  })

  it('recusa registro com campo do tipo errado, dizendo qual', () => {
    esperaErro(
      arquivo((b) => {
        const dados = b.dados as DadosDoBackup
        ;(dados.receitas[0] as unknown as Record<string, unknown>).porcoes = 'duas'
      }),
      'item 1 da lista de receitas é inválido',
    )
  })

  it('recusa validade fora do formato AAAA-MM-DD', () => {
    esperaErro(
      arquivo((b) => {
        ;(b.dados as DadosDoBackup).despensa[0].validade = '10/12/2026'
      }),
      'lista de geladeira é inválido',
    )
  })

  it('recusa id que não é UUID (Fase 6)', () => {
    esperaErro(
      arquivo((b) => {
        ;(b.dados as Record<string, unknown[]>).ingredientes[0] = {
          ...(b.dados as DadosDoBackup).ingredientes[0],
          id: 1,
        }
      }),
      'item 1 da lista de ingredientes é inválido',
    )
  })

  it('recusa registro sem atualizadoEm (Fase 6)', () => {
    esperaErro(
      arquivo((b) => {
        delete (b.dados as Record<string, Record<string, unknown>[]>).receitas[0].atualizadoEm
      }),
      'item 1 da lista de receitas é inválido',
    )
  })

  it('recusa ids repetidos', () => {
    esperaErro(
      arquivo((b) => {
        const dados = b.dados as DadosDoBackup
        dados.ingredientes[1].id = OVO
      }),
      'registros repetidos',
    )
  })

  it('recusa referência a ingrediente ou receita que não existe', () => {
    esperaErro(
      arquivo((b) => {
        ;(b.dados as DadosDoBackup).despensa[0].ingredienteId = NAO_EXISTE
      }),
      'não existem nele',
    )
    esperaErro(
      arquivo((b) => {
        ;(b.dados as DadosDoBackup).ingredientesReceita[0].receitaId = NAO_EXISTE
      }),
      'não existem nele',
    )
  })
})

describe('resumirBackup', () => {
  it('conta receitas e itens com singular e plural', () => {
    const backup = montarBackup(dadosValidos(), AGORA)
    expect(resumirBackup(backup)).toBe('1 receita e 1 item na geladeira')

    backup.dados.receitas = []
    backup.dados.despensa.push({ id: NAO_EXISTE, atualizadoEm: CARIMBO, ingredienteId: SAL })
    expect(resumirBackup(backup)).toBe('0 receitas e 2 itens na geladeira')
  })
})
