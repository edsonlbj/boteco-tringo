/** Testes dos carimbos de tempo (função pura). */
import { describe, expect, it } from 'vitest'
import { carimboDepoisDe } from './ids'

describe('carimboDepoisDe', () => {
  const ANTERIOR = '2027-01-02T12:00:00.000Z'

  it('usa o instante atual quando ele já é mais novo', () => {
    expect(carimboDepoisDe(ANTERIOR, '2027-01-02T12:00:05.000Z')).toBe('2027-01-02T12:00:05.000Z')
  })

  it('no empate, soma 1 ms', () => {
    expect(carimboDepoisDe(ANTERIOR, ANTERIOR)).toBe('2027-01-02T12:00:00.001Z')
  })

  it('se o relógio andou para trás, continua depois do anterior', () => {
    expect(carimboDepoisDe(ANTERIOR, '2027-01-02T11:00:00.000Z')).toBe('2027-01-02T12:00:00.001Z')
  })
})
