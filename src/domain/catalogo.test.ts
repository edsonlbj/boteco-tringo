/**
 * catalogo.test.ts — Os DADOS do catálogo e as funções que os usam
 * ============================================================
 * A primeira parte não testa uma função, e sim os arquivos de Receitas/. São
 * editados à mão, então um erro de digitação ("coler de sopa", um id
 * repetido) passaria despercebido até alguém ver a receita quebrada no app.
 * Analogia: checar o conteúdo de uma ROM antes de gravá-la no chip.
 *
 * Formato e regras: docs/catalogo.md
 */
import { describe, expect, it } from 'vitest'
// O Vite (e o Vitest) sabem importar JSON como se fosse um módulo.
// Docs: https://vite.dev/guide/features.html#json
import fontes from '../../Receitas/fontes.json'
import receitasJson from '../../Receitas/receitas.json'
import {
  ligarCatalogo,
  minutosDoTexto,
  porcoesDoTexto,
  rascunhoDoCatalogo,
  unidadeNoPlural,
  type ItemDoArquivo,
  type ReceitaDoArquivo,
} from './catalogo'
import { chaveDoIngrediente, novoIngrediente } from './ingredientes'
import { sugerirReceitas } from './sugestoes'
import type { Ingrediente } from './tipos'

const receitas: ReceitaDoArquivo[] = receitasJson
const doCatalogo = receitas.filter((r) => r.noCatalogo)
/** Todos os itens do catálogo, com o id da receita para a mensagem de erro. */
const itens = doCatalogo.flatMap((r) =>
  r.ingredientes.flatMap((linha) =>
    (linha.itens ?? []).map((item) => ({ receita: r.id, ...item })),
  ),
)

/** Unidades aceitas, sempre no singular. Uma nova entra aqui de propósito. */
const UNIDADES = new Set([
  'g',
  'kg',
  'ml',
  'xícara',
  'colher',
  'colher de sopa',
  'colher de chá',
  'colher de sobremesa',
  'pitada',
  'fio',
  'a gosto',
  'dente',
  'cabeça',
  'fatia',
  'espiga',
  'ramo',
  'lata',
  'gema',
  'peito',
  'raspas',
  'grãos',
  'ml de suco',
  'colher de sopa de suco',
  'g cozido',
  'g por unidade',
])

