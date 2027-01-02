/**
 * Testes da tela "Receitas": tela + banco (IndexedDB falso), agindo como um
 * usuário. Mesmo estilo de features/despensa/TelaGeladeira.test.tsx.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/db'
import { adicionarNaDespensa } from '../../db/despensa'
import { salvarReceita } from '../../db/receitas'
import { TelaReceitas } from './TelaReceitas'

// Reset do banco antes de cada teste.
beforeEach(async () => {
  await Promise.all(db.tables.map((tabela) => tabela.clear()))
})

type Usuario = ReturnType<typeof userEvent.setup>

/** Abre o formulário de receita nova e devolve o elemento do formulário. */
async function abrirNovaReceita(usuario: Usuario) {
  await usuario.click(await screen.findByRole('button', { name: 'Nova receita' }))
  return screen.getByRole('form', { name: 'Nova receita' })
}

/**
 * Preenche um formulário de omelete. `within(formulario)` restringe as
 * buscas ao formulário (como apontar o monitor para um único bloco).
 */
async function preencherOmelete(usuario: Usuario, formulario: HTMLElement) {
  const campos = within(formulario)
  await usuario.type(campos.getByLabelText('Nome da receita'), 'Omelete')
  await usuario.clear(campos.getByLabelText('Porções'))
  await usuario.type(campos.getByLabelText('Porções'), '2')
  await usuario.type(campos.getByLabelText('Tempo (minutos)'), '10')
  await usuario.type(campos.getByLabelText('Ingrediente 1'), 'Ovos')
  await usuario.type(campos.getByLabelText('Quantidade do ingrediente 1'), '3')
  await usuario.type(campos.getByLabelText('Unidade do ingrediente 1'), 'un')
  await usuario.click(campos.getByRole('button', { name: '+ Adicionar ingrediente' }))
  await usuario.type(campos.getByLabelText('Ingrediente 2'), 'Cebolinha')
  await usuario.click(campos.getByLabelText('Ingrediente 2 é opcional'))
  await usuario.type(campos.getByLabelText('Etiquetas'), 'rápida, Salgada')
  await usuario.type(campos.getByLabelText('Modo de preparo'), 'Bata e frite.')
}

/** Uma receita gravada direto no banco, para testes que partem de uma receita pronta. */
async function criarOmeleteNoBanco() {
  return salvarReceita({
    nome: 'Omelete',
    porcoes: 1,
    tags: [],
    modoPreparo: '',
    ingredientes: [{ nome: 'Ovos', quantidade: 1.5, opcional: false }],
  })
}

