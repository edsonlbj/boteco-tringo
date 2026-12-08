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

/** Um conjunto pequeno e VÁLIDO de dados, base para os testes. */
function dadosValidos(): DadosDoBackup {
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
      versao: 1,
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
      arquivo((b) => (b.versao = 2)),
      'versão mais nova',
    )
    esperaErro(
      arquivo((b) => (b.versao = '1')),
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

  it('recusa ids repetidos', () => {
    esperaErro(
      arquivo((b) => {
        const dados = b.dados as DadosDoBackup
        dados.ingredientes[1].id = 1
      }),
      'registros repetidos',
    )
  })

  it('recusa referência a ingrediente ou receita que não existe', () => {
    esperaErro(
      arquivo((b) => {
        ;(b.dados as DadosDoBackup).despensa[0].ingredienteId = 99
      }),
      'não existem nele',
    )
    esperaErro(
      arquivo((b) => {
        ;(b.dados as DadosDoBackup).ingredientesReceita[0].receitaId = 99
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
    backup.dados.despensa.push({ id: 2, ingredienteId: 2 })
    expect(resumirBackup(backup)).toBe('0 receitas e 2 itens na geladeira')
  })
})
