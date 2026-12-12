/**
 * Testes das regras de ingredientes (sinônimos, básicos, busca).
 */
import { describe, expect, it } from 'vitest'
import {
  chaveDoIngrediente,
  ehBasico,
  encontrarIngrediente,
  novoIngrediente,
  sinonimosConhecidos,
} from './ingredientes'
import type { Ingrediente } from './tipos'

describe('chaveDoIngrediente', () => {
  it.each([
    ['Aipim', 'mandioca'],
    ['aipins', 'mandioca'], // plural + sinônimo
    ['Macaxeira', 'mandioca'],
    ['mandioca', 'mandioca'], // o canônico vira ele mesmo
    ['Jerimum', 'abobora'],
    ['Mexericas', 'tangerina'],
    ['Batata-Baroa', 'mandioquinha'],
    ['Tomates', 'tomate'], // sem sinônimo: só normaliza
  ])('"%s" → "%s"', (entrada, esperado) => {
    expect(chaveDoIngrediente(entrada)).toBe(esperado)
  })
})

describe('sinonimosConhecidos', () => {
  it('lista os outros nomes do grupo, sem o canônico', () => {
    expect(sinonimosConhecidos('mandioca')).toEqual(['aipim', 'macaxeira'])
  })

  it('devolve lista vazia para ingrediente sem sinônimos', () => {
    expect(sinonimosConhecidos('tomate')).toEqual([])
  })
})

describe('ehBasico', () => {
  it.each(['sal', 'agua', 'oleo', 'acucar'])('"%s" é básico', (chave) => {
    expect(ehBasico(chave)).toBe(true)
  })

  it('tomate não é básico', () => {
    expect(ehBasico('tomate')).toBe(false)
  })
})

describe('novoIngrediente', () => {
  it('preenche nome, chave, sinônimos e a marca de básico', () => {
    expect(novoIngrediente('  Aipim ')).toEqual({
      nome: 'Aipim', // o nome de exibição só perde os espaços das pontas
      nomeNormalizado: 'mandioca',
      sinonimos: ['aipim', 'macaxeira'],
      basico: false,
    })
  })

  it('marca ingredientes básicos', () => {
    expect(novoIngrediente('Açúcar').basico).toBe(true)
  })

  it.each(['', '   ', '!!!'])('recusa nome sem letras ("%s")', (nome) => {
    // Para testar que uma função LANÇA erro, passamos uma função "embrulho"
    // ao expect, em vez de chamá-la direto (senão o erro estouraria aqui).
    // Docs: https://vitest.dev/api/expect.html#tothrow
    expect(() => novoIngrediente(nome)).toThrow('Nome de ingrediente inválido')
  })
})

describe('encontrarIngrediente', () => {
  const CARIMBO = '2026-12-01T10:00:00.000Z'
  // Lista fixa usada pelos testes abaixo (um "fixture").
  const lista: Ingrediente[] = [
    { id: 'id-1', atualizadoEm: CARIMBO, ...novoIngrediente('Tomate') },
    { id: 'id-2', atualizadoEm: CARIMBO, ...novoIngrediente('Mandioca') },
    // Sinônimo cadastrado pelo usuário, fora da lista padrão:
    {
      id: 'id-3',
      atualizadoEm: CARIMBO,
      nome: 'Feijão',
      nomeNormalizado: 'feijao',
      sinonimos: ['carioquinha'],
    },
  ]

  it.each([
    ['tomates', 'id-1'],
    ['TOMATE', 'id-1'],
    ['Aipim', 'id-2'], // sinônimo padrão
    ['macaxeiras', 'id-2'],
    ['Carioquinha', 'id-3'], // sinônimo guardado no ingrediente
  ])('"%s" encontra o ingrediente de id %s', (nome, idEsperado) => {
    // `?.` ("encadeamento opcional"): se o resultado for undefined, devolve
    // undefined em vez de dar erro ao acessar `.id`.
    // Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Operators/Optional_chaining
    expect(encontrarIngrediente(lista, nome)?.id).toBe(idEsperado)
  })

  it('devolve undefined quando não acha', () => {
    expect(encontrarIngrediente(lista, 'cebola')).toBeUndefined()
  })

  it('devolve undefined para lista vazia', () => {
    expect(encontrarIngrediente([], 'tomate')).toBeUndefined()
  })
})
