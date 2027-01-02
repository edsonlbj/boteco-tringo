/**
 * Testes de uma rodada de sincronização: banco do aparelho (IndexedDB falso)
 * + uma NUVEM FALSA em memória, com a mesma interface `Nuvem` do Supabase.
 *
 * Analogia: o DUT (sync.ts) ligado a um modelo comportamental da memória
 * remota, em vez da memória de verdade. Testa a integração entre banco,
 * regra e nuvem sem rede.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { diferencas, fotoVazia, type Diferenca, type Foto } from '../domain/sincronizacao'
import type { Exclusao } from '../domain/tipos'
import { db } from './db'
import { restaurarNaDespensa, restaurarReceita } from './desfazer'
import { adicionarNaDespensa, listarDespensa, removerDaDespensa } from './despensa'
import { ErroDeSincronizacao, type Nuvem } from './nuvem'
import { excluirReceita, listarReceitas, salvarReceita } from './receitas'
import { sincronizar } from './sync'

beforeEach(async () => {
  await Promise.all(db.tables.map((tabela) => tabela.clear()))
})

/**
 * A nuvem falsa guarda uma Foto. `enviar` aplica a diferença nela, como o
 * Supabase faria. `structuredClone` faz cópias profundas, para o teste não
 * enxergar a nuvem mudando "por dentro" dos objetos que já recebeu.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/API/Window/structuredClone
 */
class NuvemFalsa implements Nuvem {
  foto: Foto = fotoVazia()
  /** Chamado no meio do `baixar`, para simular o usuário mexendo no app. */
  duranteODownload?: () => Promise<void>

  async baixar(): Promise<Foto> {
    const copia = structuredClone(this.foto)
    await this.duranteODownload?.()
    return copia
  }

  async enviar(d: Diferenca, lapides: Exclusao[]): Promise<void> {
    const f = this.foto
    const semIds = <T extends { id: string }>(lista: T[], ids: string[]) =>
      lista.filter((x) => !ids.includes(x.id))
    const porId = <T extends { id: string }>(lista: T[], novos: T[]) => [
      ...semIds(
        lista,
        novos.map((n) => n.id),
      ),
      ...structuredClone(novos),
    ]
    f.ingredientes = porId(semIds(f.ingredientes, d.ingredientes.apagar), d.ingredientes.gravar)
    f.despensa = porId(semIds(f.despensa, d.despensa.apagar), d.despensa.gravar)
    f.receitas = porId(semIds(f.receitas, d.receitas.apagar), d.receitas.gravar)
    const chave = (l: { receitaId: string; ingredienteId: string }) =>
      `${l.receitaId}|${l.ingredienteId}`
    const tirar = new Set(
      [...d.ingredientesReceita.apagar, ...d.ingredientesReceita.gravar].map(chave),
    )
    f.ingredientesReceita = [
      ...f.ingredientesReceita.filter((l) => !tirar.has(chave(l))),
      ...structuredClone(d.ingredientesReceita.gravar),
    ]
    const outrasLapides = f.exclusoes.filter(
      (x) => !lapides.some((l) => l.tabela === x.tabela && l.id === x.id),
    )
    f.exclusoes = [...outrasLapides, ...structuredClone(lapides)]
  }
}

