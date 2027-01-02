/**
 * Testes do convite de login, pelo App inteiro: é ele que decide quando o
 * convite pode aparecer (sessão, tela aberta). O db/auth.ts é um dublê, como
 * em TelaConta.test.tsx. Os limites (5 registros, 30 dias) são testados em
 * domain/conviteLogin.test.ts.
 */
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import type { Sessao } from '../../db/auth'
import { db } from '../../db/db'
import { adicionarNaDespensa } from '../../db/despensa'

const dubles = vi.hoisted(() => ({
  loginDisponivel: vi.fn(),
  enviarCodigo: vi.fn(),
  confirmarCodigo: vi.fn(),
  sair: vi.fn(),
  observarSessao: vi.fn(),
}))
vi.mock('../../db/auth', () => dubles)
// Sem sincronização de verdade: aqui só interessa o convite.
vi.mock('./useSincronizacao', () => ({
  useSincronizacaoAutomatica: () => {},
  useSincronizacao: () => ({}),
}))

const CONVITE = { name: 'Convite para entrar na conta' }

/** O App e a tela Conta observam a sessão: guardamos todos os ouvintes. */
let ouvintes: ((sessao: Sessao | null) => void)[] = []

beforeEach(async () => {
  await Promise.all(db.tables.map((tabela) => tabela.clear()))
  for (const nome of ['ovo', 'leite', 'queijo', 'tomate']) await adicionarNaDespensa(nome)
  ouvintes = []
  dubles.loginDisponivel.mockReturnValue(true)
  dubles.observarSessao.mockImplementation((aoMudar: (s: Sessao | null) => void) => {
    ouvintes.push(aoMudar)
    aoMudar(null)
    return () => {}
  })
})

afterEach(() => {
  vi.resetAllMocks()
})

describe('ConviteLogin', () => {
  it('aparece quando o usuário sem conta cadastra o quinto item', async () => {
    render(<App />)
    await screen.findByText('4 ingredientes')
    expect(screen.queryByRole('complementary', CONVITE)).not.toBeInTheDocument()

    await act(() => adicionarNaDespensa('arroz'))

    expect(await screen.findByRole('complementary', CONVITE)).toBeInTheDocument()
  })

  it('"Entrar" abre a tela Conta, e lá o convite não aparece', async () => {
    const usuario = userEvent.setup()
    await adicionarNaDespensa('arroz')
    render(<App />)

    await usuario.click(await screen.findByRole('button', { name: 'Entrar' }))

    expect(screen.getByRole('heading', { name: /Conta/, level: 2 })).toBeInTheDocument()
    expect(screen.queryByRole('complementary', CONVITE)).not.toBeInTheDocument()
  })

  it('"Agora não" esconde o convite, e ele continua escondido ao reabrir o app', async () => {
    const usuario = userEvent.setup()
    await adicionarNaDespensa('arroz')
    const { unmount } = render(<App />)

    await usuario.click(await screen.findByRole('button', { name: 'Agora não' }))
    await waitFor(() => expect(screen.queryByRole('complementary', CONVITE)).toBeNull())

    unmount()
    render(<App />)
    await screen.findByText('5 ingredientes')
    expect(screen.queryByRole('complementary', CONVITE)).not.toBeInTheDocument()
  })

  it('some quando alguém entra na conta', async () => {
    await adicionarNaDespensa('arroz')
    render(<App />)
    await screen.findByRole('complementary', CONVITE)

    act(() => ouvintes.forEach((avisar) => avisar({ userId: 'ana', email: 'ana@exemplo.com' })))

    expect(screen.queryByRole('complementary', CONVITE)).not.toBeInTheDocument()
  })

  it('não aparece enquanto a sessão salva ainda está sendo lida', async () => {
    dubles.observarSessao.mockReturnValue(() => {}) // nunca responde
    await adicionarNaDespensa('arroz')
    render(<App />)

    await screen.findByText('5 ingredientes')
    expect(screen.queryByRole('complementary', CONVITE)).not.toBeInTheDocument()
  })

  it('não aparece se o login não está configurado', async () => {
    dubles.loginDisponivel.mockReturnValue(false)
    await adicionarNaDespensa('arroz')
    render(<App />)

    await screen.findByText('5 ingredientes')
    expect(screen.queryByRole('complementary', CONVITE)).not.toBeInTheDocument()
  })
})
