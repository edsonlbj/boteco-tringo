/**
 * Testes do adaptador de login (db/auth.ts), SEM rede.
 *
 * O cliente do Supabase é trocado por um DUBLÊ com `vi.mock`: no lugar do
 * módulo ./supabase de verdade, o Vitest entrega o objeto que montamos aqui.
 * Assim conferimos o que o adaptador MANDA para a biblioteca (e-mail
 * normalizado, código limpo, opções) e como ele TRATA as respostas, sem
 * depender do servidor. Analogia: um BFM no lugar do periférico real, que
 * registra as transações e devolve as respostas que o teste programar.
 *
 * `vi.hoisted`: o `vi.mock` é "içado" (hoisted) para o topo do arquivo,
 * antes dos imports. Variáveis que ele usa precisam ser criadas com
 * `vi.hoisted` para já existirem nesse momento.
 * Docs: https://vitest.dev/api/vi.html#vi-mock
 *       https://vitest.dev/api/vi.html#vi-hoisted
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErroDeLogin } from '../domain/login'
import { confirmarCodigo, enviarCodigo, loginDisponivel, observarSessao, sair } from './auth'

const dubles = vi.hoisted(() => {
  const auth = {
    signInWithOtp: vi.fn(),
    verifyOtp: vi.fn(),
    signOut: vi.fn(),
    onAuthStateChange: vi.fn(),
  }
  // `cliente` é trocável: `null` simula um build sem login configurado.
  return { auth, cliente: { auth } as { auth: typeof auth } | null }
})

// O getter faz cada leitura de `supabase` pegar o valor ATUAL de
// `dubles.cliente`, então um teste pode trocá-lo por `null`.
vi.mock('./supabase', () => ({
  get supabase() {
    return dubles.cliente
  },
}))

afterEach(() => {
  // Reset do DUT: zera os registros de chamadas e as respostas programadas.
  vi.resetAllMocks()
  dubles.cliente = { auth: dubles.auth }
})

describe('enviarCodigo', () => {
  it('manda o e-mail normalizado e permite criar a conta no primeiro login', async () => {
    dubles.auth.signInWithOtp.mockResolvedValue({ data: {}, error: null })

    await enviarCodigo('  Ana@Exemplo.com ')

    expect(dubles.auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'ana@exemplo.com',
      options: { shouldCreateUser: true },
    })
  })

  it('recusa e-mail inválido sem chamar o servidor', async () => {
    await expect(enviarCodigo('ana@')).rejects.toThrow(/e-mail válido/)
    expect(dubles.auth.signInWithOtp).not.toHaveBeenCalled()
  })

  it('traduz o erro do servidor para uma mensagem em português', async () => {
    dubles.auth.signInWithOtp.mockResolvedValue({
      data: {},
      error: { code: 'over_email_send_rate_limit', status: 429, name: 'AuthApiError' },
    })

    const promessa = enviarCodigo('ana@exemplo.com')
    await expect(promessa).rejects.toBeInstanceOf(ErroDeLogin)
    await expect(promessa).rejects.toThrow(/Muitos e-mails/)
  })
})

describe('confirmarCodigo', () => {
  it('limpa o código e confere com o tipo "email"', async () => {
    dubles.auth.verifyOtp.mockResolvedValue({ data: {}, error: null })

    await confirmarCodigo('Ana@Exemplo.com', '123 456')

    expect(dubles.auth.verifyOtp).toHaveBeenCalledWith({
      email: 'ana@exemplo.com',
      token: '123456',
      type: 'email',
    })
  })

  it('recusa código no formato errado sem chamar o servidor', async () => {
    await expect(confirmarCodigo('ana@exemplo.com', '123')).rejects.toThrow(/6 dígitos/)
    expect(dubles.auth.verifyOtp).not.toHaveBeenCalled()
  })

  it('explica código expirado ou errado', async () => {
    dubles.auth.verifyOtp.mockResolvedValue({
      data: {},
      error: { code: 'otp_expired', status: 403, name: 'AuthApiError' },
    })

    await expect(confirmarCodigo('ana@exemplo.com', '123456')).rejects.toThrow(
      /inválido ou expirado/,
    )
  })
})

describe('sair', () => {
  it('encerra só a sessão deste aparelho', async () => {
    dubles.auth.signOut.mockResolvedValue({ error: null })

    await sair()

    expect(dubles.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('avisa quando não há conexão', async () => {
    dubles.auth.signOut.mockResolvedValue({
      error: { name: 'AuthRetryableFetchError', status: 0 },
    })

    await expect(sair()).rejects.toThrow(/Sem conexão/)
  })
})

describe('observarSessao', () => {
  it('repassa a sessão no nosso formato e para de observar quando pedido', () => {
    const cancelar = vi.fn()
    dubles.auth.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: cancelar } },
    })
    const aoMudar = vi.fn()

    const parar = observarSessao(aoMudar)

    // Pegamos o callback que o adaptador registrou e o chamamos, como a
    // biblioteca faria ao entrar e ao sair.
    const callback = dubles.auth.onAuthStateChange.mock.calls[0][0]
    callback('SIGNED_IN', { user: { id: 'uuid-da-ana', email: 'ana@exemplo.com' } })
    callback('SIGNED_OUT', null)

    expect(aoMudar).toHaveBeenNthCalledWith(1, { userId: 'uuid-da-ana', email: 'ana@exemplo.com' })
    expect(aoMudar).toHaveBeenNthCalledWith(2, null)

    parar()
    expect(cancelar).toHaveBeenCalledOnce()
  })
})

describe('sem login configurado', () => {
  it('informa que o login não está disponível', () => {
    dubles.cliente = null
    expect(loginDisponivel()).toBe(false)
  })

  it('as ações lançam um erro amigável', async () => {
    dubles.cliente = null
    await expect(enviarCodigo('ana@exemplo.com')).rejects.toThrow(/não está configurado/)
    await expect(sair()).rejects.toThrow(/não está configurado/)
  })

  it('observarSessao avisa "sem sessão" e devolve um cancelamento inofensivo', () => {
    dubles.cliente = null
    const aoMudar = vi.fn()

    const parar = observarSessao(aoMudar)

    expect(aoMudar).toHaveBeenCalledWith(null)
    expect(() => parar()).not.toThrow()
  })
})
