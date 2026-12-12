/**
 * useSessao.ts — Hook que diz "quem está logado agora"
 * =====================================================
 * Um HOOK é uma função do React cujo nome começa com `use` e que pode usar
 * outros hooks (useState, useEffect...). Serve para empacotar um
 * comportamento com estado e reaproveitá-lo em vários componentes.
 * Docs: https://react.dev/learn/reusing-logic-with-custom-hooks
 *
 * Este hook se INSCREVE nas mudanças de sessão (db/auth.ts → observarSessao)
 * quando o componente aparece na tela e cancela a inscrição quando ele sai.
 * Analogia: ligar um monitor num sinal ao instanciar o módulo e desligá-lo
 * ao remover a instância, para não ficar um "monitor fantasma" ativo.
 */
import { useEffect, useState } from 'react'
import { observarSessao, type Sessao } from '../../db/auth'

export type EstadoDaSessao = {
  /** true até a primeira resposta (a sessão salva ainda está sendo lida). */
  carregando: boolean
  /** O usuário logado, ou null se ninguém entrou. */
  sessao: Sessao | null
}

export function useSessao(): EstadoDaSessao {
  const [estado, setEstado] = useState<EstadoDaSessao>({ carregando: true, sessao: null })

  /**
   * `useEffect` roda DEPOIS de o componente aparecer, e a função que ele
   * devolve roda na "desmontagem" (cleanup). O `[]` no fim diz "só uma vez,
   * na montagem": a inscrição não depende de nenhuma prop.
   * `observarSessao` já devolve a função de cancelar, então a repassamos.
   * Docs: https://react.dev/reference/react/useEffect
   */
  useEffect(() => observarSessao((sessao) => setEstado({ carregando: false, sessao })), [])

  return estado
}
