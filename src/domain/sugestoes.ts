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
// As funções de data moravam aqui na Fase 4. Na Fase 5 a tela da geladeira
// também passou a precisar delas, então foram para um módulo próprio.
import { venceEmBreve } from './validade'

// ---------------------------------------------------------------------------
// Parâmetros do algoritmo (dados, separados da lógica)
// ---------------------------------------------------------------------------

/** Até quantos ingredientes podem faltar para a receita entrar em "Falta pouco". */
export const MAXIMO_FALTANDO = 2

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
  /**
   * Só nas receitas do catálogo (catalogo.ts): o que a tela mostra a mais.
   * Ausente = receita do próprio usuário.
   */
  catalogo?: { tempo?: string; porcoes?: string; aviso?: string; fonte?: string }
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
  /**
   * Ingredientes da receita (inclusive opcionais) que ESTÃO na despensa,
   * fora os básicos. São os candidatos a "acabou" quando o usuário aperta
   * "Cozinhei!" (Fase 5). Os básicos ficam de fora porque nem precisam
   * estar na geladeira: o app os considera sempre à mão.
   */
  naGeladeira: Ingrediente[]
}

/** O resultado do algoritmo: os dois grupos, já ordenados. */
export type Sugestoes = {
  /** Dá para fazer agora: não falta nada. */
  agora: Sugestao[]
  /** Falta pouco: faltam de 1 a MAXIMO_FALTANDO ingredientes. */
  faltaPouco: Sugestao[]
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

  const naGeladeira = receita.ingredientes
    .filter(({ ingrediente }) => !ingrediente.basico && despensa.has(ingrediente.id))
    .map(({ ingrediente }) => ingrediente)

  return { receita, obrigatorios: obrigatorios.length, faltando, cobertura, vencendo, naGeladeira }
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

  const analisadas = receitas
    .map((receita) => analisarReceita(receita, porIngrediente, hoje))
    // Do catálogo, só o que usa ALGO da geladeira. Sem isso, uma receita de
    // dois ingredientes ("cuscuz e queijo") estaria sempre em "Falta pouco",
    // mesmo com a geladeira vazia. As do usuário não passam por este filtro:
    // ele as cadastrou porque quer vê-las.
    .filter((s) => s.receita.catalogo === undefined || s.cobertura > 0)

  // Passo 3: agrupar. Passo 4: ordenar cada grupo.
  // (`filter` cria uma lista nova, então o `sort`, que altera a lista no
  // lugar, não mexe em nada que veio de fora.)
  const agora = analisadas.filter((s) => s.faltando.length === 0).sort(compararSugestoes)
  const faltaPouco = analisadas
    .filter((s) => s.faltando.length >= 1 && s.faltando.length <= MAXIMO_FALTANDO)
    .sort(compararSugestoes)

  return { agora, faltaPouco }
}
