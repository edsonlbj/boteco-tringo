/**
 * Testes da tela "Sugestões": tela + banco (IndexedDB falso), como nas
 * outras telas. O algoritmo em si já é testado a fundo em
 * domain/sugestoes.test.ts; aqui conferimos a INTEGRAÇÃO: que a tela lê o
 * banco, chama o algoritmo e mostra o resultado do jeito certo.
 * (Teste de bloco × teste de sistema, como na verificação de um SoC.)
 */
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/db'
import { adicionarNaDespensa, listarDespensa } from '../../db/despensa'
import { listarReceitas, salvarReceita } from '../../db/receitas'
import type { ReceitaDoArquivo } from '../../domain/catalogo'
import type { IngredienteDoRascunho } from '../../domain/receitas'
import { TelaSugestoes } from './TelaSugestoes'

/** A maioria dos testes usa só receitas do usuário, para ser previsível. */
const SEM_CATALOGO = { receitas: [], fontes: [] }

// Reset do banco antes de cada teste.
beforeEach(async () => {
  await Promise.all(db.tables.map((tabela) => tabela.clear()))
})

/** Grava uma receita simples, só com os nomes dos ingredientes. */
async function criarReceita(
  nome: string,
  ingredientes: (string | IngredienteDoRascunho)[],
  tempo?: number,
) {
  return salvarReceita({
    nome,
    porcoes: 2,
    ...(tempo !== undefined ? { tempo } : {}),
    tags: [],
    modoPreparo: 'Misture tudo.',
    ingredientes: ingredientes.map((item) =>
      typeof item === 'string' ? { nome: item, opcional: false } : item,
    ),
  })
}

describe('TelaSugestoes', () => {
  it('com a geladeira vazia, pede para dizer o que tem', async () => {
    render(<TelaSugestoes catalogo={SEM_CATALOGO} />)

    expect(await screen.findByText(/Sua geladeira está vazia/)).toBeInTheDocument()
  })

  it('avisa quando nenhuma receita está perto de dar certo', async () => {
    await adicionarNaDespensa('banana')
    await criarReceita('Pizza', ['farinha', 'queijo', 'tomate'])

    render(<TelaSugestoes catalogo={SEM_CATALOGO} />)

    expect(await screen.findByText(/Nenhuma receita está perto de dar certo/)).toBeInTheDocument()
  })

  it('separa "dá para fazer agora" de "falta pouco"', async () => {
    await adicionarNaDespensa('ovos')
    await adicionarNaDespensa('Queijo')
    // "Ovos" na receita e "ovos" na geladeira são o MESMO ingrediente.
    // "sal" é básico: não precisa estar na geladeira.
    await criarReceita('Omelete', ['Ovos', 'Queijo', 'Sal'], 10)
    await criarReceita('Bolo', ['Ovo', 'Leite', 'Farinha'], 50)

    render(<TelaSugestoes catalogo={SEM_CATALOGO} />)

    const agora = await screen.findByRole('region', { name: /Dá para fazer agora/ })
    expect(within(agora).getByRole('article', { name: 'Omelete' })).toBeInTheDocument()
    expect(within(agora).getByText('2 porções · 10 min')).toBeInTheDocument()

    const faltaPouco = screen.getByRole('region', { name: /Falta pouco/ })
    const bolo = within(faltaPouco).getByRole('article', { name: 'Bolo' })
    // Intl.ListFormat junta os nomes com "e".
    expect(bolo).toHaveTextContent('Falta: Leite e Farinha')
  })

  it('mostra os ingredientes marcando o que falta', async () => {
    const usuario = userEvent.setup()
    await adicionarNaDespensa('ovo')
    await criarReceita('Omelete', [
      'Ovo',
      'Queijo',
      { nome: 'Cebolinha', quantidade: 1, unidade: 'colher', opcional: true },
    ])

    render(<TelaSugestoes catalogo={SEM_CATALOGO} />)

    const cartao = await screen.findByRole('article', { name: 'Omelete' })
    await usuario.click(within(cartao).getByText('Ver receita'))

    const lista = within(cartao).getByRole('list', { name: 'Ingredientes de Omelete' })
    expect(
      within(lista)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      '✅ ovo', // o nome vem do 1º cadastro (na geladeira, em minúsculas)
      '❌ Queijo (falta)',
      '▫️ Cebolinha — 1 colher (opcional)',
    ])
    expect(within(cartao).getByText('Misture tudo.')).toBeInTheDocument()
  })

  it('atualiza sozinha quando a geladeira muda', async () => {
    await criarReceita('Omelete', ['Ovo'])

    render(<TelaSugestoes catalogo={SEM_CATALOGO} />)
    const faltaPouco = await screen.findByRole('region', { name: /Falta pouco/ })
    expect(within(faltaPouco).getByRole('article', { name: 'Omelete' })).toBeInTheDocument()

    // `act` avisa o React de que algo externo vai mudar a tela: o
    // useLiveQuery vai reagir à gravação no banco e redesenhar.
    // Docs: https://react.dev/reference/react/act
    await act(() => adicionarNaDespensa('ovo'))

    const agora = await screen.findByRole('region', { name: /Dá para fazer agora/ })
    expect(within(agora).getByRole('article', { name: 'Omelete' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /Falta pouco/ })).not.toBeInTheDocument()
  })
})