describe('TelaReceitas', () => {
  it('mostra a mensagem de lista vazia', async () => {
    render(<TelaReceitas />)

    expect(await screen.findByText(/Nenhuma receita ainda/)).toBeInTheDocument()
  })

  it('cadastra uma receita completa e a mostra na lista', async () => {
    const usuario = userEvent.setup()
    render(<TelaReceitas />)

    const formulario = await abrirNovaReceita(usuario)
    await preencherOmelete(usuario, formulario)
    await usuario.click(within(formulario).getByRole('button', { name: 'Salvar receita' }))

    const cartao = await screen.findByRole('article', { name: 'Omelete' })
    expect(screen.getByRole('status')).toHaveTextContent('Receita "Omelete" salva.')
    expect(within(cartao).getByText('2 porções · 10 min')).toBeInTheDocument()

    const ingredientes = within(cartao).getByRole('list', { name: 'Ingredientes de Omelete' })
    expect(within(ingredientes).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Ovos — 3 un',
      'Cebolinha (opcional)',
    ])

    const etiquetas = within(cartao).getByRole('list', { name: 'Etiquetas' })
    expect(within(etiquetas).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'rápida',
      'salgada',
    ])
  })

  it('mostra os erros de validação e não salva', async () => {
    const usuario = userEvent.setup()
    render(<TelaReceitas />)

    const formulario = await abrirNovaReceita(usuario)
    await usuario.click(within(formulario).getByRole('button', { name: 'Salvar receita' }))

    const alerta = screen.getByRole('alert')
    expect(alerta).toHaveTextContent('Dê um nome à receita.')
    expect(alerta).toHaveTextContent('Adicione pelo menos um ingrediente.')
    // O formulário continua aberto, e nada foi gravado.
    expect(screen.getByRole('form', { name: 'Nova receita' })).toBeInTheDocument()
    expect(await db.receitas.count()).toBe(0)
  })

  it('remove uma linha de ingrediente sem misturar o texto das outras', async () => {
    const usuario = userEvent.setup()
    render(<TelaReceitas />)

    const formulario = await abrirNovaReceita(usuario)
    const campos = within(formulario)
    await usuario.type(campos.getByLabelText('Ingrediente 1'), 'Ovo')
    await usuario.click(campos.getByRole('button', { name: '+ Adicionar ingrediente' }))
    await usuario.type(campos.getByLabelText('Ingrediente 2'), 'Queijo')

    await usuario.click(campos.getByRole('button', { name: 'Remover ingrediente 1' }))

    // A linha que sobrou é a do queijo, agora numerada como 1.
    expect(campos.getByLabelText('Ingrediente 1')).toHaveValue('Queijo')
    expect(campos.queryByLabelText('Ingrediente 2')).not.toBeInTheDocument()
  })

  it('cancelar fecha o formulário sem salvar', async () => {
    const usuario = userEvent.setup()
    render(<TelaReceitas />)

    const formulario = await abrirNovaReceita(usuario)
    await usuario.type(within(formulario).getByLabelText('Nome da receita'), 'Rascunho')
    await usuario.click(within(formulario).getByRole('button', { name: 'Cancelar' }))

    expect(await screen.findByText(/Nenhuma receita ainda/)).toBeInTheDocument()
    expect(await db.receitas.count()).toBe(0)
  })

  it('edita uma receita: o formulário vem preenchido e a lista é atualizada', async () => {
    const usuario = userEvent.setup()
    await criarOmeleteNoBanco()
    render(<TelaReceitas />)

    await usuario.click(await screen.findByRole('button', { name: 'Editar Omelete' }))

    const formulario = screen.getByRole('form', { name: 'Editar "Omelete"' })
    const campos = within(formulario)
    expect(campos.getByLabelText('Nome da receita')).toHaveValue('Omelete')
    // O número volta para o formulário no formato brasileiro.
    expect(campos.getByLabelText('Quantidade do ingrediente 1')).toHaveValue('1,5')

    await usuario.type(campos.getByLabelText('Nome da receita'), ' caprichada')
    await usuario.click(campos.getByRole('button', { name: 'Salvar receita' }))

    expect(await screen.findByRole('article', { name: 'Omelete caprichada' })).toBeInTheDocument()
    expect(await db.receitas.count()).toBe(1)
  })

  it('exclui uma receita só depois de confirmar', async () => {
    const usuario = userEvent.setup()
    await criarOmeleteNoBanco()
    render(<TelaReceitas />)

    await usuario.click(await screen.findByRole('button', { name: 'Excluir Omelete' }))
    // Primeiro clique só pede confirmação: a receita continua lá.
    expect(screen.getByText('Excluir esta receita?')).toBeInTheDocument()
    expect(await db.receitas.count()).toBe(1)

    await usuario.click(screen.getByRole('button', { name: 'Excluir Omelete de vez' }))

    expect(await screen.findByText(/Nenhuma receita ainda/)).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Receita "Omelete" excluída.')
  })

  it('desfaz a exclusão de uma receita', async () => {
    const usuario = userEvent.setup()
    await criarOmeleteNoBanco()
    render(<TelaReceitas />)

    await usuario.click(await screen.findByRole('button', { name: 'Excluir Omelete' }))
    await usuario.click(screen.getByRole('button', { name: 'Excluir Omelete de vez' }))
    await usuario.click(await screen.findByRole('button', { name: 'Desfazer' }))

    const cartao = await screen.findByRole('article', { name: 'Omelete' })
    expect(within(cartao).getByText('Ovos')).toBeInTheDocument()
    expect(await screen.findByText('Receita "Omelete" recuperada.')).toBeInTheDocument()
  })

  it('cancelar a exclusão mantém a receita', async () => {
    const usuario = userEvent.setup()
    await criarOmeleteNoBanco()
    render(<TelaReceitas />)

    await usuario.click(await screen.findByRole('button', { name: 'Excluir Omelete' }))
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(screen.getByRole('button', { name: 'Editar Omelete' })).toBeInTheDocument()
    await waitFor(async () => expect(await db.receitas.count()).toBe(1))
  })

  it('sugere os ingredientes que já existem (ex.: os da geladeira)', async () => {
    const usuario = userEvent.setup()
    await adicionarNaDespensa('Tomate')
    render(<TelaReceitas />)

    const formulario = await abrirNovaReceita(usuario)

    // A <datalist> não tem um papel acessível próprio; conferimos as opções
    // que o navegador ofereceria. É um dos raros casos em que olhamos a
    // estrutura do HTML, porque é ela que o navegador usa.
    await waitFor(() => {
      const opcoes = formulario.querySelectorAll('datalist option')
      expect([...opcoes].map((opcao) => opcao.getAttribute('value'))).toEqual(['Tomate'])
    })
  })
})
