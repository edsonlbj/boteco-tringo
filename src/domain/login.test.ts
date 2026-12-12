/**
 * Testes das regras do login (funções puras de domain/login.ts).
 * Sem rede, sem Supabase, sem React: só entradas e saídas, como o teste
 * unitário de um bloco combinacional.
 */
import { describe, expect, it } from 'vitest'
import {
  codigoValido,
  emailValido,
  limparCodigo,
  mensagemDeErroDeLogin,
  normalizarEmail,
} from './login'

describe('normalizarEmail', () => {
  it('tira espaços das pontas e passa para minúsculas', () => {
    expect(normalizarEmail('  Ana.Silva@Exemplo.COM ')).toBe('ana.silva@exemplo.com')
  })

  it('não mexe num e-mail já normalizado', () => {
    expect(normalizarEmail('ana@exemplo.com')).toBe('ana@exemplo.com')
  })
})

describe('emailValido', () => {
  it.each(['ana@exemplo.com', 'ana.silva+receitas@mail.exemplo.com.br', 'a@b.co'])(
    'aceita %s',
    (email) => {
      expect(emailValido(email)).toBe(true)
    },
  )

  it.each([
    ['vazio', ''],
    ['sem @', 'ana.exemplo.com'],
    ['sem domínio', 'ana@'],
    ['sem ponto no domínio', 'ana@exemplo'],
    ['com espaço no meio', 'ana silva@exemplo.com'],
    ['com dois @', 'ana@@exemplo.com'],
  ])('recusa e-mail %s', (_caso, email) => {
    expect(emailValido(email)).toBe(false)
  })
})

describe('limparCodigo', () => {
  it('remove espaços, traços e outros caracteres que não são dígitos', () => {
    expect(limparCodigo(' 123 456 ')).toBe('123456')
    expect(limparCodigo('123-456')).toBe('123456')
  })

  it('preserva zeros à esquerda (o código é texto, não número)', () => {
    expect(limparCodigo('012345')).toBe('012345')
  })

  it('devolve texto vazio quando não há dígitos', () => {
    expect(limparCodigo('abc')).toBe('')
  })
})

describe('codigoValido', () => {
  it('aceita 6 dígitos (o padrão escolhido)', () => {
    expect(codigoValido('123456')).toBe(true)
  })

  it('aceita até 10 dígitos (o máximo configurável no Supabase)', () => {
    expect(codigoValido('12345678')).toBe(true)
    expect(codigoValido('1234567890')).toBe(true)
  })

  it.each([
    ['vazio', ''],
    ['curto demais', '12345'],
    ['longo demais', '12345678901'],
    ['com letras', '12345a'],
    ['com espaço (não foi limpo)', '123 456'],
  ])('recusa código %s', (_caso, codigo) => {
    expect(codigoValido(codigo)).toBe(false)
  })
})

describe('mensagemDeErroDeLogin', () => {
  it('reconhece falha de rede pelo nome da classe do erro', () => {
    expect(mensagemDeErroDeLogin({ name: 'AuthRetryableFetchError' })).toMatch(/Sem conexão/)
  })

  it('reconhece falha de rede pelo status 0', () => {
    expect(mensagemDeErroDeLogin({ status: 0 })).toMatch(/Sem conexão/)
  })

  it('explica código expirado ou errado', () => {
    expect(mensagemDeErroDeLogin({ code: 'otp_expired', status: 403 })).toMatch(
      /inválido ou expirado/,
    )
  })

  it('explica o limite de envio de e-mails', () => {
    expect(mensagemDeErroDeLogin({ code: 'over_email_send_rate_limit', status: 429 })).toMatch(
      /Muitos e-mails/,
    )
  })

  it('trata um 429 sem código conhecido como excesso de tentativas', () => {
    expect(mensagemDeErroDeLogin({ status: 429 })).toMatch(/Muitas tentativas/)
  })

  it('usa uma mensagem genérica para erros desconhecidos', () => {
    expect(mensagemDeErroDeLogin({ code: 'algo_novo', status: 500 })).toMatch(
      /Não foi possível concluir o login/,
    )
    expect(mensagemDeErroDeLogin({})).toMatch(/Não foi possível concluir o login/)
  })

  it('não confunde propriedades herdadas de objeto com códigos', () => {
    // `'toString' in {}` é true! Um código assim não pode virar mensagem.
    expect(mensagemDeErroDeLogin({ code: 'toString' })).toMatch(/Não foi possível concluir/)
  })
})
