/**
 * db/conviteLogin.ts — O que o convite de login precisa ler e gravar
 * ===================================================================
 * A regra está em domain/conviteLogin.ts. O "Agora não" fica na tabela
 * `metadados`, que NÃO é sincronizada: é uma escolha deste aparelho. Por
 * isso também não chamamos `avisarMudancaLocal()` aqui.
 */
import { deveConvidar } from '../domain/conviteLogin'
import { agoraISO } from '../domain/ids'
import { db } from './db'

/** É hora de convidar? Lê o banco, o relógio e a conexão, e aplica a regra. */
export async function conviteDeveAparecer(): Promise<boolean> {
  const [itens, receitas, dispensado] = await Promise.all([
    db.despensa.count(),
    db.receitas.count(),
    db.metadados.get('conviteDispensadoEm'),
  ])
  return deveConvidar({
    registros: itens + receitas,
    // Docs: https://developer.mozilla.org/pt-BR/docs/Web/API/Navigator/onLine
    online: navigator.onLine,
    dispensadoEm: dispensado?.valor,
    agora: agoraISO(),
  })
}

/** Registra o "Agora não". */
export async function dispensarConvite(): Promise<void> {
  await db.metadados.put({ chave: 'conviteDispensadoEm', valor: agoraISO() })
}