describe('dados do catálogo', () => {
  it('tem ids únicos', () => {
    expect(new Set(receitas.map((r) => r.id)).size).toBe(receitas.length)
  })

  it('separa os ingredientes de todas as linhas das receitas do catálogo', () => {
    const semSeparar = doCatalogo.filter((r) => r.ingredientes.some((l) => l.itens === undefined))
    expect(semSeparar.map((r) => r.id)).toEqual([])
  })

  it('tem pelo menos um ingrediente obrigatório e não básico por receita', () => {
    // Sem nenhum, o app diria "dá para fazer agora" com a geladeira vazia.
    const basicos = new Set(['sal', 'água', 'óleo', 'açúcar'].map(chaveDoIngrediente))
    const vazias = doCatalogo.filter(
      (r) =>
        !itens.some(
          (i) => i.receita === r.id && !i.opcional && !basicos.has(chaveDoIngrediente(i.nome)),
        ),
    )
    expect(vazias.map((r) => r.id)).toEqual([])
  })

  it('escreve cada ingrediente sempre do mesmo jeito', () => {
    // "Tomate" e "tomates" têm a mesma chave: seriam o mesmo ingrediente
    // escrito de duas formas.
    const nomes = [...new Set(itens.map((i) => i.nome))]
    expect(nomes.filter((nome) => chaveDoIngrediente(nome) === '')).toEqual([])
    expect(new Set(nomes.map(chaveDoIngrediente)).size).toBe(nomes.length)
  })

  it('usa quantidades positivas e unidades conhecidas', () => {
    const invalidos = itens.filter(
      (i) =>
        (i.quantidade !== undefined && !(i.quantidade > 0)) ||
        (i.unidade !== undefined && !UNIDADES.has(i.unidade)),
    )
    expect(invalidos).toEqual([])
  })

  it('explica o que falta em toda receita incompleta', () => {
    expect(receitas.filter((r) => r.incompleta !== (r.aviso !== null)).map((r) => r.id)).toEqual([])
  })

  it('só tem links de receitas que existem', () => {
    const ids = new Set(receitas.map((r) => r.id))
    expect(fontes.filter((f) => !ids.has(f.id) || !f.url.startsWith('https://'))).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// As funções
// ---------------------------------------------------------------------------

describe('leitura dos textos', () => {
  it.each([
    ['45 min', 45],
    ['Airfryer 15–18 min a 200 °C', 18],
    ['Descanso 40 min + forno 20–25 min a 200 °C', 65],
    ['1 h congelador + 20 min a 180 °C', 80],
    ['30 min de marinada (ou até 2 h na geladeira)', 30],
    ['Forno 18–25 min a 190 °C (375 °F)', 25],
    ['Geladeira: várias horas ou de um dia para o outro', undefined],
    [null, undefined],
  ])('minutosDoTexto(%j) → %j', (texto, esperado) => {
    expect(minutosDoTexto(texto)).toBe(esperado)
  })

  it('porcoesDoTexto lê o número inicial, ou usa 1', () => {
    expect(porcoesDoTexto('52 enroladinhos')).toBe(52)
    expect(porcoesDoTexto('Travessa para compartilhar')).toBe(1)
    expect(porcoesDoTexto(null)).toBe(1)
  })

  it('unidadeNoPlural muda só a 1ª palavra, a partir de 2', () => {
    expect(unidadeNoPlural(2, 'colher de sopa')).toBe('colheres de sopa')
    expect(unidadeNoPlural(1.75, 'xícara')).toBe('xícara')
    expect(unidadeNoPlural(500, 'g')).toBe('g')
  })
})

describe('ligarCatalogo', () => {
  const criar = (id: string, nome: string): Ingrediente => ({
    ...novoIngrediente(nome),
    id,
    atualizadoEm: '2026-01-01T00:00:00.000Z',
  })
  const receita = (
    itens: ItemDoArquivo[],
    campos: Partial<ReceitaDoArquivo> = {},
  ): ReceitaDoArquivo => ({
    id: 'teste',
    titulo: 'Teste',
    categoria: 'Doce',
    noCatalogo: true,
    tags: ['Natal'],
    tempo: null,
    porcoes: null,
    incompleta: false,
    aviso: null,
    ingredientes: itens.map((item) => ({ texto: item.nome, itens: [item] })),
    preparo: ['Misture.'],
    notas: null,
    ...campos,
  })
  const ligar = (
    r: ReceitaDoArquivo,
    ingredientes: Ingrediente[] = [],
    naDespensa: string[] = [],
    nomesDasReceitas: string[] = [],
  ) =>
    ligarCatalogo([r], [], { ingredientes, idsNaDespensa: new Set(naDespensa), nomesDasReceitas })

  it('usa o ingrediente do usuário, ou cria um virtual', () => {
    const [r] = ligar(receita([{ nome: 'ovo' }, { nome: 'leite' }]), [criar('u1', 'Ovos')])
    expect(r.ingredientes.map((i) => i.ingrediente.id)).toEqual(['u1', 'catalogo:leite'])
  })

  it('entre os que servem, prefere o que está na geladeira', () => {
    const conhecidos = [criar('u1', 'frango'), criar('u2', 'peito de frango')]
    const pedeFrango = receita([{ nome: 'frango' }])
    expect(ligar(pedeFrango, conhecidos, ['u2'])[0].ingredientes[0].ingrediente.id).toBe('u2')
    expect(ligar(pedeFrango, conhecidos)[0].ingredientes[0].ingrediente.id).toBe('u1')
  })

  it('a equivalência vale num sentido só: queijo não serve como muçarela', () => {
    const queijo = [criar('u1', 'queijo')]
    const [r] = ligar(receita([{ nome: 'muçarela' }]), queijo, ['u1'])
    expect(r.ingredientes[0].ingrediente.id).toBe('catalogo:mucarela')
  })

  it('junta repetidos: soma a mesma unidade e descreve as diferentes', () => {
    const [r] = ligar(
      receita([
        { nome: 'azeite', quantidade: 1, unidade: 'colher de chá' },
        { nome: 'shoyu', quantidade: 2, unidade: 'colher de sopa' },
        { nome: 'azeite', quantidade: 1, unidade: 'colher de chá' },
        { nome: 'shoyu', quantidade: 60, unidade: 'ml' },
      ]),
    )
    expect(r.ingredientes.map(({ uso }) => [uso.quantidade, uso.unidade])).toEqual([
      [2, 'colheres de chá'],
      [undefined, '2 colheres de sopa + 60 ml'],
    ])
  })

  it('é obrigatório se ao menos uma aparição for obrigatória', () => {
    const [r] = ligar(receita([{ nome: 'alho', opcional: true }, { nome: 'alho' }]))
    expect(r.ingredientes.map(({ uso }) => uso.opcional)).toEqual([false])
  })

  it('ignora as que estão fora do catálogo e as que o usuário já tem', () => {
    expect(ligar(receita([{ nome: 'ovo' }], { noCatalogo: false }))).toEqual([])
    expect(ligar(receita([{ nome: 'ovo' }]), [], [], ['  teste '])).toEqual([])
  })

  it('lista as partes da receita antes dos passos', () => {
    const [r] = ligar(
      receita([], {
        ingredientes: [{ grupo: 'Molho', texto: '60 ml de shoyu', itens: [{ nome: 'shoyu' }] }],
      }),
    )
    expect(r.receita.modoPreparo).toBe('Molho: 60 ml de shoyu.\n\n1. Misture.')
  })

  it('o rascunho não leva o id e guarda aviso, rendimento e tempo no preparo', () => {
    const [r] = ligar(
      receita([{ nome: 'ovo' }], { aviso: 'INCOMPLETA.', incompleta: true, tempo: '5 min' }),
    )
    const rascunho = rascunhoDoCatalogo(r)
    expect(rascunho).not.toHaveProperty('id')
    expect(rascunho.tags).toEqual(['doce', 'natal'])
    expect(rascunho.modoPreparo).toBe(
      '1. Misture.\n\nReceita incompleta.\nRendimento: não informado.\nTempo: 5 min.',
    )
  })

  it('com o catálogo de verdade: vazio não sugere nada; com tudo, sugere todas', () => {
    const usuario = { ingredientes: [], idsNaDespensa: new Set<string>(), nomesDasReceitas: [] }
    const vazio = sugerirReceitas([], ligarCatalogo(receitas, fontes, usuario), '2026-01-01')
    expect(vazio).toEqual({ agora: [], faltaPouco: [] })

    const nomes = [...new Set(itens.map((i) => i.nome))]
    const tudo = nomes.map((nome) => criar(`u:${nome}`, nome))
    const ligadas = ligarCatalogo(receitas, fontes, {
      ...usuario,
      ingredientes: tudo,
      idsNaDespensa: new Set(tudo.map((i) => i.id)),
    })
    const despensa = tudo.map((i) => ({ id: i.id, ingredienteId: i.id, atualizadoEm: '' }))
    expect(sugerirReceitas(despensa, ligadas, '2026-01-01').agora).toHaveLength(doCatalogo.length)
  })
})
