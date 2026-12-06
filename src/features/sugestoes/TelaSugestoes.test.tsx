/**
 * Testes da tela "Sugestões": tela + banco (IndexedDB falso), como nas
 * outras telas. O algoritmo em si já é testado a fundo em
 * domain/sugestoes.test.ts; aqui conferimos a INTEGRAÇÃO: que a tela lê o
 * banco, chama o algoritmo e mostra o resultado do jeito certo.
 * (Teste de bloco × teste de sistema, como na verificação de um SoC.)
 */
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/db'
import { adicionarNaDespensa } from '../../db/despensa'
import { salvarReceita } from '../../db/receitas'
import type { IngredienteDoRascunho } from '../../domain/receitas'
import { TelaSugestoes } from './TelaSugestoes'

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
  it('pede para cadastrar receitas quando não há nenhuma', async () => {
    render(<TelaSugestoes />)

    expect(await screen.findByText(/Nenhuma receita cadastrada ainda/)).toBeInTheDocument()
  })

  it('avisa quando nenhuma receita está perto de dar certo', async () => {
    await criarReceita('Pizza', ['farinha', 'queijo', 'tomate'])

    render(<TelaSugestoes />)

    expect(await screen.findByText(/Nenhuma receita está perto de dar certo/)).toBeInTheDocument()
  })

  it('separa "dá para fazer agora" de "falta pouco"', async () => {
    await adicionarNaDespensa('ovos')
    await adicionarNaDespensa('Queijo')
    // "Ovos" na receita e "ovos" na geladeira são o MESMO ingrediente.
    // "sal" é básico: não precisa estar na geladeira.
    await criarReceita('Omelete', ['Ovos', 'Queijo', 'Sal'], 10)
    await criarReceita('Bolo', ['Ovo', 'Leite', 'Farinha'], 50)

    render(<TelaSugestoes />)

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

    render(<TelaSugestoes />)

    const cartao = await screen.findByRole('article', { name: 'Omelete' })
    await usuario.click(within(cartao).getByText('Ver receita'))

    const lista = within(cartao).getByRole('list', { name: 'Ingredientes de Omelete' })
    expect(within(lista).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '✅ ovo', // o nome vem do 1º cadastro (na geladeira, em minúsculas)
      '❌ Queijo (falta)',
      '▫️ Cebolinha — 1 colher (opcional)',
    ])
    expect(within(cartao).getByText('Misture tudo.')).toBeInTheDocument()
  })

  it('atualiza sozinha quando a geladeira muda', async () => {
    await criarReceita('Omelete', ['Ovo'])

    render(<TelaSugestoes />)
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
