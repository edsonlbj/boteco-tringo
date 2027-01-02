/**
 * MenuPrincipal.test.tsx — Testes do menu ☰
 * ==========================================
 * O menu é testado sozinho, com itens de mentira: assim o teste não depende
 * de quais telas o App tem (como um testbench de bloco, sem o chip inteiro).
 * `vi.fn()` é uma função espiã, que registra como foi chamada.
 * Docs: https://vitest.dev/api/vi.html#vi-fn
 */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { MenuPrincipal } from './MenuPrincipal'

const ITENS = [
  { id: 'conta', emoji: '👤', rotulo: 'Conta' },
  { id: 'ajuda', emoji: '❓', rotulo: 'Ajuda' },
] as const

function montar() {
  const aoEscolher = vi.fn()
  render(
    <>
      <MenuPrincipal itens={ITENS} atual="ajuda" aoEscolher={aoEscolher} />
      <p>Fora do menu</p>
    </>,
  )
  return {
    usuario: userEvent.setup(),
    aoEscolher,
    botao: screen.getByRole('button', { name: 'Menu' }),
  }
}

const itemConta = () => screen.queryByRole('button', { name: 'Conta' })

describe('MenuPrincipal', () => {
  it('começa fechado, e o botão abre e fecha', async () => {
    const { usuario, botao } = montar()
    expect(itemConta()).not.toBeInTheDocument()
    expect(botao).toHaveAttribute('aria-expanded', 'false')

    await usuario.click(botao)
    expect(itemConta()).toBeInTheDocument()
    expect(botao).toHaveAttribute('aria-expanded', 'true')

    await usuario.click(botao)
    expect(itemConta()).not.toBeInTheDocument()
  })

  it('avisa o item escolhido, fecha e devolve o foco ao botão', async () => {
    const { usuario, aoEscolher, botao } = montar()
    await usuario.click(botao)
    await usuario.click(screen.getByRole('button', { name: 'Conta' }))

    expect(aoEscolher).toHaveBeenCalledExactlyOnceWith('conta')
    expect(itemConta()).not.toBeInTheDocument()
    expect(botao).toHaveFocus()
  })

  it('marca só o item da tela atual', async () => {
    const { usuario, botao } = montar()
    await usuario.click(botao)

    expect(screen.getByRole('button', { name: 'Ajuda' })).toHaveAttribute('aria-current', 'page')
    expect(itemConta()).not.toHaveAttribute('aria-current')
  })

  it('fecha com Esc, devolvendo o foco ao botão', async () => {
    const { usuario, aoEscolher, botao } = montar()
    await usuario.click(botao)
    await usuario.tab() // o foco vai para o primeiro item
    expect(itemConta()).toHaveFocus()
    await usuario.keyboard('{Escape}')

    expect(itemConta()).not.toBeInTheDocument()
    expect(botao).toHaveFocus()
    expect(aoEscolher).not.toHaveBeenCalled()
  })

  it('fecha ao tocar fora', async () => {
    const { usuario, aoEscolher, botao } = montar()
    await usuario.click(botao)
    await usuario.click(screen.getByText('Fora do menu'))

    expect(itemConta()).not.toBeInTheDocument()
    expect(aoEscolher).not.toHaveBeenCalled()
  })
})
