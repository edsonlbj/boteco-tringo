/**
 * ingredientes.ts — Regras de negócio sobre ingredientes
 * =======================================================
 * `normalizacao.ts` cuida do TEXTO (acentos, plural). Este arquivo cuida do
 * CONHECIMENTO sobre ingredientes:
 *   - sinônimos regionais ("aipim" = "macaxeira" = "mandioca");
 *   - ingredientes básicos, considerados sempre disponíveis (sal, água...);
 *   - como criar um Ingrediente novo e como achar um já existente.
 *
 * Tudo continua sendo função pura: nada de banco ou React aqui. O banco
 * (src/db/) USA estas funções, e não o contrário.
 */
import { normalizarNome } from './normalizacao'
import type { Ingrediente } from './tipos'
// ↑ `import type` importa SÓ o tipo (some no JavaScript final). O tsconfig
//   do projeto (`verbatimModuleSyntax`) exige deixar isso explícito.
//   Docs: https://www.typescriptlang.org/docs/handbook/modules/reference.html#type-only-imports-and-exports

/**
 * Grupos de sinônimos. O PRIMEIRO nome de cada grupo é o "canônico": é nele
 * que os outros se transformam. Podem ser escritos de forma natural (com
 * acento, hífen, maiúsculas), porque são normalizados abaixo.
 *
 * Para acrescentar sinônimos, basta editar esta lista (dados), sem mexer
 * nas funções (lógica).
 */
const GRUPOS_DE_SINONIMOS: string[][] = [
  ['mandioca', 'aipim', 'macaxeira'],
  ['abóbora', 'jerimum'],
  ['tangerina', 'mexerica', 'bergamota', 'poncã'],
  ['mandioquinha', 'batata-baroa', 'batata-salsa'],
  ['salsinha', 'salsa'],
  ['pimenta-do-reino', 'pimenta preta'],
]

/**
 * Ingredientes que quase toda cozinha tem. Eles não contam como "faltando"
 * na hora de sugerir receitas.
 */
const NOMES_BASICOS = ['sal', 'água', 'óleo', 'açúcar']

/**
 * Tabela "nome normalizado → nome canônico normalizado", montada UMA vez,
 * quando o módulo é carregado. Ex.: "aipim" → "mandioca".
 *
 * `Map` é um dicionário chave → valor com busca rápida.
 * `flatMap` transforma cada grupo em vários pares e "achata" tudo numa lista só.
 * Docs:
 *   Map:     https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Map
 *   flatMap: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Array/flatMap
 */
const CANONICO_DE = new Map<string, string>(
  GRUPOS_DE_SINONIMOS.flatMap((grupo) => {
    const normalizados = grupo.map(normalizarNome)
    const canonico = normalizados[0]
    return normalizados.map((nome) => [nome, canonico] as const)
  }),
)

const BASICOS = new Set(NOMES_BASICOS.map(normalizarNome))

/**
 * A "chave" de um ingrediente: o nome normalizado e com o sinônimo resolvido.
 * Duas formas de escrever o mesmo ingrediente têm a mesma chave:
 *   chaveDoIngrediente('Aipins')    === 'mandioca'
 *   chaveDoIngrediente('Macaxeira') === 'mandioca'
 *
 * O operador `??` ("coalescência nula") devolve o lado direito quando o
 * esquerdo é `undefined`, ou seja, quando o nome não tem sinônimo cadastrado.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Operators/Nullish_coalescing
 */
export function chaveDoIngrediente(nome: string): string {
  const normalizado = normalizarNome(nome)
  return CANONICO_DE.get(normalizado) ?? normalizado
}

/** Os outros nomes conhecidos de um ingrediente, a partir da sua chave. */
export function sinonimosConhecidos(chave: string): string[] {
  return [...CANONICO_DE]
    .filter(([nome, canonico]) => canonico === chave && nome !== chave)
    .map(([nome]) => nome)
}

/** Diz se o ingrediente (pela chave) é básico, ou seja, sempre disponível. */
export function ehBasico(chave: string): boolean {
  return BASICOS.has(chave)
}

/**
 * Monta um Ingrediente novo a partir do nome digitado, ainda sem `id` e sem
 * `atualizadoEm` (quem os preenche é o db/, no momento de gravar).
 *
 * `Omit<Ingrediente, 'id' | 'atualizadoEm'>` é um "tipo utilitário": o tipo
 * Ingrediente sem esses dois campos.
 * Docs: https://www.typescriptlang.org/docs/handbook/utility-types.html#omittype-keys
 *
 * Lança um erro se o nome não tiver nenhuma letra ou número: um ingrediente
 * sem nome seria um bug, e é melhor falhar alto e cedo (como uma assertion
 * imediata) do que gravar lixo no banco.
 */
export function novoIngrediente(nome: string): Omit<Ingrediente, 'id' | 'atualizadoEm'> {
  const chave = chaveDoIngrediente(nome)
  if (chave === '') {
    throw new Error(`Nome de ingrediente inválido: "${nome}"`)
  }
  return {
    nome: nome.trim(),
    nomeNormalizado: chave,
    sinonimos: sinonimosConhecidos(chave),
    basico: ehBasico(chave),
  }
}

/**
 * Procura, numa lista, o ingrediente que corresponde ao nome digitado,
 * comparando chaves (nunca o texto cru). Também aceita os sinônimos
 * guardados no próprio ingrediente. Devolve `undefined` se não achar.
 *
 * Docs de `find`: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Array/find
 */
export function encontrarIngrediente(
  lista: readonly Ingrediente[],
  nome: string,
): Ingrediente | undefined {
  const chave = chaveDoIngrediente(nome)
  return lista.find(
    (ingrediente) =>
      ingrediente.nomeNormalizado === chave || ingrediente.sinonimos.includes(chave),
  )
}
