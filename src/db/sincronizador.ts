/**
 * sincronizador.ts — QUANDO sincronizar, e o estado para a tela (Fase 6.4)
 * =========================================================================
 * O db/sync.ts sabe fazer UMA rodada. Este módulo decide quando rodar e
 * guarda o estado ("sincronizando", "em dia", "erro"...) para a tela Conta.
 *
 * Gatilhos (só com alguém logado):
 *   - ao entrar na conta (e ao abrir o app já logado);
 *   - logo depois de uma mudança feita pelo usuário (com um pequeno atraso,
 *     veja ATRASO_APOS_MUDANCA);
 *   - quando a internet volta (evento `online`);
 *   - quando o app volta para a frente da tela (evento `visibilitychange`):
 *     é o momento de pegar o que outro aparelho mudou;
 *   - pelo botão "Sincronizar agora".
 *
 * Uma rodada de cada vez: se um gatilho chega durante uma rodada, ele só
 * marca "pendente", e outra rodada começa quando a atual terminar. Duas
 * rodadas simultâneas enviariam as mesmas coisas duas vezes e brigariam
 * pelo banco. Analogia: um ÁRBITRO com uma requisição pendente, em vez de
 * dois mestres no barramento ao mesmo tempo.
 *
 * O estado é guardado FORA do React (variáveis deste módulo), porque ele é
 * do app inteiro, não de uma tela. A tela o lê com `useSyncExternalStore`
 * (veja features/conta/useSincronizacao.ts).
 *
 * Docs:
 *   evento online:          https://developer.mozilla.org/pt-BR/docs/Web/API/Window/online_event
 *   visibilitychange:       https://developer.mozilla.org/pt-BR/docs/Web/API/Document/visibilitychange_event
 *   setTimeout:             https://developer.mozilla.org/pt-BR/docs/Web/API/setTimeout
 */
import { agoraISO } from '../domain/ids'
import { aoMudarLocal } from './mudancas'
import { criarNuvemSupabase, ErroDeSincronizacao, type Nuvem } from './nuvem'
import { supabase } from './supabase'
import { sincronizar } from './sync'

/** O que a tela mostra. Um "tipo união discriminada" pelo campo `situacao`. */
export type EstadoDaSincronizacao =
  /** Ninguém logado (ou login não configurado): nada a sincronizar. */
  | { situacao: 'desligada' }
  | { situacao: 'sincronizando'; ultimaVez?: string }
  | { situacao: 'em-dia'; ultimaVez: string }
  | { situacao: 'sem-conexao'; ultimaVez?: string }
  | { situacao: 'erro'; mensagem: string; ultimaVez?: string }

/**
 * Espera depois de uma mudança antes de sincronizar. Quem põe cinco
 * ingredientes na geladeira em seguida gera UMA rodada, e não cinco.
 * (A técnica se chama "debounce", como o filtro de repique de um botão.)
 */
export const ATRASO_APOS_MUDANCA = 2000

/** Limite de rodadas seguidas, para nunca entrar num laço infinito. */
const MAXIMO_DE_RODADAS = 5

let estado: EstadoDaSincronizacao = { situacao: 'desligada' }
const ouvintes = new Set<() => void>()

/** A nuvem do usuário logado; `null` quando a sincronização está parada. */
let nuvemAtual: Nuvem | null = null
let rodando = false
let pendente = false

function definirEstado(novo: EstadoDaSincronizacao) {
  estado = novo
  for (const ouvinte of ouvintes) ouvinte()
}

/** A data da última sincronização bem-sucedida, se houver. */
function ultimaVez(): string | undefined {
  return estado.situacao === 'desligada' ? undefined : estado.ultimaVez
}

/** O estado atual (para o `useSyncExternalStore`). */
export function obterEstadoDaSincronizacao(): EstadoDaSincronizacao {
  return estado
}

/** Avisa `ouvinte` a cada mudança de estado; devolve a função que cancela. */
export function observarSincronizacao(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte)
  return () => {
    ouvintes.delete(ouvinte)
  }
}

/**
 * Pede uma sincronização agora. Se já houver uma rodando, marca como
 * pendente e volta. A Promise termina quando a rodada (e as pendentes)
 * acabarem. Nunca rejeita: erros viram o estado 'erro'.
 */
export async function pedirSincronizacao(): Promise<void> {
  const nuvem = nuvemAtual
  if (!nuvem) return
  if (rodando) {
    pendente = true
    return
  }
  if (!navigator.onLine) {
    definirEstado({ situacao: 'sem-conexao', ultimaVez: ultimaVez() })
    return
  }

  rodando = true
  definirEstado({ situacao: 'sincronizando', ultimaVez: ultimaVez() })
  try {
    let rodadas = 0
    do {
      pendente = false
      const resultado = await sincronizar(nuvem)
      if (resultado.precisaDeOutraRodada) pendente = true
      rodadas++
    } while (pendente && rodadas < MAXIMO_DE_RODADAS && nuvemAtual === nuvem)

    // Se o usuário saiu da conta durante a rodada, o estado já é 'desligada'.
    if (nuvemAtual === nuvem) definirEstado({ situacao: 'em-dia', ultimaVez: agoraISO() })
  } catch (erro) {
    if (nuvemAtual !== nuvem) return
    if (!navigator.onLine) {
      definirEstado({ situacao: 'sem-conexao', ultimaVez: ultimaVez() })
    } else {
      const mensagem = erro instanceof ErroDeSincronizacao ? erro.message : 'Não foi possível sincronizar.'
      definirEstado({ situacao: 'erro', mensagem, ultimaVez: ultimaVez() })
    }
  } finally {
    rodando = false
  }
}

/**
 * Liga a sincronização automática com esta `nuvem` e devolve a função que
 * a DESLIGA (ao sair da conta). Liga os gatilhos e já faz a primeira rodada.
 */
export function iniciarSincronizacao(nuvem: Nuvem): () => void {
  nuvemAtual = nuvem
  let espera: ReturnType<typeof setTimeout> | undefined

  const aoMudar = () => {
    // Reinicia a contagem a cada mudança (debounce).
    clearTimeout(espera)
    espera = setTimeout(() => void pedirSincronizacao(), ATRASO_APOS_MUDANCA)
  }
  const aoVoltarAInternet = () => void pedirSincronizacao()
  const aoVoltarParaATela = () => {
    if (document.visibilityState === 'visible') void pedirSincronizacao()
  }

  const pararDeOuvirMudancas = aoMudarLocal(aoMudar)
  window.addEventListener('online', aoVoltarAInternet)
  document.addEventListener('visibilitychange', aoVoltarParaATela)

  // `void` diz "não vou esperar esta Promise, de propósito" (e o linter não
  // acusa uma Promise esquecida).
  void pedirSincronizacao()

  return () => {
    clearTimeout(espera)
    pararDeOuvirMudancas()
    window.removeEventListener('online', aoVoltarAInternet)
    document.removeEventListener('visibilitychange', aoVoltarParaATela)
    nuvemAtual = null
    pendente = false
    definirEstado({ situacao: 'desligada' })
  }
}

/**
 * Atalho para o app: liga a sincronização com o Supabase configurado.
 * Sem Supabase (login não configurado), não faz nada.
 */
export function iniciarSincronizacaoComSupabase(): () => void {
  if (!supabase) return () => {}
  return iniciarSincronizacao(criarNuvemSupabase(supabase))
}
