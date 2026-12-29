/**
 * db/donoDoAparelho.ts — Ler e gravar o dono dos dados deste aparelho (Fase 6.4)
 * ==============================================================================
 * A regra (quando adotar, quando perguntar) está em
 * domain/donoDoAparelho.ts. Aqui ficam só as leituras e gravações no banco.
 */
import { db } from './db'

/** O userId da conta dona dos dados, ou `undefined` se ninguém entrou aqui ainda. */
export async function lerDono(): Promise<string | undefined> {
  return (await db.metadados.get('donoDosDados'))?.valor
}

export async function definirDono(userId: string): Promise<void> {
  await db.metadados.put({ chave: 'donoDosDados', valor: userId })
}

/** Há algum dado do usuário neste aparelho? (Ingredientes, itens, receitas ou lápides.) */
export async function aparelhoTemDados(): Promise<boolean> {
  const contagens = await Promise.all([
    db.ingredientes.count(),
    db.despensa.count(),
    db.receitas.count(),
    db.exclusoes.count(),
  ])
  return contagens.some((quantidade) => quantidade > 0)
}

/**
 * "Usar só os meus dados": apaga os dados deste aparelho e passa o dono
 * para `userId`, numa transação só. A sincronização seguinte baixa os dados
 * da conta.
 *
 * NÃO deixa lápides, de propósito: as lápides diriam à nuvem "apague isto",
 * e o que estamos fazendo é só esvaziar ESTE aparelho. Os dados da outra
 * conta, se ela já os tinha sincronizado, continuam a salvo na nuvem dela.
 */
export async function substituirDadosPelosDe(userId: string): Promise<void> {
  const tabelas = [
    db.ingredientes,
    db.despensa,
    db.receitas,
    db.ingredientesReceita,
    db.exclusoes,
    db.metadados,
  ]
  await db.transaction('rw', tabelas, async () => {
    await Promise.all(tabelas.map((tabela) => tabela.clear()))
    await definirDono(userId)
  })
}
