/**
 * donoDoAparelho.ts — De quem são os dados deste aparelho? (Fase 6.4)
 * ===================================================================
 * O banco do aparelho (IndexedDB) é UM por navegador, e não um por conta.
 * Sem cuidado, num aparelho compartilhado (o tablet da cozinha), os dados de
 * quem saiu seriam enviados para a conta de quem entrou depois: a
 * sincronização veria "receitas neste aparelho que a nuvem não tem" e as
 * enviaria.
 *
 * Por isso o aparelho guarda o DONO dos dados (o userId da conta que os
 * sincronizou por último). Quando alguém entra, esta regra decide:
 *
 *   seguir     a conta que entrou já é a dona: sincroniza normalmente.
 *   adotar     o aparelho não tem dono (ninguém entrou aqui antes) ou está
 *              vazio: a conta que entrou vira a dona e sincroniza. É o caso
 *              de quem usou o app sem conta e decide entrar: os dados dele
 *              sobem para a nuvem, sem perguntas.
 *   perguntar  o aparelho tem dados de OUTRA conta: a sincronização para, e
 *              a tela pergunta se é para substituí-los ou juntá-los.
 *
 * Analogia com hardware: é a TAG de dono de uma linha de cache. Sem ela,
 * quando outro processo assume o cache, as linhas do anterior parecem dele.
 */

export type DecisaoSobreODono = 'seguir' | 'adotar' | 'perguntar'

/**
 * @param donoAtual       o userId guardado no aparelho (undefined = sem dono)
 * @param quemEntrou      o userId da conta que acabou de entrar
 * @param aparelhoTemDados se há algum ingrediente, item, receita ou lápide
 */
export function decidirSobreODono(
  donoAtual: string | undefined,
  quemEntrou: string,
  aparelhoTemDados: boolean,
): DecisaoSobreODono {
  if (donoAtual === quemEntrou) return 'seguir'
  // Sem dono, ou com dono mas sem nada guardado: não há o que misturar.
  if (donoAtual === undefined || !aparelhoTemDados) return 'adotar'
  return 'perguntar'
}
