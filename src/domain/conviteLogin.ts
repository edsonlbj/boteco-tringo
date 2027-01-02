/**
 * conviteLogin.ts — Quando convidar o usuário a entrar na conta
 * ==============================================================
 * O login é opcional, mas quem não entra tem os dados num lugar só: este
 * aparelho. O app então CONVIDA a entrar, sem obrigar. A regra mora aqui,
 * como função pura, para a tela só desenhar e os testes cobrirem cada
 * condição sem relógio, rede nem banco.
 */

/**
 * A partir de quantos registros (itens da geladeira + receitas) o convite
 * aparece. Antes disso a pessoa está só experimentando, e ainda não há muito
 * a perder.
 */
export const MINIMO_DE_REGISTROS = 5

/** Depois de "Agora não", quantos dias esperar para convidar de novo. */
export const DIAS_DE_PAUSA = 30

const MS_POR_DIA = 24 * 60 * 60 * 1000

export type SituacaoDoConvite = {
  /** Itens da geladeira + receitas guardados neste aparelho. */
  registros: number
  /** Sem internet não dá para entrar: convidar só frustraria. */
  online: boolean
  /** Quando o usuário tocou em "Agora não" (ISO), se já tocou. */
  dispensadoEm: string | undefined
  /** O instante atual (ISO), como parâmetro para a função ser pura. */
  agora: string
}

/** `true` se é hora de mostrar o convite (para quem está sem conta). */
export function deveConvidar(situacao: SituacaoDoConvite): boolean {
  const { registros, online, dispensadoEm, agora } = situacao
  if (!online || registros < MINIMO_DE_REGISTROS) return false
  if (dispensadoEm === undefined) return true
  return Date.parse(agora) - Date.parse(dispensadoEm) >= DIAS_DE_PAUSA * MS_POR_DIA
}
