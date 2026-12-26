/**
 * Testes da tela "Conta" (login opcional).
 *
 * O módulo db/auth.ts inteiro é trocado por um DUBLÊ (`vi.mock`). Assim o
 * teste controla as respostas do "servidor" (código enviado, código errado,
 * sem internet) e dispara mudanças de sessão quando quiser, sem rede. O
 * adaptador em si é testado em db/auth.test.ts, e as regras em
 * domain/login.test.ts: aqui vale só o caminho do USUÁRIO na tela.
 *
 * Analogia: o teste de integração do módulo de topo, com os blocos de baixo
 * substituídos por modelos (stubs) cujas respostas o teste programa.
 * Docs: https://vitest.dev/guide/mocking.html#modules
 */
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Sessao } from '../../db/auth'
import { ErroDeLogin } from '../../domain/login'
import { TelaConta } from './TelaConta'

const dubles = vi.hoisted(() => ({
  loginDisponivel: vi.fn(),
  enviarCodigo: vi.fn(),
  confirmarCodigo: vi.fn(),
  sair: vi.fn(),
  observarSessao: vi.fn(),
}))

vi.mock('../../db/auth', () => dubles)

/**
 * O callback que a tela registrou em `observarSessao`. Chamá-lo simula o
 * Supabase avisando "entrou" ou "saiu". O `act` avisa o React de que a
 * chamada muda o estado, para a tela terminar de se redesenhar antes das
 * asserções seguintes.
 * Docs: https://react.dev/reference/react/act
 */
let avisarSessao: (sessao: Sessao | null) => void = () => {}

function mudarSessao(sessao: Sessao | null) {
  act(() => avisarSessao(sessao))
}

const ANA: Sessao = { userId: 'uuid-da-ana', email: 'ana@exemplo.com' }

beforeEach(() => {
  dubles.loginDisponivel.mockReturnValue(true)
  // Padrão: o "servidor" responde que não há sessão salva.
  dubles.observarSessao.mockImplementation((aoMudar: (s: Sessao | null) => void) => {
    avisarSessao = aoMudar
    aoMudar(null)
    return () => {}
  })
})

afterEach(() => {
  vi.resetAllMocks()
})

describe('TelaConta', () => {
  it('explica quando o login não está configurado', () => {
    dubles.loginDisponivel.mockReturnValue(false)

    render(<TelaConta />)

    expect(screen.getByText(/login não está configurado/)).toBeInTheDocument()
    expect(screen.queryByLabelText('E-mail')).not.toBeInTheDocument()
  })

  it('mostra "verificando" enquanto a sessão salva não foi lida', () => {
    // Nunca responde: a tela fica no estado de carregamento.
    dubles.observarSessao.mockReturnValue(() => {})

    render(<TelaConta />)

    expect(screen.getByText(/Verificando sua conta/)).toBeInTheDocument()
  })

  it('entra em dois passos: e-mail, depois código', async () => {
    const usuario = userEvent.setup()
    dubles.enviarCodigo.mockResolvedValue(undefined)
    dubles.confirmarCodigo.mockResolvedValue(undefined)
    render(<TelaConta />)

    // Passo 1: e-mail.
    await usuario.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
    await usuario.click(screen.getByRole('button', { name: 'Enviar código' }))

    expect(dubles.enviarCodigo).toHaveBeenCalledWith('ana@exemplo.com')
    expect(screen.getByRole('status')).toHaveTextContent(/Enviamos um código para ana@exemplo.com/)

    // Passo 2: código.
    await usuario.type(screen.getByLabelText('Código recebido por e-mail'), '123456')
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(dubles.confirmarCodigo).toHaveBeenCalledWith('ana@exemplo.com', '123456')

    // O Supabase avisa que a sessão começou: a tela mostra a conta.
    mudarSessao(ANA)
    expect(screen.getByText('ana@exemplo.com')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument()
    expect(screen.queryByLabelText('E-mail')).not.toBeInTheDocument()
  })

  it('mostra o erro e continua no passo do e-mail se o envio falhar', async () => {
    const usuario = userEvent.setup()
    dubles.enviarCodigo.mockRejectedValue(new ErroDeLogin('Sem conexão com o servidor.'))
    render(<TelaConta />)

    await usuario.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
    await usuario.click(screen.getByRole('button', { name: 'Enviar código' }))

    expect(screen.getByRole('status')).toHaveTextContent('Sem conexão com o servidor.')
    expect(screen.getByLabelText('E-mail')).toBeInTheDocument()
  })

  it('mostra o erro de código errado e permite tentar de novo', async () => {
    const usuario = userEvent.setup()
    dubles.enviarCodigo.mockResolvedValue(undefined)
    dubles.confirmarCodigo.mockRejectedValueOnce(new ErroDeLogin('Código inválido ou expirado.'))
    render(<TelaConta />)

    await usuario.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
    await usuario.click(screen.getByRole('button', { name: 'Enviar código' }))
    await usuario.type(screen.getByLabelText('Código recebido por e-mail'), '000000')
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(screen.getByRole('status')).toHaveTextContent('Código inválido ou expirado.')
    // Continua no passo do código, com o botão liberado.
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled()
  })

  it('reenvia o código e permite voltar para trocar o e-mail', async () => {
    const usuario = userEvent.setup()
    dubles.enviarCodigo.mockResolvedValue(undefined)
    render(<TelaConta />)

    await usuario.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
    await usuario.click(screen.getByRole('button', { name: 'Enviar código' }))
    await usuario.click(screen.getByRole('button', { name: 'Reenviar código' }))

    expect(dubles.enviarCodigo).toHaveBeenCalledTimes(2)

    await usuario.click(screen.getByRole('button', { name: 'Usar outro e-mail' }))

    // De volta ao passo 1, com o e-mail digitado preservado para correção.
    expect(screen.getByLabelText('E-mail')).toHaveValue('ana@exemplo.com')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('sai da conta e avisa que os dados continuam no aparelho', async () => {
    const usuario = userEvent.setup()
    dubles.sair.mockResolvedValue(undefined)
    render(<TelaConta />)
    mudarSessao(ANA)

    await usuario.click(screen.getByRole('button', { name: 'Sair' }))
    mudarSessao(null)

    expect(dubles.sair).toHaveBeenCalledOnce()
    expect(screen.getByRole('status')).toHaveTextContent(/Você saiu da conta/)
    expect(screen.getByLabelText('E-mail')).toBeInTheDocument()
  })

  it('continua logado e avisa se não conseguir sair', async () => {
    const usuario = userEvent.setup()
    dubles.sair.mockRejectedValue(new ErroDeLogin('Sem conexão com o servidor.'))
    render(<TelaConta />)
    mudarSessao(ANA)

    await usuario.click(screen.getByRole('button', { name: 'Sair' }))

    expect(screen.getByRole('status')).toHaveTextContent('Sem conexão com o servidor.')
    expect(screen.getByText('ana@exemplo.com')).toBeInTheDocument()
  })

  it('logado, mostra o painel de sincronização (Fase 6.4)', () => {
    render(<TelaConta />)
    mudarSessao(ANA)

    expect(screen.getByRole('button', { name: 'Sincronizar agora' })).toBeInTheDocument()
    // A sincronização é ligada pelo App; nesta tela isolada ela não começou.
    expect(screen.getByText(/sincronização vai começar/)).toBeInTheDocument()
  })
})
