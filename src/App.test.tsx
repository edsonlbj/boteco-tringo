/**
 * App.test.tsx — Primeiro teste do projeto
 * =========================================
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
 * Docs:
 *   Vitest:          https://vitest.dev/guide/
 *   Testing Library: https://testing-library.com/docs/react-testing-library/intro/
 *   Queries (getBy…): https://testing-library.com/docs/queries/about
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('mostra o nome do aplicativo como título principal', () => {
    // "Renderiza" o componente dentro do navegador simulado (jsdom).
    render(<App />)

    // getByRole procura um elemento pelo seu papel de acessibilidade.
    // Um <h1> tem papel "heading" com nível 1.
    const titulo = screen.getByRole('heading', { level: 1 })
    expect(titulo).toHaveTextContent('Boteco Tringo')
  })

  it('lista as três seções planejadas', () => {
    render(<App />)

    // getAllByRole retorna TODOS os elementos com aquele papel (<li> = "listitem").
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByText('Minha geladeira')).toBeInTheDocument()
    expect(screen.getByText('Receitas')).toBeInTheDocument()
    expect(screen.getByText('Sugestões')).toBeInTheDocument()
  })
})
