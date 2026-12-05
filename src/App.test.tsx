/**
 * App.test.tsx — Testes do componente principal
 * ==============================================
 * Convenção: o teste fica ao lado do arquivo testado, com sufixo .test.tsx.
 * O Vitest encontra automaticamente todos os arquivos *.test.* e os executa.
 *
 * Estrutura (familiar para quem faz verificação):
 *   describe(...)  → agrupa testes relacionados (como uma "test suite")
 *   it(...)        → um caso de teste
 *   expect(...)    → a asserção; se falhar, o teste falha
 *
 * A Testing Library incentiva testar o que o USUÁRIO vê (textos, botões,
 * papéis de acessibilidade), e não detalhes internos de implementação.
 *
 * Os detalhes da tela da geladeira são testados em
 * features/despensa/TelaGeladeira.test.tsx. Aqui só conferimos que o App
 * monta as peças certas (um teste de "integração" do topo).
 *
 * Docs:
 *   Vitest:          https://vitest.dev/guide/
 *   Testing Library: https://testing-library.com/docs/react-testing-library/intro/
 *   Queries (getBy…): https://testing-library.com/docs/queries/about
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('mostra o nome do aplicativo como título principal', async () => {
    render(<App />)

    // getByRole procura um elemento pelo seu papel de acessibilidade.
    // Um <h1> tem papel "heading" com nível 1.
    const titulo = screen.getByRole('heading', { level: 1 })
    expect(titulo).toHaveTextContent('Boteco Tringo')

    // A tela da geladeira lê o banco de forma assíncrona. Esperamos ela
    // terminar de carregar antes de encerrar o teste; senão o React avisaria
    // de uma atualização de tela acontecendo depois do fim do teste.
    expect(await screen.findByText(/Sua geladeira está vazia/)).toBeInTheDocument()
  })

  it('mostra a tela "Minha geladeira"', async () => {
    render(<App />)

    expect(screen.getByRole('heading', { name: /Minha geladeira/ })).toBeInTheDocument()
    expect(screen.getByLabelText('Ingrediente')).toBeInTheDocument()
    await screen.findByText(/Sua geladeira está vazia/)
  })

  it('lista as seções que ainda vão chegar', async () => {
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Em breve' })).toBeInTheDocument()
    expect(screen.getByText('Receitas')).toBeInTheDocument()
    expect(screen.getByText('Sugestões')).toBeInTheDocument()
    await screen.findByText(/Sua geladeira está vazia/)
  })
})
