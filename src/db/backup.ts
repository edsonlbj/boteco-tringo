/**
 * db/backup.ts — Exportar e importar todos os dados do banco
 * ===========================================================
 * O formato do arquivo e a validação ficam em domain/backup.ts (puro). Aqui
 * só lemos e gravamos as tabelas.
 *
 * Os dois lados usam UMA transação sobre as QUATRO tabelas:
 *   - exportar: a leitura é uma "foto" consistente; ninguém grava no meio;
 *   - importar: apagar tudo e gravar o backup é atômico. Se a gravação
 *     falhar no meio, a transação é desfeita e os dados ANTIGOS continuam lá
 *     (o usuário nunca fica com o banco vazio ou pela metade).
 * Analogia: um snapshot/restore de todos os registradores de uma vez, com o
 * clock parado.
 *
 * Docs: https://dexie.org/docs/Dexie/Dexie.transaction()
 */
import type { Backup, DadosDoBackup } from '../domain/backup'
import { db } from './db'
import { avisarMudancaLocal } from './mudancas'

/** As quatro tabelas, na ordem em que aparecem no backup. */
function todasAsTabelas() {
  return [db.ingredientes, db.despensa, db.receitas, db.ingredientesReceita]
}

/** Lê todas as tabelas do banco. */
export async function exportarDados(): Promise<DadosDoBackup> {
  return db.transaction('r', todasAsTabelas(), async () => ({
    ingredientes: await db.ingredientes.toArray(),
    despensa: await db.despensa.toArray(),
    receitas: await db.receitas.toArray(),
    ingredientesReceita: await db.ingredientesReceita.toArray(),
  }))
}

/**
 * SUBSTITUI todos os dados do banco pelos do backup (já validado por
 * `validarBackup`).
 *
 * Por que substituir em vez de juntar (merge)? Juntar exigiria decidir o que
 * fazer quando a mesma receita existe nos dois lados, renumerar ids,
 * reapontar referências... Substituir é simples e previsível: "o app fica
 * igualzinho a quando o backup foi feito". A tela avisa o usuário antes.
 *
 * Os registros são gravados COM os ids do arquivo; isso mantém as
 * referências entre as tabelas (ingredienteId, receitaId) apontando para os
 * registros certos. Backups da versão 1 (ids numéricos) já chegam aqui
 * convertidos para UUID pelo `validarBackup`.
 *
 * Com a sincronização (Fase 6.4): a importação substitui os dados DESTE
 * aparelho, mas não deixa lápides. Se você estiver com a conta conectada, a
 * próxima sincronização JUNTA o backup com o que está na nuvem (vence a
 * versão mais nova de cada registro); nada da nuvem é apagado por importar.
 */
export async function importarBackup({ dados }: Backup): Promise<void> {
  await db.transaction('rw', todasAsTabelas(), async () => {
    await Promise.all(todasAsTabelas().map((tabela) => tabela.clear()))
    await db.ingredientes.bulkAdd(dados.ingredientes)
    await db.despensa.bulkAdd(dados.despensa)
    await db.receitas.bulkAdd(dados.receitas)
    await db.ingredientesReceita.bulkAdd(dados.ingredientesReceita)
  })
  avisarMudancaLocal()
}
