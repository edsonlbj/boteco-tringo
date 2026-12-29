/**
 * sync.ts — Uma rodada de sincronização (Fase 6.4)
 * =================================================
 * Junta as três peças:
 *   - o banco do aparelho (Dexie), lido e gravado AQUI;
 *   - a nuvem, pela interface `Nuvem` (db/nuvem.ts);
 *   - a regra de mesclagem, pura (domain/sincronizacao.ts).
 *
 * Uma rodada:
 *   1. tira a FOTO do aparelho (uma transação de leitura: foto consistente);
 *   2. BAIXA a foto da nuvem;
 *   3. PLANEJA (função pura);
 *   4. ENVIA para a nuvem o que ela não tem;
 *   5. GRAVA no aparelho o que veio da nuvem, mas só se o aparelho não mudou
 *      desde a foto do passo 1.
 *
 * O passo 5 é um "compare-and-swap": a rede é lenta, e entre o passo 1 e o 5
 * o usuário pode ter posto um tomate na geladeira. Gravar o plano por cima
 * apagaria o tomate (o plano foi feito sem ele). Então, dentro da transação
 * de escrita, lemos o banco de novo; se estiver diferente da foto, não
 * gravamos nada e avisamos que é preciso outra rodada. Na outra rodada, o
 * tomate entra no plano.
 * Analogia: o par load-reserved/store-conditional (LR/SC) do RISC-V: a
 * escrita só acontece se ninguém mexeu no endereço desde a leitura.
 *
 * Quem decide QUANDO rodar é o db/sincronizador.ts. Este arquivo só faz uma
 * rodada, do começo ao fim.
 *
 * Docs: https://dexie.org/docs/Dexie/Dexie.transaction()
 */
import { agoraISO } from '../domain/ids'
import { planejarSincronizacao, type Diferenca, type Foto } from '../domain/sincronizacao'
import { db } from './db'
import type { Nuvem } from './nuvem'

/** O que aconteceu numa rodada, para a tela e os testes. */
export type ResultadoDaSincronizacao = {
  /** Quantos registros (e lápides) foram enviados para a nuvem. */
  enviados: number
  /** Quantos registros foram gravados ou apagados neste aparelho. */
  recebidos: number
  /**
   * `true` se o aparelho mudou durante a rodada e o passo 5 foi adiado: é
   * preciso rodar de novo.
   */
  precisaDeOutraRodada: boolean
}

/** As cinco tabelas que a sincronização lê e grava. */
function tabelasSincronizadas() {
  return [db.ingredientes, db.despensa, db.receitas, db.ingredientesReceita, db.exclusoes]
}

/**
 * A foto do aparelho. Deve rodar DENTRO de uma transação (quem chama abre),
 * para as cinco leituras verem o mesmo instante do banco.
 */
async function lerFoto(): Promise<Foto> {
  return {
    ingredientes: await db.ingredientes.toArray(),
    despensa: await db.despensa.toArray(),
    receitas: await db.receitas.toArray(),
    ingredientesReceita: await db.ingredientesReceita.toArray(),
    exclusoes: await db.exclusoes.toArray(),
  }
}

/** Quantas operações há numa diferença. */
function contar(d: Diferenca): number {
  return [d.ingredientes, d.despensa, d.receitas, d.ingredientesReceita].reduce(
    (total, tabela) => total + tabela.gravar.length + tabela.apagar.length,
    0,
  )
}

/**
 * Passo 5: grava a diferença no aparelho, se ele ainda for igual à `foto`.
 * Devolve `false` se o aparelho mudou (nada é gravado).
 */
async function aplicarNoAparelho(foto: Foto, d: Diferenca): Promise<boolean> {
  return db.transaction('rw', tabelasSincronizadas(), async () => {
    // Compare-and-swap: o banco ainda é igual à foto? O Dexie devolve as
    // linhas sempre na ordem da chave, então duas leituras do MESMO
    // conteúdo dão o MESMO texto JSON.
    const agora = await lerFoto()
    if (JSON.stringify(agora) !== JSON.stringify(foto)) return false

    // Apagar ANTES de gravar, pelos índices únicos (`&nomeNormalizado`,
    // `&ingredienteId`): o tomate antigo sai antes do novo entrar.
    // Aqui usamos as tabelas DIRETO, e não removerDaDespensa/excluirReceita:
    // essas criariam lápides e avisariam "mudou", e esta escrita é da
    // própria sincronização, não do usuário.
    await db.ingredientesReceita.bulkDelete(
      d.ingredientesReceita.apagar.map((l) => [l.receitaId, l.ingredienteId]),
    )
    await db.despensa.bulkDelete(d.despensa.apagar)
    await db.receitas.bulkDelete(d.receitas.apagar)
    await db.ingredientes.bulkDelete(d.ingredientes.apagar)

    await db.ingredientes.bulkPut(d.ingredientes.gravar)
    await db.receitas.bulkPut(d.receitas.gravar)
    await db.despensa.bulkPut(d.despensa.gravar)
    await db.ingredientesReceita.bulkPut(d.ingredientesReceita.gravar)

    // As lápides deste aparelho já estão na nuvem (passo 4): não precisam
    // mais ficar aqui. Se a rodada falhasse antes, elas continuariam e
    // seriam enviadas de novo na próxima (enviar duas vezes não faz mal).
    await db.exclusoes.bulkDelete(foto.exclusoes.map((l) => [l.tabela, l.id]))
    return true
  })
}

/**
 * Uma rodada completa. Lança erro (ErroDeSincronizacao, de db/nuvem.ts) se
 * a nuvem falhar; nesse caso o aparelho não é alterado.
 *
 * @param agora relógio, como parâmetro para os testes controlarem o tempo
 */
export async function sincronizar(
  nuvem: Nuvem,
  agora: () => string = agoraISO,
): Promise<ResultadoDaSincronizacao> {
  const foto = await db.transaction('r', tabelasSincronizadas(), lerFoto)
  const daNuvem = await nuvem.baixar()
  const plano = planejarSincronizacao(foto, daNuvem, agora())

  const enviados = contar(plano.paraNuvem) + plano.lapidesParaNuvem.length
  if (enviados > 0) await nuvem.enviar(plano.paraNuvem, plano.lapidesParaNuvem)

  const aplicou = await aplicarNoAparelho(foto, plano.paraLocal)
  return {
    enviados,
    recebidos: aplicou ? contar(plano.paraLocal) : 0,
    precisaDeOutraRodada: !aplicou,
  }
}
