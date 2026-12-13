/**
 * Testes do sincronizador: os gatilhos e o estado mostrado na tela.
 *
 * A rodada em si (db/sync.ts) é trocada por um dublê, para o teste controlar
 * quando ela termina e o que devolve. Os temporizadores (setTimeout) são
 * FALSOS (`vi.useFakeTimers`): o teste avança o relógio à mão, em vez de
 * esperar 2 segundos de verdade. Analogia: controlar o clock da simulação.
 * Docs: https://vitest.dev/guide/mocking.html#timers
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { avisarMudancaLocal } from './mudancas'
import { ErroDeSincronizacao, type Nuvem } from './nuvem'
import {
  ATRASO_APOS_MUDANCA,
  iniciarSincronizacao,
  obterEstadoDaSincronizacao,
  pedirSincronizacao,
} from './sincronizador'
import { sincronizar } from './sync'

vi.mock('./sync', () => ({ sincronizar: vi.fn() }))
const sincronizarFalso = vi.mocked(sincronizar)

const RODADA_OK = { enviados: 0, recebidos: 0, precisaDeOutraRodada: false }
/** A nuvem nem é usada (a rodada é um dublê); só precisa existir. */
const nuvem = {} as Nuvem

let parar: () => void = () => {}

beforeEach(() => {
  vi.useFakeTimers()
  sincronizarFalso.mockResolvedValue(RODADA_OK)
})

afterEach(() => {
  parar()
  vi.useRealTimers()
  vi.resetAllMocks()
})

/** Deixa as Promises pendentes andarem (o "await" das rodadas). */
async function esperarRodadas() {
  await vi.runOnlyPendingTimersAsync()
}

describe('sincronizador', () => {
  it('ao ligar, já faz uma rodada e fica "em dia"', async () => {
    parar = iniciarSincronizacao(nuvem)
    await esperarRodadas()

    expect(sincronizarFalso).toHaveBeenCalledTimes(1)
    expect(obterEstadoDaSincronizacao().situacao).toBe('em-dia')
  })

  it('várias mudanças seguidas geram UMA rodada, depois do atraso', async () => {
    parar = iniciarSincronizacao(nuvem)
    await esperarRodadas()
    sincronizarFalso.mockClear()

    avisarMudancaLocal()
    avisarMudancaLocal()
    avisarMudancaLocal()
    expect(sincronizarFalso).not.toHaveBeenCalled() // ainda esperando

    await vi.advanceTimersByTimeAsync(ATRASO_APOS_MUDANCA)
    expect(sincronizarFalso).toHaveBeenCalledTimes(1)
  })

  it('um pedido durante uma rodada vira UMA rodada extra, não uma simultânea', async () => {
    // A primeira rodada só termina quando o teste mandar.
    let terminar: () => void = () => {}
    sincronizarFalso.mockImplementationOnce(
      () => new Promise((resolve) => (terminar = () => resolve(RODADA_OK))),
    )
    parar = iniciarSincronizacao(nuvem)

    await pedirSincronizacao() // chega durante a primeira
    await pedirSincronizacao()
    expect(sincronizarFalso).toHaveBeenCalledTimes(1)

    terminar()
    await esperarRodadas()
    expect(sincronizarFalso).toHaveBeenCalledTimes(2)
  })

  it('erro da nuvem vira o estado "erro", com a mensagem', async () => {
    sincronizarFalso.mockRejectedValue(new ErroDeSincronizacao('Não foi possível ler a despensa: falhou'))

    parar = iniciarSincronizacao(nuvem)
    await esperarRodadas()

    expect(obterEstadoDaSincronizacao()).toEqual({
      situacao: 'erro',
      mensagem: 'Não foi possível ler a despensa: falhou',
      ultimaVez: undefined,
    })
  })

  it('sem internet, nem tenta: fica "sem conexão"', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)

    parar = iniciarSincronizacao(nuvem)
    await esperarRodadas()

    expect(sincronizarFalso).not.toHaveBeenCalled()
    expect(obterEstadoDaSincronizacao().situacao).toBe('sem-conexao')
  })

  it('ao desligar (sair da conta), para de ouvir as mudanças', async () => {
    parar = iniciarSincronizacao(nuvem)
    await esperarRodadas()
    parar()
    sincronizarFalso.mockClear()

    avisarMudancaLocal()
    await vi.advanceTimersByTimeAsync(ATRASO_APOS_MUDANCA)

    expect(sincronizarFalso).not.toHaveBeenCalled()
    expect(obterEstadoDaSincronizacao().situacao).toBe('desligada')
  })
})
