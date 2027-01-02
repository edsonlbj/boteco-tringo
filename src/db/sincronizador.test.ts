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
import { db } from './db'
import { lerDono } from './donoDoAparelho'
import { adicionarNaDespensa } from './despensa'
import { avisarMudancaLocal } from './mudancas'
import { ErroDeSincronizacao, type Nuvem } from './nuvem'
import {
  ATRASO_APOS_MUDANCA,
  iniciarSincronizacao,
  obterEstadoDaSincronizacao,
  pedirSincronizacao,
  resolverOutraConta,
} from './sincronizador'
import { sincronizar } from './sync'

vi.mock('./sync', () => ({ sincronizar: vi.fn() }))
const sincronizarFalso = vi.mocked(sincronizar)

const RODADA_OK = { enviados: 0, recebidos: 0, precisaDeOutraRodada: false }
/** A nuvem nem é usada (a rodada é um dublê); só precisa existir. */
const nuvem = {} as Nuvem
const ANA = 'uuid-da-ana'
const BETO = 'uuid-do-beto'

let parar: () => void = () => {}

beforeEach(async () => {
  await Promise.all(db.tables.map((tabela) => tabela.clear()))
  // Só o setTimeout é falso: o IndexedDB falso usa outros temporizadores
  // internamente, e eles precisam continuar de verdade.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  sincronizarFalso.mockResolvedValue(RODADA_OK)
})

afterEach(() => {
  parar()
  vi.useRealTimers()
  vi.resetAllMocks()
})

/**
 * Espera a rodada terminar, isto é, o estado sair de "desligada" (ainda
 * não começou) e de "sincronizando". A rodada lê o banco (o dono dos dados)
 * antes de começar, e o IndexedDB falso responde de forma assíncrona; por
 * isso não basta avançar o relógio falso. O `vi.waitFor` repete a função
 * até ela parar de lançar erro (ou estourar o tempo).
 * Docs: https://vitest.dev/api/vi.html#vi-waitfor
 */
async function esperarRodadas() {
  await vi.waitFor(() => {
    const { situacao } = obterEstadoDaSincronizacao()
    if (situacao === 'desligada' || situacao === 'sincronizando')
      throw new Error('rodada em andamento')
  })
}

describe('sincronizador', () => {
  it('ao ligar, já faz uma rodada e fica "em dia"', async () => {
    parar = iniciarSincronizacao(nuvem, ANA)
    await esperarRodadas()

    expect(sincronizarFalso).toHaveBeenCalledTimes(1)
    expect(obterEstadoDaSincronizacao().situacao).toBe('em-dia')
  })

  it('várias mudanças seguidas geram UMA rodada, depois do atraso', async () => {
    parar = iniciarSincronizacao(nuvem, ANA)
    await esperarRodadas()
    sincronizarFalso.mockClear()

    avisarMudancaLocal()
    avisarMudancaLocal()
    avisarMudancaLocal()
    expect(sincronizarFalso).not.toHaveBeenCalled() // ainda esperando

    await vi.advanceTimersByTimeAsync(ATRASO_APOS_MUDANCA)
    await vi.waitFor(() => expect(sincronizarFalso).toHaveBeenCalledTimes(1))
  })

  it('um pedido durante uma rodada vira UMA rodada extra, não uma simultânea', async () => {
    // A primeira rodada só termina quando o teste mandar.
    let terminar: () => void = () => {}
    sincronizarFalso.mockImplementationOnce(
      () => new Promise((resolve) => (terminar = () => resolve(RODADA_OK))),
    )
    parar = iniciarSincronizacao(nuvem, ANA)
    // Espera a primeira rodada estar DE FATO rodando (já chamou sincronizar).
    // Pedidos feitos antes disso são atendidos pela própria primeira rodada.
    await vi.waitFor(() => expect(sincronizarFalso).toHaveBeenCalledTimes(1))

    await pedirSincronizacao() // chegam durante a primeira
    await pedirSincronizacao()
    expect(sincronizarFalso).toHaveBeenCalledTimes(1) // nenhuma simultânea

    terminar()
    await esperarRodadas()
    expect(sincronizarFalso).toHaveBeenCalledTimes(2)
  })

  it('erro da nuvem vira o estado "erro", com a mensagem', async () => {
    sincronizarFalso.mockRejectedValue(
      new ErroDeSincronizacao('Não foi possível ler a despensa: falhou'),
    )

    parar = iniciarSincronizacao(nuvem, ANA)
    await esperarRodadas()

    expect(obterEstadoDaSincronizacao()).toEqual({
      situacao: 'erro',
      mensagem: 'Não foi possível ler a despensa: falhou',
      ultimaVez: undefined,
    })
  })

  it('sem internet, nem tenta: fica "sem conexão"', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)

    parar = iniciarSincronizacao(nuvem, ANA)
    await esperarRodadas()

    expect(sincronizarFalso).not.toHaveBeenCalled()
    expect(obterEstadoDaSincronizacao().situacao).toBe('sem-conexao')
  })

  it('ao desligar (sair da conta), para de ouvir as mudanças', async () => {
    parar = iniciarSincronizacao(nuvem, ANA)
    await esperarRodadas()
    parar()
    sincronizarFalso.mockClear()

    avisarMudancaLocal()
    await vi.advanceTimersByTimeAsync(ATRASO_APOS_MUDANCA)

    expect(sincronizarFalso).not.toHaveBeenCalled()
    expect(obterEstadoDaSincronizacao().situacao).toBe('desligada')
  })
})

