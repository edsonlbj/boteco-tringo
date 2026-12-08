/**
 * Testes das regras de negócio do cadastro de receitas.
 *
 * São testes de unidade de funções puras: nenhum banco, nenhuma tela. Cada
 * caso é um "vetor de teste": entrada conhecida → saída esperada.
 */
import { describe, expect, it } from 'vitest'
import {
  formatarNumero,
  juntarNomes,
  lerNumero,
  separarTags,
  validarReceita,
  type CamposIngrediente,
  type CamposReceita,
} from './receitas'

describe('lerNumero', () => {
  it('lê inteiros e decimais com vírgula ou ponto', () => {
    expect(lerNumero('2')).toBe(2)
    expect(lerNumero('1,5')).toBe(1.5)
    expect(lerNumero('1.5')).toBe(1.5)
    expect(lerNumero(',5')).toBe(0.5)
  })

  it('ignora espaços nas pontas', () => {
    expect(lerNumero('  3 ')).toBe(3)
  })

  it('lê frações simples', () => {
    expect(lerNumero('1/2')).toBe(0.5)
    expect(lerNumero('3 / 4')).toBe(0.75)
  })

  it('diferencia campo vazio de texto inválido', () => {
    expect(lerNumero('')).toBe('vazio')
    expect(lerNumero('   ')).toBe('vazio')
    expect(lerNumero('abc')).toBe('invalido')
  })

  it('recusa formatos que o Number() aceitaria, mas não fazem sentido aqui', () => {
    expect(lerNumero('-2')).toBe('invalido')
    expect(lerNumero('1e3')).toBe('invalido')
    expect(lerNumero('0x10')).toBe('invalido')
    expect(lerNumero('1,5,2')).toBe('invalido')
    expect(lerNumero('1/0')).toBe('invalido')
  })
})

describe('formatarNumero', () => {
  it('usa vírgula decimal e não mostra casas demais', () => {
    expect(formatarNumero(1.5)).toBe('1,5')
    expect(formatarNumero(2)).toBe('2')
    expect(formatarNumero(1 / 3)).toBe('0,33')
  })

  it('não põe ponto de milhar', () => {
    expect(formatarNumero(1000)).toBe('1000')
  })

  it('devolve texto vazio para quantidade não informada', () => {
    expect(formatarNumero(undefined)).toBe('')
  })

  it('o texto gerado é lido de volta pelo lerNumero (ida e volta)', () => {
    expect(lerNumero(formatarNumero(2.25))).toBe(2.25)
  })
})

describe('juntarNomes', () => {
  it('junta com vírgulas e "e" no fim, como em português', () => {
    expect(juntarNomes([])).toBe('')
    expect(juntarNomes(['ovo'])).toBe('ovo')
    expect(juntarNomes(['ovo', 'leite'])).toBe('ovo e leite')
    expect(juntarNomes(['ovo', 'leite', 'farinha'])).toBe('ovo, leite e farinha')
  })
})

