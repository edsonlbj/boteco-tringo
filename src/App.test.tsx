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
 * Os detalhes de cada tela são testados nos arquivos TelaGeladeira.test.tsx,
 * TelaReceitas.test.tsx, TelaSugestoes.test.tsx, TelaBackup.test.tsx e
 * TelaConta.test.tsx,
 * dentro de features/.
 * Aqui só conferimos que o App monta as peças certas e que a navegação
 * entre as telas funciona (um teste de "integração" do topo).
 *
 * Docs:
 *   Vitest:          https://vitest.dev/guide/
 *   Testing Library: https://testing-library.com/docs/react-testing-library/intro/
 *   Queries (getBy…): https://testing-library.com/docs/queries/about
 */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

  it('troca entre as telas pela navegação', async () => {
    const usuario = userEvent.setup()
    render(<App />)
    await screen.findByText(/Sua geladeira está vazia/)

    // A tela atual é marcada com aria-current="page".
    expect(screen.getByRole('button', { name: 'Geladeira' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    await usuario.click(screen.getByRole('button', { name: 'Receitas' }))

    expect(screen.getByRole('heading', { name: /Receitas/ })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /Minha geladeira/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Receitas' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Geladeira' })).not.toHaveAttribute('aria-current')
    await screen.findByText(/Nenhuma receita ainda/)

    await usuario.click(screen.getByRole('button', { name: 'Sugestões' }))

    expect(screen.getByRole('heading', { name: /Sugestões/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sugestões' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await screen.findByText(/Sua geladeira está vazia/)
  })

  it('abre a tela de backup', async () => {
    const usuario = userEvent.setup()
    render(<App />)
    await screen.findByText(/Sua geladeira está vazia/)

    await usuario.click(screen.getByRole('button', { name: 'Backup' }))

    expect(screen.getByRole('heading', { name: /Backup/, level: 2 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Baixar backup' })).toBeInTheDocument()
    // A seção "Em breve" saiu na Fase 5: tudo o que ela listava chegou.
    expect(screen.queryByRole('heading', { name: 'Em breve' })).not.toBeInTheDocument()
  })

  it('abre a tela de conta pelo menu (sem login configurado nos testes)', async () => {
    const usuario = userEvent.setup()
    render(<App />)
    await screen.findByText(/Sua geladeira está vazia/)

    // A Conta não é uma aba: só aparece depois de abrir o menu ☰.
    expect(screen.queryByRole('button', { name: 'Conta' })).not.toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Menu' }))
    await usuario.click(screen.getByRole('button', { name: 'Conta' }))

    expect(screen.getByRole('heading', { name: /Conta/, level: 2 })).toBeInTheDocument()
    // vite.config.ts zera as variáveis do Supabase nos testes: o app mostra
    // o aviso e continua funcionando só local.
    expect(screen.getByText(/login não está configurado/)).toBeInTheDocument()
    // Nenhuma aba fica marcada como atual.
    expect(screen.getByRole('button', { name: 'Geladeira' })).not.toHaveAttribute('aria-current')

    // E as abas continuam levando de volta às outras telas.
    await usuario.click(screen.getByRole('button', { name: 'Geladeira' }))
    expect(screen.getByRole('heading', { name: /Minha geladeira/ })).toBeInTheDocument()
    await screen.findByText(/Sua geladeira está vazia/)
  })
})
