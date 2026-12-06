/**
 * sugestoes.ts — O algoritmo de sugestão de receitas
 * ===================================================
 * É o coração do app: dado o que o usuário TEM (a despensa) e as receitas
 * que ele CONHECE, responder "o que dá para cozinhar?".
 *
 * Como toda regra de negócio, é uma FUNÇÃO PURA: recebe listas, devolve
 * listas. Não lê o banco nem o relógio. Até a data de hoje entra como
 * parâmetro. Isso torna o algoritmo totalmente testável com vetores fixos
 * (como estimular um bloco combinacional num testbench, sem clock real).
 *
 * Passos (os mesmos do planejamento, em AGENTS.md):
 *   1. Para cada receita, separar os ingredientes OBRIGATÓRIOS: ignoramos
 *      os opcionais e os básicos (sal, água... considerados sempre à mão).
 *   2. Cobertura = obrigatórios que o usuário tem ÷ total de obrigatórios.
 *   3. Agrupar:
 *        - "Dá para fazer agora": não falta nenhum (cobertura 100%);
 *        - "Falta pouco": faltam 1 ou 2 (e dizemos quais).
 *      O resto (falta 3 ou mais) não aparece.
 *   4. Ordenar cada grupo por:
 *        a) quantos ingredientes perto do vencimento a receita usa (mais
 *           primeiro: é melhor cozinhar o que vai estragar);
 *        b) cobertura (maior primeiro);
 *        c) tempo de preparo (menor primeiro; sem tempo informado vai pro fim);
 *        d) nome, em ordem alfabética (desempate, para a ordem ser estável).
 *
 * Fluxo:
 *   despensa (ItemDespensa[]) + receitas ─► sugerirReceitas() ─► { agora, faltaPouco }
 */
import type { Id, Ingrediente, IngredienteReceita, ItemDespensa, Receita } from './tipos'

// ---------------------------------------------------------------------------
// Parâmetros do algoritmo (dados, separados da lógica)
// ---------------------------------------------------------------------------

/** Até quantos ingredientes podem faltar para a receita entrar em "Falta pouco". */
export const MAXIMO_FALTANDO = 2

/**
 * Um item "vence em breve" se a validade cai entre hoje e hoje + este número
 * de dias. Itens já vencidos NÃO contam: não queremos incentivar o uso de
 * comida estragada.
 */
export const DIAS_PERTO_DO_VENCIMENTO = 3

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

/**
 * Uma receita com os seus ingredientes, do jeito que o algoritmo precisa.
 *
 * Repare: este tipo tem EXATAMENTE o mesmo formato de `ReceitaCompleta`, que
 * fica em db/receitas.ts. Por que não importar de lá? Porque o `domain/`
 * nunca depende do `db/` (a dependência é só no sentido contrário).
 *
 * E funciona sem conversão nenhuma, graças à TIPAGEM ESTRUTURAL do
 * TypeScript: dois tipos com os mesmos campos são compatíveis, não importa o
 * nome. A tela passa uma `ReceitaCompleta` onde se espera uma
 * `ReceitaParaSugestao`, e o compilador aceita porque os "formatos batem".
 * Analogia: duas interfaces de barramento com os mesmos sinais, de mesmas
 * larguras, podem ser ligadas uma na outra, mesmo declaradas em pacotes
 * diferentes.
 * Docs: https://www.typescriptlang.org/docs/handbook/type-compatibility.html
 */
export type ReceitaParaSugestao = {
  receita: Receita
  ingredientes: { ingrediente: Ingrediente; uso: IngredienteReceita }[]
}

/** Uma receita sugerida, com o "diagnóstico" de por que ela foi sugerida. */
export type Sugestao = {
  receita: ReceitaParaSugestao
  /** Quantos ingredientes obrigatórios a receita tem (sem opcionais e básicos). */
  obrigatorios: number
  /** Os ingredientes obrigatórios que o usuário NÃO tem (vazio = dá para fazer). */
  faltando: Ingrediente[]
  /** De 0 a 1. Receita sem nenhum obrigatório tem cobertura 1 (nada falta). */
  cobertura: number
  /** Ingredientes da receita que estão na despensa e vencem em breve. */
  vencendo: Ingrediente[]
}

/** O resultado do algoritmo: os dois grupos, já ordenados. */
export type Sugestoes = {
  /** Dá para fazer agora: não falta nada. */
  agora: Sugestao[]
  /** Falta pouco: faltam de 1 a MAXIMO_FALTANDO ingredientes. */
  faltaPouco: Sugestao[]
}

// ---------------------------------------------------------------------------
// Datas (texto ISO "AAAA-MM-DD")
// ---------------------------------------------------------------------------

/**
 * Converte um `Date` (um instante) na data ISO do DIA, no fuso do aparelho.
 * Ex.: 6 de dezembro de 2026, 23h em Brasília → "2026-12-06".
 *
 * Por que não `data.toISOString().slice(0, 10)`? Porque `toISOString` usa o
 * fuso UTC: às 23h em Brasília (UTC-3) já é o dia seguinte em UTC, e o app
 * acharia que "hoje" é amanhã. Usamos os getters LOCAIS (getFullYear...).
 * `padStart(2, '0')` completa com zero à esquerda: 5 → "05".
 * Docs:
 *   Date:     https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Date
 *   padStart: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/String/padStart
 */
