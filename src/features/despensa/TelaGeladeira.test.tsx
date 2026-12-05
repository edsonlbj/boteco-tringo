/**
 * Testes da tela "Minha geladeira".
 *
 * Diferente dos testes de domain/, aqui testamos de ponta a ponta: tela +
 * banco (IndexedDB falso). O teste age como um USUÁRIO: digita, clica e lê
 * o que aparece. Analogia: um teste de sistema, dirigindo o DUT só pelas
 * portas externas, sem espiar sinais internos.
 *
 * Ferramentas:
 *   - `userEvent`: simula interações reais (teclas uma a uma, cliques).
 *     `userEvent.setup()` cria um "usuário" por teste.
 *     Docs: https://testing-library.com/docs/user-event/intro
 *   - `findBy...`: como `getBy...`, mas ESPERA o elemento aparecer (devolve
 *     uma Promise). Necessário porque o banco responde de forma assíncrona.
 *     Analogia: um `wait until` com timeout, em vez de checar no mesmo ciclo.
 *     Docs: https://testing-library.com/docs/dom-testing-library/api-async#findby-queries
 *   - `within(elemento)`: restringe a busca a um pedaço da tela.
 *     Docs: https://testing-library.com/docs/dom-testing-library/api-within
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/db'
import { TelaGeladeira } from './TelaGeladeira'

beforeEach(async () => {
  await Promise.all(db.tables.map((tabela) => tabela.clear()))
})

/**
 * Função auxiliar: digita o nome e envia com Enter.
 * `{Enter}` é a sintaxe do user-event para teclas especiais.
 */
async function adicionar(usuario: ReturnType<typeof userEvent.setup>, nome: string) {
  await usuario.type(screen.getByLabelText('Ingrediente'), `${nome}{Enter}`)
}

/**
 * Os nomes que aparecem na lista, na ordem da tela. Lemos pelos botões
 * "Remover X" (o nome acessível que um leitor de tela anunciaria), em vez
 * de navegar pela estrutura interna do HTML, que pode mudar.
 */
function nomesNaLista() {
  const lista = screen.getByRole('list', { name: 'Ingredientes na geladeira' })
  return within(lista)
    .getAllByRole('button', { name: /^Remover / })
    .map((botao) => botao.getAttribute('aria-label')?.replace('Remover ', ''))
}

describe('TelaGeladeira', () => {
  it('mostra a mensagem de geladeira vazia', async () => {
    render(<TelaGeladeira />)

    expect(await screen.findByText(/Sua geladeira está vazia/)).toBeInTheDocument()
  })

  it('adiciona um ingrediente pelo formulário e limpa o campo', async () => {
    const usuario = userEvent.setup()
    render(<TelaGeladeira />)

    await adicionar(usuario, 'Tomates')

    expect(await screen.findByRole('button', { name: 'Remover Tomates' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Tomates foi para a geladeira.')
    expect(screen.getByLabelText('Ingrediente')).toHaveValue('')
    expect(screen.getByText('1 ingrediente')).toBeInTheDocument()
  })

  it('também adiciona clicando no botão', async () => {
    const usuario = userEvent.setup()
    render(<TelaGeladeira />)

    await usuario.type(screen.getByLabelText('Ingrediente'), 'ovos')
    await usuario.click(screen.getByRole('button', { name: 'Adicionar' }))

    expect(await screen.findByRole('button', { name: 'Remover ovos' })).toBeInTheDocument()
  })

  it('avisa e não duplica quando o ingrediente já está na geladeira', async () => {
    const usuario = userEvent.setup()
    render(<TelaGeladeira />)

    await adicionar(usuario, 'Mandioca')
    await screen.findByRole('button', { name: 'Remover Mandioca' })
    await adicionar(usuario, 'aipim') // sinônimo

    expect(await screen.findByText('Mandioca já está na sua geladeira.')).toBeInTheDocument()
    expect(nomesNaLista()).toEqual(['Mandioca'])
  })

  it('lista em ordem alfabética e marca os básicos', async () => {
    const usuario = userEvent.setup()
    render(<TelaGeladeira />)

    await adicionar(usuario, 'Tomate')
    await screen.findByText('1 ingrediente')
    await adicionar(usuario, 'Sal')
    await screen.findByText('2 ingredientes')

    expect(nomesNaLista()).toEqual(['Sal', 'Tomate'])
    expect(screen.getByText('básico')).toBeInTheDocument()
  })

  it('remove um ingrediente', async () => {
    const usuario = userEvent.setup()
    render(<TelaGeladeira />)

    await adicionar(usuario, 'Cebola')
    await usuario.click(await screen.findByRole('button', { name: 'Remover Cebola' }))

    expect(await screen.findByText(/Sua geladeira está vazia/)).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Cebola saiu da geladeira.')
  })

  it('o botão Adicionar fica desabilitado com o campo vazio ou só com espaços', async () => {
    const usuario = userEvent.setup()
    render(<TelaGeladeira />)
    const botao = screen.getByRole('button', { name: 'Adicionar' })

    expect(botao).toBeDisabled()
    await usuario.type(screen.getByLabelText('Ingrediente'), '   ')
    expect(botao).toBeDisabled()
  })

  it('mostra erro para nome sem letras nem números', async () => {
    const usuario = userEvent.setup()
    render(<TelaGeladeira />)

    await adicionar(usuario, '!!!')

    expect(await screen.findByText('Digite um nome com letras ou números.')).toBeInTheDocument()
    // Nada foi gravado. `waitFor` repete a asserção até passar (ou estourar
    // o tempo), útil para conferir o banco depois de ações assíncronas.
    await waitFor(async () => expect(await db.despensa.count()).toBe(0))
  })

  it('os dados continuam lá ao abrir a tela de novo (persistência)', async () => {
    const usuario = userEvent.setup()
    // `unmount` desmonta o componente: é como fechar a tela.
    const { unmount } = render(<TelaGeladeira />)
    await adicionar(usuario, 'Leite')
    await screen.findByRole('button', { name: 'Remover Leite' })
    unmount()

    render(<TelaGeladeira />)

    expect(await screen.findByRole('button', { name: 'Remover Leite' })).toBeInTheDocument()
  })
})