describe('TelaSugestoes: Cozinhei! (Fase 5)', () => {
  /** Os nomes dos ingredientes que estão na geladeira, direto do banco. */
  async function naGeladeira() {
    return (await listarDespensa()).map(({ ingrediente }) => ingrediente.nome)
  }

  it('só as receitas que dá para fazer agora têm o botão', async () => {
    await adicionarNaDespensa('ovo')
    await criarReceita('Omelete', ['Ovo'])
    await criarReceita('Bolo', ['Ovo', 'Leite'])

    render(<TelaSugestoes catalogo={SEM_CATALOGO} />)

    const omelete = await screen.findByRole('article', { name: 'Omelete' })
    const bolo = screen.getByRole('article', { name: 'Bolo' })
    expect(within(omelete).getByRole('button', { name: /Cozinhei!/ })).toBeInTheDocument()
    expect(within(bolo).queryByRole('button', { name: /Cozinhei!/ })).not.toBeInTheDocument()
  })

  it('tira da geladeira só o que ficou marcado e avisa', async () => {
    const usuario = userEvent.setup()
    await adicionarNaDespensa('ovo')
    await adicionarNaDespensa('queijo')
    await adicionarNaDespensa('tomate') // não está na receita
    await criarReceita('Omelete', ['Ovo', 'Queijo', 'Sal'])

    render(<TelaSugestoes catalogo={SEM_CATALOGO} />)
    const cartao = await screen.findByRole('article', { name: 'Omelete' })
    await usuario.click(within(cartao).getByRole('button', { name: /Cozinhei!/ }))

    // Aparecem só os ingredientes da receita que estão na geladeira (o sal é
    // básico, o tomate não é da receita), todos marcados de início.
    const grupo = within(cartao).getByRole('group', { name: 'Cozinhei Omelete' })
    const caixas = within(grupo).getAllByRole('checkbox')
    expect(caixas.map((caixa) => caixa.closest('label')?.textContent)).toEqual(['ovo', 'queijo'])
    expect(caixas.every((caixa) => (caixa as HTMLInputElement).checked)).toBe(true)

    // Ainda sobrou queijo: desmarca.
    await usuario.click(within(grupo).getByRole('checkbox', { name: 'queijo' }))
    await usuario.click(within(grupo).getByRole('button', { name: 'Confirmar' }))

    expect(await screen.findByText('Bom apetite! ovo saiu da geladeira.')).toBeInTheDocument()
    expect(await naGeladeira()).toEqual(['queijo', 'tomate'])
    // Sem ovo, a omelete saiu de "Dá para fazer agora" (o liveQuery recalculou).
    const faltaPouco = await screen.findByRole('region', { name: /Falta pouco/ })
    expect(within(faltaPouco).getByRole('article', { name: 'Omelete' })).toHaveTextContent(
      'Falta: ovo',
    )
  })

  it('desfazer devolve à geladeira o que o "Cozinhei!" tirou', async () => {
    const usuario = userEvent.setup()
    await adicionarNaDespensa('ovo')
    await adicionarNaDespensa('queijo')
    await criarReceita('Omelete', ['Ovo', 'Queijo'])

    render(<TelaSugestoes catalogo={SEM_CATALOGO} />)
    const cartao = await screen.findByRole('article', { name: 'Omelete' })
    await usuario.click(within(cartao).getByRole('button', { name: /Cozinhei!/ }))
    await usuario.click(within(cartao).getByRole('button', { name: 'Confirmar' }))
    await usuario.click(await screen.findByRole('button', { name: 'Desfazer' }))

    expect(
      await screen.findByText('Os ingredientes voltaram para a geladeira.'),
    ).toBeInTheDocument()
    expect(await naGeladeira()).toEqual(['ovo', 'queijo'])
  })

  it('cancelar fecha a pergunta sem mexer na geladeira', async () => {
    const usuario = userEvent.setup()
    await adicionarNaDespensa('ovo')
    await criarReceita('Omelete', ['Ovo'])

    render(<TelaSugestoes catalogo={SEM_CATALOGO} />)
    const cartao = await screen.findByRole('article', { name: 'Omelete' })
    await usuario.click(within(cartao).getByRole('button', { name: /Cozinhei!/ }))
    await usuario.click(within(cartao).getByRole('button', { name: 'Cancelar' }))

    // Buscamos pelo NOME: o <details> ("Ver receita") também tem o papel
    // "group", então `queryByRole('group')` sozinho acharia ele.
    expect(
      within(cartao).queryByRole('group', { name: 'Cozinhei Omelete' }),
    ).not.toBeInTheDocument()
    expect(within(cartao).getByRole('button', { name: /Cozinhei!/ })).toBeInTheDocument()
    expect(await naGeladeira()).toEqual(['ovo'])
  })

  it('receita só com básicos: confirma sem tirar nada', async () => {
    const usuario = userEvent.setup()
    await criarReceita('Água com sal', ['Água', 'Sal'])

    render(<TelaSugestoes catalogo={SEM_CATALOGO} />)
    const cartao = await screen.findByRole('article', { name: 'Água com sal' })
    await usuario.click(within(cartao).getByRole('button', { name: /Cozinhei!/ }))

    expect(within(cartao).getByText('Nada desta receita está na geladeira.')).toBeInTheDocument()
    await usuario.click(within(cartao).getByRole('button', { name: 'Confirmar' }))

    expect(await screen.findByText('Bom apetite! Nada saiu da geladeira.')).toBeInTheDocument()
    // Nada saiu, então não há o que desfazer.
    expect(screen.queryByRole('button', { name: 'Desfazer' })).not.toBeInTheDocument()
  })
})