export function paraDataISO(data: Date): string {
  const ano = data.getFullYear()
  // getMonth() conta de 0 (janeiro) a 11 (dezembro). Pegadinha clássica!
  const mes = String(data.getMonth() + 1).padStart(2, '0')
  const dia = String(data.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${dia}`
}

/**
 * Soma dias a uma data ISO: somarDias("2026-12-30", 3) → "2027-01-02".
 *
 * Fazemos a conta em UTC (`Date.UTC`), onde todo dia tem exatamente 24 h. No
 * fuso local, o dia em que começa ou termina o horário de verão tem 23 ou
 * 25 h, e somar "N × 24 h" poderia cair no dia errado. O `Date` cuida sozinho
 * da virada de mês e de ano (dia 33 de dezembro = 2 de janeiro).
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Date/UTC
 */
export function somarDias(dataISO: string, dias: number): string {
  const [ano, mes, dia] = dataISO.split('-').map(Number)
  const resultado = new Date(Date.UTC(ano, mes - 1, dia + dias))
  // Aqui `toISOString` é o certo: a data foi construída em UTC.
  return resultado.toISOString().slice(0, 10)
}

/**
 * Diz se uma validade está "perto": entre hoje e hoje + DIAS_PERTO_DO_VENCIMENTO.
 * Comparamos TEXTOS: no formato ISO, a ordem alfabética é a ordem das datas
 * ("2026-12-06" < "2026-12-09"). Foi por isso que escolhemos guardar a
 * validade assim (veja o comentário em tipos.ts).
 */
export function venceEmBreve(validade: string | undefined, hoje: string): boolean {
  if (validade === undefined) return false
  return validade >= hoje && validade <= somarDias(hoje, DIAS_PERTO_DO_VENCIMENTO)
}

// ---------------------------------------------------------------------------
// O algoritmo
// ---------------------------------------------------------------------------

/**
 * Analisa UMA receita contra a despensa.
 *
 * `despensa` é um Map "ingredienteId → item": responde "tenho isto?" com um
 * `has(id)` rápido, em vez de procurar na lista inteira a cada ingrediente.
 */
export function analisarReceita(
  receita: ReceitaParaSugestao,
  despensa: ReadonlyMap<Id, ItemDespensa>,
  hoje: string,
): Sugestao {
  // Passo 1: só os obrigatórios. `!uso.opcional` também cobre `undefined`
  // (campo ausente = não é opcional).
  const obrigatorios = receita.ingredientes.filter(
    ({ ingrediente, uso }) => !uso.opcional && !ingrediente.basico,
  )

  const faltando = obrigatorios
    .filter(({ ingrediente }) => !despensa.has(ingrediente.id))
    .map(({ ingrediente }) => ingrediente)

  // Passo 2: cobertura. Atenção à divisão por zero! Uma receita só com
  // básicos e opcionais tem 0 obrigatórios; 0/0 daria NaN ("Not a Number").
  // Nesse caso nada falta, então a cobertura é 100%.
  const cobertura =
    obrigatorios.length === 0 ? 1 : (obrigatorios.length - faltando.length) / obrigatorios.length

  // Ingredientes perto do vencimento: olhamos TODOS os da receita que estão
  // na despensa (até os opcionais: usar a salsinha que vai murchar é bom).
  const vencendo = receita.ingredientes
    .filter(({ ingrediente }) => venceEmBreve(despensa.get(ingrediente.id)?.validade, hoje))
    .map(({ ingrediente }) => ingrediente)

  return { receita, obrigatorios: obrigatorios.length, faltando, cobertura, vencendo }
}

/**
 * Função de comparação para `sort` (passo 4). Devolve um número:
 *   negativo → `a` vem antes; positivo → `b` vem antes; zero → empate.
 * Cada critério só é consultado se o anterior empatou.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Array/sort
 */
export function compararSugestoes(a: Sugestao, b: Sugestao): number {
  // a) Mais ingredientes vencendo primeiro (b - a = ordem decrescente).
  if (a.vencendo.length !== b.vencendo.length) return b.vencendo.length - a.vencendo.length

  // b) Maior cobertura primeiro.
  if (a.cobertura !== b.cobertura) return b.cobertura - a.cobertura

  // c) Menor tempo primeiro. Sem tempo informado = `Infinity` (vai para o fim).
  const tempoA = a.receita.receita.tempo ?? Infinity
  const tempoB = b.receita.receita.tempo ?? Infinity
  // Comparamos com `<`/`>` em vez de subtrair: Infinity - Infinity dá NaN.
  if (tempoA < tempoB) return -1
  if (tempoA > tempoB) return 1

  // d) Desempate pelo nome, em ordem alfabética do português.
  return a.receita.receita.nome.localeCompare(b.receita.receita.nome, 'pt-BR', {
    sensitivity: 'base',
  })
}

/**
 * Sugere receitas a partir da despensa.
 *
 * @param despensa  os itens que o usuário tem
 * @param receitas  todas as receitas cadastradas, com seus ingredientes
 * @param hoje      a data de hoje, "AAAA-MM-DD" (parâmetro para a função
 *                  continuar pura; a tela passa `paraDataISO(new Date())`)
 */
export function sugerirReceitas(
  despensa: readonly ItemDespensa[],
  receitas: readonly ReceitaParaSugestao[],
  hoje: string,
): Sugestoes {
  // Monta o Map id → item uma vez só, e não uma vez por receita.
  const porIngrediente = new Map(despensa.map((item) => [item.ingredienteId, item] as const))

  const analisadas = receitas.map((receita) => analisarReceita(receita, porIngrediente, hoje))

  // Passo 3: agrupar. Passo 4: ordenar cada grupo.
  // (`filter` cria uma lista nova, então o `sort`, que altera a lista no
  // lugar, não mexe em nada que veio de fora.)
  const agora = analisadas.filter((s) => s.faltando.length === 0).sort(compararSugestoes)
  const faltaPouco = analisadas
    .filter((s) => s.faltando.length >= 1 && s.faltando.length <= MAXIMO_FALTANDO)
    .sort(compararSugestoes)

  return { agora, faltaPouco }
}
