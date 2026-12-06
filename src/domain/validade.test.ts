/**
 * Testes das funções de data e validade (puras: sem banco, sem tela).
 *
 * Os testes de `paraDataISO`, `somarDias` e `venceEmBreve` vieram de
 * sugestoes.test.ts junto com as funções (Fase 5).
 */
import { describe, expect, it } from 'vitest'
import {
  diasEntre,
  estadoDaValidade,
  formatarData,
  paraDataISO,
  somarDias,
  venceEmBreve,
} from './validade'

const HOJE = '2026-12-06'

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

describe('diasEntre', () => {
  it('conta os dias, com sinal', () => {
    expect(diasEntre(HOJE, '2026-12-09')).toBe(3)
    expect(diasEntre(HOJE, HOJE)).toBe(0)
    expect(diasEntre(HOJE, '2026-12-05')).toBe(-1)
  })

  it('atravessa meses, anos e fevereiro de ano bissexto', () => {
    expect(diasEntre('2026-12-31', '2027-01-01')).toBe(1)
    expect(diasEntre('2028-02-28', '2028-03-01')).toBe(2)
    expect(diasEntre('2026-01-01', '2027-01-01')).toBe(365)
  })

  it('é o inverso de somarDias', () => {
    // Uma propriedade que vale para qualquer entrada: um bom "checker".
    for (const dias of [-40, -1, 0, 1, 17, 400]) {
      expect(diasEntre(HOJE, somarDias(HOJE, dias))).toBe(dias)
    }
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

describe('formatarData', () => {
  it('troca para o formato brasileiro dia/mês/ano', () => {
    expect(formatarData('2026-12-25')).toBe('25/12/2026')
    expect(formatarData('2027-01-05')).toBe('05/01/2027')
  })
})

describe('estadoDaValidade', () => {
  it('sem validade, não há nada a dizer', () => {
    expect(estadoDaValidade(undefined, HOJE)).toBeUndefined()
  })

  it('descreve cada faixa com uma frase', () => {
    // `it.each` seria outra forma; uma tabela simples também deixa claro.
    const casos: [string, string, string][] = [
      ['2026-12-01', 'vencido', 'venceu há 5 dias'],
      ['2026-12-05', 'vencido', 'venceu ontem'],
      ['2026-12-06', 'vence-em-breve', 'vence hoje'],
      ['2026-12-07', 'vence-em-breve', 'vence amanhã'],
      ['2026-12-09', 'vence-em-breve', 'vence em 3 dias'],
      ['2026-12-10', 'ok', 'vence em 10/12/2026'],
    ]
    for (const [validade, situacao, texto] of casos) {
      expect(estadoDaValidade(validade, HOJE)).toMatchObject({ situacao, texto })
    }
  })

  it('concorda com venceEmBreve em toda a vizinhança de hoje', () => {
    // Duas implementações da mesma regra precisam bater: como comparar o
    // DUT com um modelo de referência (scoreboard) varrendo as entradas.
    for (let dias = -10; dias <= 10; dias++) {
      const validade = somarDias(HOJE, dias)
      const situacao = estadoDaValidade(validade, HOJE)?.situacao
      expect(situacao === 'vence-em-breve').toBe(venceEmBreve(validade, HOJE))
    }
  })
})
