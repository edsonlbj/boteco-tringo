/** Testes da regra do convite para entrar na conta (função pura). */
import { describe, expect, it } from 'vitest'
import { deveConvidar, MINIMO_DE_REGISTROS, type SituacaoDoConvite } from './conviteLogin'

/** Uma situação em que o convite aparece. Cada teste muda UMA condição. */
function situacao(extra: Partial<SituacaoDoConvite> = {}): SituacaoDoConvite {
  return {
    registros: MINIMO_DE_REGISTROS,
    online: true,
    dispensadoEm: undefined,
    agora: '2027-02-01T12:00:00.000Z',
    ...extra,
  }
}

describe('deveConvidar', () => {
  it('convida a partir do mínimo de registros', () => {
    expect(deveConvidar(situacao())).toBe(true)
    expect(deveConvidar(situacao({ registros: MINIMO_DE_REGISTROS - 1 }))).toBe(false)
    expect(deveConvidar(situacao({ registros: 0 }))).toBe(false)
  })

  it('não convida sem internet', () => {
    expect(deveConvidar(situacao({ online: false }))).toBe(false)
  })

  it('depois de "Agora não", espera 30 dias', () => {
    // Um milissegundo antes dos 30 dias, e exatamente 30 dias.
    expect(deveConvidar(situacao({ dispensadoEm: '2027-01-02T12:00:00.001Z' }))).toBe(false)
    expect(deveConvidar(situacao({ dispensadoEm: '2027-01-02T12:00:00.000Z' }))).toBe(true)
  })
})