describe('sincronizar', () => {
  it('primeira vez: envia os dados do aparelho para a nuvem', async () => {
    await adicionarNaDespensa('Tomate')
    const nuvem = new NuvemFalsa()

    const resultado = await sincronizar(nuvem)

    expect(resultado).toMatchObject({ recebidos: 0, precisaDeOutraRodada: false })
    expect(resultado.enviados).toBe(2) // o ingrediente e o item
    expect(nuvem.foto.ingredientes.map((i) => i.nome)).toEqual(['Tomate'])
    expect(nuvem.foto.despensa).toHaveLength(1)
  })

  it('aparelho novo: baixa os dados da nuvem para o banco local', async () => {
    // Outro aparelho já tinha enviado uma receita.
    await salvarReceita({
      nome: 'Omelete',
      porcoes: 1,
      tags: [],
      modoPreparo: 'Bata e frite.',
      ingredientes: [{ nome: 'Ovo', opcional: false }],
    })
    const nuvem = new NuvemFalsa()
    await sincronizar(nuvem)
    await Promise.all(db.tables.map((tabela) => tabela.clear())) // "troca de aparelho"

    const resultado = await sincronizar(nuvem)

    expect(resultado.recebidos).toBe(3) // ingrediente, receita, ligação
    const [omelete] = await listarReceitas()
    expect(omelete.receita.nome).toBe('Omelete')
    expect(omelete.ingredientes.map((i) => i.ingrediente.nome)).toEqual(['Ovo'])
  })

  it('a segunda rodada, sem mudanças, não envia nem recebe nada', async () => {
    await adicionarNaDespensa('Tomate')
    const nuvem = new NuvemFalsa()
    await sincronizar(nuvem)

    expect(await sincronizar(nuvem)).toEqual({
      enviados: 0,
      recebidos: 0,
      precisaDeOutraRodada: false,
    })
  })

  it('uma exclusão neste aparelho apaga na nuvem, e a lápide local é limpa depois', async () => {
    await adicionarNaDespensa('Tomate')
    const nuvem = new NuvemFalsa()
    await sincronizar(nuvem)
    const [{ item }] = await listarDespensa()

    await removerDaDespensa(item.id)
    await sincronizar(nuvem)

    expect(nuvem.foto.despensa).toEqual([])
    expect(nuvem.foto.exclusoes).toMatchObject([{ tabela: 'despensa', id: item.id }])
    expect(await db.exclusoes.count()).toBe(0) // já está na nuvem
  })

  it('desfazer vence a lápide que já foi para a nuvem', async () => {
    await adicionarNaDespensa('Tomate')
    await salvarReceita({
      nome: 'Omelete',
      porcoes: 1,
      tags: [],
      modoPreparo: '',
      ingredientes: [{ nome: 'Ovo', opcional: false }],
    })
    const nuvem = new NuvemFalsa()
    await sincronizar(nuvem)
    const [{ item }] = await listarDespensa()
    const [omelete] = await listarReceitas()

    const removida = await removerDaDespensa(item.id)
    const excluida = await excluirReceita(omelete)
    await sincronizar(nuvem) // as exclusões chegam à nuvem ANTES do desfazer
    expect(nuvem.foto.receitas).toEqual([])

    await restaurarNaDespensa(removida)
    await restaurarReceita(excluida)
    await sincronizar(nuvem)

    // Voltaram para a nuvem e continuam no aparelho.
    expect(nuvem.foto.despensa.map((i) => i.id)).toEqual([item.id])
    expect(nuvem.foto.receitas.map((r) => r.nome)).toEqual(['Omelete'])
    expect(nuvem.foto.ingredientesReceita).toHaveLength(1)
    expect(await listarDespensa()).toHaveLength(1)
    expect(await listarReceitas()).toHaveLength(1)
  })

  it('se o usuário mexe no app durante a rodada, o aparelho não é sobrescrito', async () => {
    const nuvem = new NuvemFalsa()
    // Na nuvem há um ingrediente que este aparelho não tem.
    nuvem.foto.ingredientes = [
      {
        id: crypto.randomUUID(),
        nome: 'Ovo',
        nomeNormalizado: 'ovo',
        sinonimos: [],
        atualizadoEm: '2026-12-13T10:00:00.000Z',
      },
    ]
    // Enquanto o download "demora", o usuário põe um tomate na geladeira.
    nuvem.duranteODownload = async () => {
      await adicionarNaDespensa('Tomate')
    }

    const primeira = await sincronizar(nuvem)

    expect(primeira.precisaDeOutraRodada).toBe(true)
    // O tomate continua no aparelho (não foi apagado pelo plano antigo).
    expect((await listarDespensa()).map((i) => i.ingrediente.nome)).toEqual(['Tomate'])

    // A rodada seguinte termina o serviço: o ovo desce, o tomate sobe.
    nuvem.duranteODownload = undefined
    const segunda = await sincronizar(nuvem)
    expect(segunda.precisaDeOutraRodada).toBe(false)
    expect(await db.ingredientes.count()).toBe(2)
    expect(nuvem.foto.despensa).toHaveLength(1)
  })

  it('se a nuvem falhar, o aparelho fica como estava', async () => {
    await adicionarNaDespensa('Tomate')
    const nuvem = new NuvemFalsa()
    nuvem.enviar = async () => {
      throw new ErroDeSincronizacao('Sem conexão')
    }

    await expect(sincronizar(nuvem)).rejects.toThrow('Sem conexão')
    expect(await db.despensa.count()).toBe(1)
  })

  it('depois de sincronizar, aparelho e nuvem têm o mesmo conteúdo', async () => {
    await adicionarNaDespensa('Tomate')
    await salvarReceita({
      nome: 'Molho',
      porcoes: 2,
      tags: ['rápida'],
      modoPreparo: 'Cozinhe.',
      ingredientes: [{ nome: 'Tomate', quantidade: 3, unidade: 'un', opcional: false }],
    })
    const nuvem = new NuvemFalsa()

    await sincronizar(nuvem)

    const local = await db.transaction('r', db.tables, async () => ({
      ...fotoVazia(),
      ingredientes: await db.ingredientes.toArray(),
      despensa: await db.despensa.toArray(),
      receitas: await db.receitas.toArray(),
      ingredientesReceita: await db.ingredientesReceita.toArray(),
    }))
    const sobra = diferencas(local, { ...nuvem.foto, exclusoes: [] })
    expect(sobra.ingredientes.gravar).toEqual([])
    expect(sobra.receitas.gravar).toEqual([])
    expect(sobra.ingredientesReceita.gravar).toEqual([])
  })
})
