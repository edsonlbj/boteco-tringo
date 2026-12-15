/**
 * useSincronizacao.ts — Hooks da sincronização (Fase 6.4)
 * ========================================================
 * Dois hooks, com papéis diferentes:
 *
 *   useSincronizacaoAutomatica(sessao)  usado UMA vez, no App: liga a
 *       sincronização quando alguém entra e desliga quando sai.
 *   useEstadoDaSincronizacao()          usado pela tela Conta: lê o estado
 *       ("sincronizando", "em dia"...) e redesenha quando ele muda.
 *
 * Docs:
 *   useEffect:            https://react.dev/reference/react/useEffect
 *   useSyncExternalStore: https://react.dev/reference/react/useSyncExternalStore
 */
import { useEffect, useSyncExternalStore } from 'react'
import type { Sessao } from '../../db/auth'
import {
  iniciarSincronizacaoComSupabase,
  observarSincronizacao,
  obterEstadoDaSincronizacao,
  type EstadoDaSincronizacao,
} from '../../db/sincronizador'

/**
 * Liga a sincronização enquanto houver alguém logado.
 *
 * A dependência é o `userId`, e não o objeto `sessao` inteiro: o Supabase
 * renova o token a cada hora e entrega um objeto NOVO com o mesmo usuário.
 * Com `[sessao]`, cada renovação desligaria e religaria a sincronização à
 * toa. Com `[userId]`, só entrar, sair ou trocar de conta contam.
 *
 * A função que o useEffect devolve (o "cleanup") roda quando o userId muda
 * ou o App sai da tela: é ela que desliga a sincronização ao sair da conta.
 */
export function useSincronizacaoAutomatica(sessao: Sessao | null): void {
  const userId = sessao?.userId
  useEffect(() => {
    if (!userId) return
    return iniciarSincronizacaoComSupabase(userId)
  }, [userId])
}

/**
 * O estado atual da sincronização.
 *
 * O estado mora FORA do React (em db/sincronizador.ts). O
 * `useSyncExternalStore` é o jeito oficial de um componente "assinar" um
 * dado externo: o React chama `observarSincronizacao` para ser avisado e
 * `obterEstadoDaSincronizacao` para ler o valor atual.
 * Analogia: ligar um monitor num sinal de outro módulo, sem copiar o sinal.
 */
export function useEstadoDaSincronizacao(): EstadoDaSincronizacao {
  return useSyncExternalStore(observarSincronizacao, obterEstadoDaSincronizacao)
}
