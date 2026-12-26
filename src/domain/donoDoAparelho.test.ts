/**
 * Testes da regra "de quem são os dados deste aparelho".
 * Uma tabela-verdade pequena: cada linha é um cenário de uso.
 */
import { describe, expect, it } from 'vitest'
import { decidirSobreODono } from './donoDoAparelho'

const ANA = 'uuid-da-ana'
const BETO = 'uuid-do-beto'

describe('decidirSobreODono', () => {
  it('a mesma conta volta a entrar: segue sincronizando', () => {
    expect(decidirSobreODono(ANA, ANA, true)).toBe('seguir')
  })

  it('usou o app sem conta e entrou pela primeira vez: adota os dados', () => {
    expect(decidirSobreODono(undefined, ANA, true)).toBe('adotar')
  })

  it('aparelho novo, vazio: adota', () => {
    expect(decidirSobreODono(undefined, ANA, false)).toBe('adotar')
  })

  it('outra conta entra num aparelho com dados da Ana: pergunta', () => {
    expect(decidirSobreODono(ANA, BETO, true)).toBe('perguntar')
  })

  it('outra conta entra, mas o aparelho está vazio: adota sem perguntar', () => {
    expect(decidirSobreODono(ANA, BETO, false)).toBe('adotar')
  })
})
