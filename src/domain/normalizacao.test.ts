/**
 * Testes da normalização de nomes.
 *
 * Funções puras são o caso mais simples de testar: não há tela, banco nem
 * estado. É como testar um bloco combinacional: aplica a entrada, confere a
 * saída.
 *
 * Usamos `it.each` para rodar o MESMO teste com várias entradas, a partir de
 * uma tabela. Analogia: um teste dirigido por vetores (lista de estímulos e
 * respostas esperadas), em vez de escrever um caso por vez.
 *   - `%s` no título é substituído pelos valores de cada linha.
 *   Docs: https://vitest.dev/api/#test-each
 */
import { describe, expect, it } from 'vitest'
import { normalizarNome, removerAcentos, singularizarPalavra } from './normalizacao'

describe('removerAcentos', () => {
  it.each([
    ['maçã', 'maca'],
    ['pão', 'pao'],
    ['açúcar', 'acucar'],
    ['pêssego', 'pessego'],
    ['MAÇÃ', 'MACA'], // não mexe em maiúsculas/minúsculas, só nos acentos
    ['tomate', 'tomate'], // sem acento: não muda
    ['', ''],
  ])('"%s" → "%s"', (entrada, esperado) => {
    expect(removerAcentos(entrada)).toBe(esperado)
  })
})

describe('singularizarPalavra', () => {
  it.each([
    // Regras específicas
    ['limoes', 'limao'],
    ['paes', 'pao'],
    ['graos', 'grao'],
    ['cereais', 'cereal'],
    ['pasteis', 'pastel'],
    ['colheres', 'colher'],
    ['acucares', 'acucar'],
    ['nozes', 'noz'],
    ['atuns', 'atum'],
    ['vagens', 'vagem'],
    // Regra genérica: só tira o "s"
    ['tomates', 'tomate'],
    ['ovos', 'ovo'],
    ['batatas', 'batata'],
    ['alfaces', 'alface'],
  ])('plural "%s" → "%s"', (entrada, esperado) => {
    expect(singularizarPalavra(entrada)).toBe(esperado)
  })

  it.each(['tomate', 'limao', 'feijao', 'arroz', 'farinha', 'mel'])(
    'não altera palavra já no singular: "%s"',
    (palavra) => {
      expect(singularizarPalavra(palavra)).toBe(palavra)
    },
  )

  it.each(['brocolis', 'ananas', 'lapis', 'tres'])(
    'não altera palavra invariável: "%s"',
    (palavra) => {
      expect(singularizarPalavra(palavra)).toBe(palavra)
    },
  )

  it.each(['sal', 'de', 'com', 'ovo', 'gas'])(
    'não altera palavras curtas (até 3 letras): "%s"',
    (palavra) => {
      expect(singularizarPalavra(palavra)).toBe(palavra)
    },
  )
})

describe('normalizarNome', () => {
  it.each([
    ['Tomates', 'tomate'],
    ['  TOMATE  ', 'tomate'],
    ['Pães de Queijo', 'pao de queijo'],
    ['Grãos-de-Bico', 'grao de bico'],
    ['couve-flor', 'couve flor'],
    ['couve   flor', 'couve flor'],
    ['Maçãs', 'maca'],
    ['Brócolis', 'brocolis'],
    ['Limões sicilianos', 'limao siciliano'],
    ['Molho três queijos', 'molho tres queijo'],
    ['Leite, integral', 'leite integral'],
    ['Ovo 2', 'ovo 2'],
  ])('"%s" → "%s"', (entrada, esperado) => {
    expect(normalizarNome(entrada)).toBe(esperado)
  })

  it('formas diferentes de escrever o mesmo ingrediente dão o mesmo resultado', () => {
    const variacoes = ['Maçã', 'maçãs', 'MACA', ' maca ', 'Maçãs']
    const normalizadas = new Set(variacoes.map(normalizarNome))
    // Se todas viraram a mesma string, o Set tem um único elemento.
    expect(normalizadas).toEqual(new Set(['maca']))
  })

  it.each(['', '   ', '---'])('texto sem letras ("%s") vira string vazia', (entrada) => {
    expect(normalizarNome(entrada)).toBe('')
  })
})
