/**
 * validade.ts — Datas e validade dos itens da geladeira
 * ======================================================
 * As datas do app são TEXTOS no formato ISO "AAAA-MM-DD" (veja o comentário
 * de `ItemDespensa.validade` em tipos.ts). Aqui ficam as funções puras que
 * fazem contas com elas e que decidem como mostrar uma validade
 * ("vence hoje", "venceu ontem"...).
 *
 * Na Fase 4, `paraDataISO`, `somarDias` e `venceEmBreve` moravam em
 * sugestoes.ts, porque só o algoritmo de sugestão as usava. Na Fase 5 a tela
 * da geladeira também passou a precisar delas, e elas vieram para cá. Mesma
 * regra do componente Aviso: na segunda vez que algo é usado, ele ganha um
 * lugar próprio. Analogia: um pacote de funções utilitárias (um `package`
 * em SystemVerilog) importado por vários módulos.
 *
 * Como tudo em `domain/`, NENHUMA função aqui lê o relógio: "hoje" sempre
 * entra como parâmetro, para os testes poderem fixar a data.
 *
 * Docs:
 *   Date: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Date
 */

/**
 * Um item "vence em breve" se a validade cai entre hoje e hoje + este número
 * de dias. Itens já vencidos NÃO contam como "em breve": não queremos
 * incentivar o uso de comida estragada (eles têm a situação 'vencido').
 */
export const DIAS_PERTO_DO_VENCIMENTO = 3

// ---------------------------------------------------------------------------
// Contas com datas ISO
// ---------------------------------------------------------------------------

/**
 * Converte um `Date` (um instante) na data ISO do DIA, no fuso do aparelho.
 * Ex.: 6 de dezembro de 2026, 23h em Brasília → "2026-12-06".
 *
 * Por que não `data.toISOString().slice(0, 10)`? Porque `toISOString` usa o
 * fuso UTC: às 23h em Brasília (UTC-3) já é o dia seguinte em UTC, e o app
 * acharia que "hoje" é amanhã. Usamos os getters LOCAIS (getFullYear...).
 * `padStart(2, '0')` completa com zero à esquerda: 5 → "05".
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/String/padStart
 */
export function paraDataISO(data: Date): string {
  const ano = data.getFullYear()
  // getMonth() conta de 0 (janeiro) a 11 (dezembro). Pegadinha clássica!
  const mes = String(data.getMonth() + 1).padStart(2, '0')
  const dia = String(data.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${dia}`
}

/**
 * Converte "AAAA-MM-DD" num instante à meia-noite UTC daquele dia.
 *
 * Fazemos as contas em UTC (`Date.UTC`), onde todo dia tem exatamente 24 h.
 * No fuso local, o dia em que começa ou termina o horário de verão tem 23 ou
 * 25 h, e contas de "N × 24 h" poderiam cair no dia errado.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Date/UTC
 */
function meiaNoiteUTC(dataISO: string): number {
  const [ano, mes, dia] = dataISO.split('-').map(Number)
  return Date.UTC(ano, mes - 1, dia)
}

/** Quantos milissegundos tem um dia (24 h × 60 min × 60 s × 1000 ms). */
const MS_POR_DIA = 24 * 60 * 60 * 1000

/**
 * Soma dias a uma data ISO: somarDias("2026-12-30", 3) → "2027-01-02".
 * O `Date` cuida sozinho da virada de mês e de ano.
 */
export function somarDias(dataISO: string, dias: number): string {
  const resultado = new Date(meiaNoiteUTC(dataISO) + dias * MS_POR_DIA)
  // Aqui `toISOString` é o certo: o instante foi construído em UTC.
  return resultado.toISOString().slice(0, 10)
}

/**
 * Quantos dias vão de `de` até `ate`. Negativo se `ate` vier antes.
 * diasEntre("2026-12-06", "2026-12-09") → 3; ("2026-12-06", "2026-12-05") → -1.
 *
 * `Math.round` é só uma proteção: como as duas datas estão à meia-noite UTC,
 * a diferença já é um múltiplo exato de um dia.
 */
export function diasEntre(de: string, ate: string): number {
  return Math.round((meiaNoiteUTC(ate) - meiaNoiteUTC(de)) / MS_POR_DIA)
}

/**
 * Diz se uma validade está "perto": entre hoje e hoje + DIAS_PERTO_DO_VENCIMENTO.
 * Comparamos TEXTOS: no formato ISO, a ordem alfabética é a ordem das datas
 * ("2026-12-06" < "2026-12-09"). Foi por isso que escolhemos guardar a
 * validade assim.
 */
export function venceEmBreve(validade: string | undefined, hoje: string): boolean {
  if (validade === undefined) return false
  return validade >= hoje && validade <= somarDias(hoje, DIAS_PERTO_DO_VENCIMENTO)
}

/**
 * Formata "2026-12-25" como "25/12/2026", o jeito brasileiro.
 * Montamos o texto à mão (em vez de usar `toLocaleDateString`) para não ter
 * que passar por um `Date`, com o risco de fuso que isso traz.
 */
export function formatarData(dataISO: string): string {
  const [ano, mes, dia] = dataISO.split('-')
  return `${dia}/${mes}/${ano}`
}

// ---------------------------------------------------------------------------
// Situação de uma validade (para a tela da geladeira)
// ---------------------------------------------------------------------------

/**
 * As três situações possíveis de um item COM validade. Um "union" de textos
 * fixos: o TypeScript só aceita um destes três valores, e reclama de um erro
 * de digitação como 'vencida'. Analogia: um `enum` de estados de uma FSM.
 * Docs: https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#literal-types
 */
export type SituacaoValidade = 'vencido' | 'vence-em-breve' | 'ok'

/** O "diagnóstico" de uma validade, pronto para a tela desenhar. */
export type EstadoValidade = {
  situacao: SituacaoValidade
  /** Dias até vencer (0 = hoje; negativo = já venceu). */
  dias: number
  /** Frase curta para o usuário: "vence amanhã", "venceu há 2 dias"... */
  texto: string
}

/**
 * Analisa a validade de um item em relação a hoje.
 * Devolve `undefined` se o item não tem validade (nada a mostrar).
 *
 *   dias < 0                 → 'vencido'         ("venceu ontem", "venceu há 3 dias")
 *   0 ≤ dias ≤ PERTO (3)     → 'vence-em-breve'  ("vence hoje", "vence amanhã", "vence em 2 dias")
 *   dias > PERTO             → 'ok'              ("vence em 25/12/2026")
 *
 * A faixa 'vence-em-breve' é exatamente a mesma de `venceEmBreve` (usada nas
 * sugestões): os testes conferem que as duas concordam.
 */
export function estadoDaValidade(
  validade: string | undefined,
  hoje: string,
): EstadoValidade | undefined {
  if (validade === undefined) return undefined

  const dias = diasEntre(hoje, validade)

  if (dias < 0) {
    const texto = dias === -1 ? 'venceu ontem' : `venceu há ${-dias} dias`
    return { situacao: 'vencido', dias, texto }
  }
  if (dias <= DIAS_PERTO_DO_VENCIMENTO) {
    const texto = dias === 0 ? 'vence hoje' : dias === 1 ? 'vence amanhã' : `vence em ${dias} dias`
    return { situacao: 'vence-em-breve', dias, texto }
  }
  return { situacao: 'ok', dias, texto: `vence em ${formatarData(validade)}` }
}