describe('TelaSugestoes: catálogo', () => {
  const RECEITA: ReceitaDoArquivo = {
    id: 'frango-com-shoyu',
    titulo: 'Frango com shoyu',
    categoria: 'Comida',
    noCatalogo: true,
    tags: ['rápida'],
    tempo: 'Airfryer 15–18 min',
    porcoes: null,
    incompleta: true,
    aviso: 'INCOMPLETA nas quantidades.',
    ingredientes: [
      { texto: '500 g de frango', itens: [{ nome: 'frango', quantidade: 500, unidade: 'g' }] },
      { texto: 'Shoyu', itens: [{ nome: 'shoyu' }] },
    ],
    preparo: ['Misture.', 'Asse.'],
    notas: 'De @alguem. INCOMPLETA nas quantidades.',
  }
  const catalogo = {
    receitas: [RECEITA],
    fontes: [{ id: RECEITA.id, url: 'https://example.com/receita' }],
  }

  it('sugere a receita com etiqueta, aviso e link da fonte', async () => {
    await adicionarNaDespensa('Peito de frango') // serve como "frango"

    render(<TelaSugestoes catalogo={catalogo} />)

    const cartao = await screen.findByRole('article', { name: 'Frango com shoyu' })
    expect(within(cartao).getByText('Catálogo')).toBeInTheDocument()
    expect(within(cartao).getByText(/Receita incompleta nas quantidades/)).toBeInTheDocument()
    expect(cartao).toHaveTextContent('Falta: shoyu')
    expect(within(cartao).getByText('Ver receita original')).toHaveAttribute(
      'href',
      'https://example.com/receita',
    )
  })

  it('salvar copia a receita para o banco, e ela deixa de ser do catálogo', async () => {
    const usuario = userEvent.setup()
    await adicionarNaDespensa('Peito de frango')

    render(<TelaSugestoes catalogo={catalogo} />)
    await usuario.click(await screen.findByRole('button', { name: 'Salvar nas minhas receitas' }))

    expect(
      await screen.findByText('"Frango com shoyu" está nas suas receitas.'),
    ).toBeInTheDocument()
    const [salva, ...outras] = await listarReceitas()
    expect(outras).toEqual([])
    // Id novo (não o do catálogo), e ligada ao ingrediente que já existia.
    expect(salva.receita.id).not.toContain('catalogo')
    expect(salva.ingredientes.map((i) => i.ingrediente.nome)).toEqual(['Peito de frango', 'shoyu'])
    expect(salva.receita.modoPreparo).toContain('Fonte: https://example.com/receita')

    // Continua sugerida, uma vez só, agora como receita do usuário.
    await waitFor(() => expect(screen.queryByText('Catálogo')).not.toBeInTheDocument())
    expect(screen.getAllByRole('article', { name: 'Frango com shoyu' })).toHaveLength(1)
  })
})
