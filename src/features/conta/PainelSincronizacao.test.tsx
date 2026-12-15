/**
 * Testes do painel de sincronização, com o sincronizador trocado por um
 * dublê: o teste escolhe o estado e confere o que o usuário vê e o que
 * cada botão pede.
 */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EstadoDaSincronizacao } from '../../db/sincronizador'
import { PainelSincronizacao } from './PainelSincronizacao'

const dubles = vi.hoisted(() => ({
  estado: { situacao: 'desligada' } as EstadoDaSincronizacao,
  pedirSincronizacao: vi.fn(),
  resolverOutraConta: vi.fn(),
}))

vi.mock('../../db/sincronizador', () => ({
  obterEstadoDaSincronizacao: () => dubles.estado,
  observarSincronizacao: () => () => {},
  pedirSincronizacao: dubles.pedirSincronizacao,
  resolverOutraConta: dubles.resolverOutraConta,
}))

afterEach(() => {
  vi.resetAllMocks()
})

describe('PainelSincronizacao', () => {
  it('em dia: mostra o horário e o botão "Sincronizar agora"', async () => {
    dubles.estado = { situacao: 'em-dia', ultimaVez: '2026-12-15T17:05:00.000Z' }
    const usuario = userEvent.setup()
    render(<PainelSincronizacao />)

    expect(screen.getByText(/Dados sincronizados às/)).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Sincronizar agora' }))
    expect(dubles.pedirSincronizacao).toHaveBeenCalled()
  })

  it('dados de outra conta: pergunta, e cada botão leva a uma escolha', async () => {
    dubles.estado = { situacao: 'outra-conta' }
    dubles.resolverOutraConta.mockResolvedValue(undefined)
    const usuario = userEvent.setup()
    render(<PainelSincronizacao />)

    expect(screen.getByText(/dados de outra conta/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sincronizar agora' })).not.toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Usar só os meus dados' }))
    expect(dubles.resolverOutraConta).toHaveBeenLastCalledWith('substituir')

    await usuario.click(screen.getByRole('button', { name: 'Juntar com os meus' }))
    expect(dubles.resolverOutraConta).toHaveBeenLastCalledWith('juntar')
  })
})