describe('ao sair da tela e voltar (visibilitychange)', () => {
  /** Finge que o app saiu da tela ('hidden') ou voltou ('visible'). */
  function mudarVisibilidade(estado: DocumentVisibilityState) {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(estado)
    document.dispatchEvent(new Event('visibilitychange'))
  }

  /** Liga a sincronização e espera a primeira rodada, que não interessa aqui. */
  async function ligar() {
    parar = iniciarSincronizacao(nuvem, ANA)
    await esperarRodadas()
    sincronizarFalso.mockClear()
  }

  /**
   * Dá tempo para uma rodada indevida aparecer. O `pedirSincronizacao` lê o
   * banco antes de chamar `sincronizar`; fazer as mesmas leituras aqui
   * garante que uma rodada já pedida teria chegado lá.
   */
  async function assentar() {
    for (let i = 0; i < 5; i++) await lerDono()
  }

  it('sair com uma mudança esperando envia na hora, e só uma vez', async () => {
    await ligar()
    avisarMudancaLocal()

    mudarVisibilidade('hidden')

    // O relógio falso não andou: a rodada não veio do atraso de 2 s.
    await vi.waitFor(() => expect(sincronizarFalso).toHaveBeenCalledTimes(1))
    await esperarRodadas()
    // E o atraso antigo foi cancelado: não gera uma segunda rodada.
    await vi.advanceTimersByTimeAsync(ATRASO_APOS_MUDANCA)
    await assentar()
    expect(sincronizarFalso).toHaveBeenCalledTimes(1)
  })

  it('sair sem mudança esperando não faz nada', async () => {
    await ligar()

    mudarVisibilidade('hidden')
    await assentar()

    expect(sincronizarFalso).not.toHaveBeenCalled()
  })

  it('sair depois que a mudança já foi enviada não envia de novo', async () => {
    await ligar()
    avisarMudancaLocal()
    await vi.advanceTimersByTimeAsync(ATRASO_APOS_MUDANCA)
    await vi.waitFor(() => expect(sincronizarFalso).toHaveBeenCalledTimes(1))
    await esperarRodadas()

    mudarVisibilidade('hidden')
    await assentar()

    expect(sincronizarFalso).toHaveBeenCalledTimes(1)
  })

  it('voltar para a tela sincroniza, mesmo sem mudança', async () => {
    await ligar()

    mudarVisibilidade('visible')

    await vi.waitFor(() => expect(sincronizarFalso).toHaveBeenCalledTimes(1))
  })

  it('depois de sair da conta, esconder o app não sincroniza', async () => {
    await ligar()
    avisarMudancaLocal()
    parar()

    mudarVisibilidade('hidden')
    await assentar()

    expect(sincronizarFalso).not.toHaveBeenCalled()
  })
})

describe('dono dos dados do aparelho', () => {
  /** Simula a Ana tendo usado o aparelho antes e saído da conta. */
  async function aparelhoComDadosDaAna() {
    parar = iniciarSincronizacao(nuvem, ANA)
    await esperarRodadas()
    await adicionarNaDespensa('Tomate')
    parar()
  }

  it('a primeira conta que entra adota os dados do aparelho', async () => {
    await adicionarNaDespensa('Tomate') // usou sem conta

    parar = iniciarSincronizacao(nuvem, ANA)
    await esperarRodadas()

    expect(await lerDono()).toBe(ANA)
    expect(sincronizarFalso).toHaveBeenCalled()
  })

  it('outra conta num aparelho com dados: NÃO sincroniza e pergunta', async () => {
    await aparelhoComDadosDaAna()
    sincronizarFalso.mockClear()

    parar = iniciarSincronizacao(nuvem, BETO)
    await esperarRodadas()

    expect(sincronizarFalso).not.toHaveBeenCalled()
    expect(obterEstadoDaSincronizacao().situacao).toBe('outra-conta')
    expect(await lerDono()).toBe(ANA)
  })

  it('"Usar só os meus dados": esvazia o aparelho, sem lápides, e sincroniza', async () => {
    await aparelhoComDadosDaAna()
    parar = iniciarSincronizacao(nuvem, BETO)
    await esperarRodadas()

    await resolverOutraConta('substituir')

    expect(await db.despensa.count()).toBe(0)
    expect(await db.exclusoes.count()).toBe(0) // a nuvem da Ana não é tocada
    expect(await lerDono()).toBe(BETO)
    expect(sincronizarFalso).toHaveBeenCalled()
  })

  it('"Juntar com os meus": mantém os dados e sincroniza', async () => {
    await aparelhoComDadosDaAna()
    parar = iniciarSincronizacao(nuvem, BETO)
    await esperarRodadas()

    await resolverOutraConta('juntar')

    expect(await db.despensa.count()).toBe(1)
    expect(await lerDono()).toBe(BETO)
    expect(sincronizarFalso).toHaveBeenCalled()
  })
})
