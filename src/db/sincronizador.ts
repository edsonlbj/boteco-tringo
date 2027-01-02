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
 *   - quando o app SAI da tela, se houver mudança esperando o atraso: envia
 *     já, porque o celular pode suspender o app antes de os 2 s passarem;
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
import { decidirSobreODono } from '../domain/donoDoAparelho'
import { agoraISO } from '../domain/ids'
import { aparelhoTemDados, definirDono, lerDono, substituirDadosPelosDe } from './donoDoAparelho'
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
   * O aparelho tem dados de OUTRA conta (veja domain/donoDoAparelho.ts). A
   * sincronização fica parada até o usuário escolher, na tela Conta, entre
   * substituir e juntar (`resolverOutraConta`).
   */
  | { situacao: 'outra-conta' }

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
/** O userId de quem está logado (para conferir o dono dos dados). */
let usuarioAtual: string | null = null
let rodando = false
let pendente = false

function definirEstado(novo: EstadoDaSincronizacao) {
  estado = novo
  for (const ouvinte of ouvintes) ouvinte()
}

/** A data da última sincronização bem-sucedida, se houver. */
function ultimaVez(): string | undefined {
  // `'ultimaVez' in estado`: nem toda situação tem esse campo; o `in`
  // confere e, de quebra, avisa o TypeScript (narrowing).
  return 'ultimaVez' in estado ? estado.ultimaVez : undefined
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
  const usuario = usuarioAtual
  if (!nuvem || !usuario) return
  if (rodando) {
    pendente = true
    return
  }
  if (!navigator.onLine) {
    definirEstado({ situacao: 'sem-conexao', ultimaVez: ultimaVez() })
    return
  }

  rodando = true
  try {
    // Antes de tudo: de quem são os dados deste aparelho?
    const decisao = decidirSobreODono(await lerDono(), usuario, await aparelhoTemDados())
    if (decisao === 'perguntar') {
      // Não sincroniza: misturaria os dados de duas contas. Espera a escolha.
      if (nuvemAtual === nuvem) definirEstado({ situacao: 'outra-conta' })
      return
    }
    if (decisao === 'adotar') await definirDono(usuario)

    definirEstado({ situacao: 'sincronizando', ultimaVez: ultimaVez() })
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
      const mensagem =
        erro instanceof ErroDeSincronizacao ? erro.message : 'Não foi possível sincronizar.'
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
export function iniciarSincronizacao(nuvem: Nuvem, userId: string): () => void {
  nuvemAtual = nuvem
  usuarioAtual = userId
  let espera: ReturnType<typeof setTimeout> | undefined

  /**
   * Encerra a espera e sincroniza. Limpar `espera` importa: enquanto ela tem
   * valor, existe uma mudança que ainda não virou pedido de sincronização
   * (como o bit "dirty" de um buffer de escrita).
   */
  const enviarMudancas = () => {
    clearTimeout(espera)
    espera = undefined
    void pedirSincronizacao()
  }
  const aoMudar = () => {
    // Reinicia a contagem a cada mudança (debounce).
    clearTimeout(espera)
    espera = setTimeout(enviarMudancas, ATRASO_APOS_MUDANCA)
  }
  const aoVoltarAInternet = () => void pedirSincronizacao()
  /**
   * O mesmo evento avisa a volta ('visible') e a saída ('hidden': trocar de
   * app, bloquear a tela, fechar). Na saída, o navegador não garante tempo
   * para mais nada, e é o último evento confiável no celular. Por isso só
   * adiantamos o que já ia acontecer: sem mudança esperando, não há rodada.
   *
   * Não é garantia: o sistema pode suspender o app no meio do envio. Nada se
   * perde, porque os dados já estão no aparelho e a próxima rodada os envia.
   * Analogia: o flush do buffer de escrita antes de desligar o clock.
   */
  const aoTrocarVisibilidade = () => {
    if (document.visibilityState === 'visible') {
      void pedirSincronizacao()
    } else if (espera !== undefined) {
      enviarMudancas()
    }
  }

  const pararDeOuvirMudancas = aoMudarLocal(aoMudar)
  window.addEventListener('online', aoVoltarAInternet)
  document.addEventListener('visibilitychange', aoTrocarVisibilidade)

  // `void` diz "não vou esperar esta Promise, de propósito" (e o linter não
  // acusa uma Promise esquecida).
  void pedirSincronizacao()

  return () => {
    clearTimeout(espera)
    pararDeOuvirMudancas()
    window.removeEventListener('online', aoVoltarAInternet)
    document.removeEventListener('visibilitychange', aoTrocarVisibilidade)
    nuvemAtual = null
    usuarioAtual = null
    pendente = false
    definirEstado({ situacao: 'desligada' })
  }
}

/**
 * A escolha do usuário quando o aparelho tem dados de outra conta:
 *
 *   'substituir'  apaga os dados deste aparelho e baixa os da conta. Os da
 *                 outra conta continuam na nuvem DELA (se tiverem sido
 *                 sincronizados); só saem deste aparelho.
 *   'juntar'      a conta adota os dados do aparelho, que sobem para ela.
 *                 Útil quando os "outros" dados são, na verdade, seus (ex.:
 *                 você criou uma segunda conta).
 *
 * Depois da escolha, sincroniza.
 */
export async function resolverOutraConta(escolha: 'substituir' | 'juntar'): Promise<void> {
  const usuario = usuarioAtual
  if (!usuario || estado.situacao !== 'outra-conta') return
  if (escolha === 'substituir') {
    await substituirDadosPelosDe(usuario)
  } else {
    await definirDono(usuario)
  }
  await pedirSincronizacao()
}

/**
 * Atalho para o app: liga a sincronização com o Supabase configurado, para
 * a conta `userId`. Sem Supabase (login não configurado), não faz nada.
 */
export function iniciarSincronizacaoComSupabase(userId: string): () => void {
  if (!supabase) return () => {}
  return iniciarSincronizacao(criarNuvemSupabase(supabase), userId)
}