describe('separarTags', () => {
  it('separa por vírgula, limpa, põe em minúsculas e tira repetidas', () => {
    expect(separarTags('Doce,  Rápida, , doce')).toEqual(['doce', 'rápida'])
  })

  it('devolve lista vazia para texto vazio', () => {
    expect(separarTags('')).toEqual([])
    expect(separarTags(' , ')).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// validarReceita
// ---------------------------------------------------------------------------

/** Uma linha de ingrediente; os campos não informados ficam vazios. */
function linha(nome: string, extra: Partial<CamposIngrediente> = {}): CamposIngrediente {
  // `Partial<T>`: o tipo T com todos os campos opcionais.
  // Docs: https://www.typescriptlang.org/docs/handbook/utility-types.html#partialtype
  return { nome, quantidade: '', unidade: '', opcional: false, ...extra }
}

/**
 * Um formulário VÁLIDO de exemplo. Cada teste muda só o que interessa a ele
 * (`{ ...camposValidos(), nome: '' }`), assim fica claro o que está sendo
 * testado. Analogia: uma sequência base do testbench, com um campo
 * sobrescrito por teste.
 */
function camposValidos(): CamposReceita {
  return {
    nome: '  Omelete ',
    porcoes: '1',
    tempo: '10',
    tags: 'rápida, Café da manhã',
    modoPreparo: '  Bata os ovos e frite.  ',
    ingredientes: [
      linha('Ovos', { quantidade: '2', unidade: 'un' }),
      linha('Cebolinha', { opcional: true }),
    ],
  }
}

/** Atalho: valida e devolve só a lista de erros (vazia se deu certo). */
function errosDe(campos: CamposReceita): string[] {
  const resultado = validarReceita(campos)
  return resultado.ok ? [] : resultado.erros
}

describe('validarReceita', () => {
  it('aceita um formulário válido e monta a receita limpa', () => {
    const resultado = validarReceita(camposValidos())

    expect(resultado).toEqual({
      ok: true,
      receita: {
        nome: 'Omelete',
        porcoes: 1,
        tempo: 10,
        tags: ['rápida', 'café da manhã'],
        modoPreparo: 'Bata os ovos e frite.',
        ingredientes: [
          { nome: 'Ovos', quantidade: 2, unidade: 'un', opcional: false },
          { nome: 'Cebolinha', opcional: true },
        ],
      },
    })
  })

  it('aceita tempo e modo de preparo vazios', () => {
    const resultado = validarReceita({ ...camposValidos(), tempo: '', modoPreparo: '' })

    expect(resultado.ok).toBe(true)
    // Depois de checar `ok`, o TypeScript sabe que `receita` existe.
    if (resultado.ok) {
      expect(resultado.receita).not.toHaveProperty('tempo')
      expect(resultado.receita.modoPreparo).toBe('')
    }
  })

  it('exige nome', () => {
    expect(errosDe({ ...camposValidos(), nome: '   ' })).toEqual(['Dê um nome à receita.'])
  })

  it.each(['', '0', '1,5', 'duas'])('recusa porções = "%s"', (porcoes) => {
    // `it.each` roda o mesmo teste para cada valor da lista; o `%s` no título
    // é trocado pelo valor. Docs: https://vitest.dev/api/#test-each
    expect(errosDe({ ...camposValidos(), porcoes })).toEqual([
      'Porções deve ser um número inteiro, de 1 para cima.',
    ])
  })

  it.each(['0', '7,5', 'meia hora'])('recusa tempo = "%s"', (tempo) => {
    expect(errosDe({ ...camposValidos(), tempo })).toEqual([
      'O tempo de preparo deve ser um número inteiro de minutos.',
    ])
  })

  it('exige pelo menos um ingrediente', () => {
    expect(errosDe({ ...camposValidos(), ingredientes: [] })).toEqual([
      'Adicione pelo menos um ingrediente.',
    ])
  })

  it('ignora linhas de ingrediente em branco', () => {
    const resultado = validarReceita({
      ...camposValidos(),
      ingredientes: [linha(''), linha('Ovo'), linha('  ')],
    })

    expect(resultado.ok && resultado.receita.ingredientes.map((i) => i.nome)).toEqual(['Ovo'])
  })

  it('só linhas em branco contam como "nenhum ingrediente"', () => {
    expect(errosDe({ ...camposValidos(), ingredientes: [linha(''), linha('')] })).toEqual([
      'Adicione pelo menos um ingrediente.',
    ])
  })

  it('aponta a linha do ingrediente sem nome válido', () => {
    expect(
      errosDe({ ...camposValidos(), ingredientes: [linha('Ovo'), linha('!!!')] }),
    ).toEqual(['Ingrediente 2: digite um nome com letras ou números.'])
  })

  it('linha com quantidade, mas sem nome, é erro (e não linha em branco)', () => {
    expect(
      errosDe({ ...camposValidos(), ingredientes: [linha('', { quantidade: '2' })] }),
    ).toEqual(['Ingrediente 1: digite um nome com letras ou números.'])
  })

  it('recusa ingrediente repetido, inclusive no plural e por sinônimo', () => {
    const erros = errosDe({
      ...camposValidos(),
      ingredientes: [linha('Tomate'), linha('tomates'), linha('Mandioca'), linha('Aipim')],
    })

    expect(erros).toEqual([
      'Ingrediente 2: "tomates" repete "Tomate".',
      'Ingrediente 4: "Aipim" repete "Mandioca".',
    ])
  })

  it.each(['0', 'um pouco'])('recusa quantidade = "%s"', (quantidade) => {
    expect(
      errosDe({ ...camposValidos(), ingredientes: [linha('Ovo', { quantidade })] }),
    ).toEqual(['Ingrediente 1: a quantidade deve ser um número maior que zero.'])
  })

  it('aceita quantidade com vírgula e fração', () => {
    const resultado = validarReceita({
      ...camposValidos(),
      ingredientes: [
        linha('Farinha', { quantidade: '1/2', unidade: ' xícara ' }),
        linha('Leite', { quantidade: '1,5', unidade: 'l' }),
      ],
    })

    expect(resultado.ok && resultado.receita.ingredientes).toEqual([
      { nome: 'Farinha', quantidade: 0.5, unidade: 'xícara', opcional: false },
      { nome: 'Leite', quantidade: 1.5, unidade: 'l', opcional: false },
    ])
  })

  it('junta todos os erros de uma vez', () => {
    const erros = errosDe({
      nome: '',
      porcoes: 'x',
      tempo: 'y',
      tags: '',
      modoPreparo: '',
      ingredientes: [],
    })

    expect(erros).toHaveLength(4)
  })
})
