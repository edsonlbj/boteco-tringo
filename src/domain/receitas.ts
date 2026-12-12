/**
 * receitas.ts — Regras de negócio do cadastro de receitas
 * ========================================================
 * O formulário de receita entrega TEXTO: tudo o que o usuário digita num
 * <input> chega como string, inclusive números ("2", "1,5", "1/2"). Este
 * arquivo transforma esses textos numa receita válida, ou numa lista de
 * erros explicando o que corrigir.
 *
 * Por que isso fica em `domain/` e não no componente do formulário?
 *   - São regras do NEGÓCIO ("porções é um número inteiro ≥ 1", "o mesmo
 *     ingrediente não pode aparecer duas vezes"), não regras de tela.
 *   - Funções puras são testáveis sem desenhar tela nenhuma: entra texto,
 *     sai resultado. Analogia: testar um bloco combinacional isolado, com
 *     vetores de entrada e saída esperada, antes de integrá-lo no SoC.
 *
 * Fluxo:
 *   CamposReceita (textos do formulário)
 *     └─► validarReceita()
 *           ├─► { ok: true,  receita: RascunhoReceita }   → vai para o banco
 *           └─► { ok: false, erros: string[] }            → volta para a tela
 */
import { chaveDoIngrediente } from './ingredientes'
import type { Receita } from './tipos'

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

/**
 * Uma linha de ingrediente do formulário, do jeito que foi digitada.
 * Tudo texto, exceto `opcional`, que vem de uma caixa de seleção (checkbox).
 */
export type CamposIngrediente = {
  nome: string
  quantidade: string
  unidade: string
  opcional: boolean
}

/** Todos os campos do formulário de receita, do jeito que foram digitados. */
export type CamposReceita = {
  nome: string
  porcoes: string
  /** Tempo de preparo em minutos (texto; pode ficar vazio). */
  tempo: string
  /** Etiquetas separadas por vírgula: "doce, rápida". */
  tags: string
  modoPreparo: string
  ingredientes: CamposIngrediente[]
}

/** Um ingrediente da receita já validado, identificado pelo NOME digitado. */
export type IngredienteDoRascunho = {
  nome: string
  quantidade?: number
  unidade?: string
  opcional: boolean
}

/**
 * Uma receita validada, pronta para ser gravada.
 *
 * `Omit<Receita, 'id' | 'atualizadoEm'>`: todos os campos de Receita, menos
 * o `id` e o `atualizadoEm` (quem os preenche é o db/, ao gravar). O `&`
 * ("interseção") junta esse tipo com mais um campo: a lista de ingredientes,
 * que no banco fica numa tabela separada.
 * Docs: https://www.typescriptlang.org/docs/handbook/2/objects.html#intersection-types
 */
export type RascunhoReceita = Omit<Receita, 'id' | 'atualizadoEm'> & {
  ingredientes: IngredienteDoRascunho[]
}

/**
 * Resultado da validação: OU deu certo (e temos a receita), OU deu errado (e
 * temos os erros). Nunca os dois.
 *
 * Isto é uma "união discriminada": o campo `ok` (true/false) diz qual das
 * duas formas o objeto tem. Depois de um `if (resultado.ok)`, o TypeScript
 * SABE que `resultado.receita` existe; no `else`, sabe que existe `erros`.
 * Tentar ler `resultado.receita` sem checar `ok` é erro de compilação.
 * Analogia: um barramento com bit de `valid`; o payload só tem significado
 * quando o bit diz que tem, e aqui o "elaborador" garante isso.
 * Docs: https://www.typescriptlang.org/docs/handbook/2/narrowing.html#discriminated-unions
 */
export type ResultadoValidacao =
  | { ok: true; receita: RascunhoReceita }
  | { ok: false; erros: string[] }

// ---------------------------------------------------------------------------
// Números digitados pelo usuário
// ---------------------------------------------------------------------------

/**
 * Resultado da leitura de um número digitado:
 *   - um `number`, se deu para entender;
 *   - 'vazio', se o campo ficou em branco (campo opcional não preenchido);
 *   - 'invalido', se tem algo escrito, mas não é um número ("abc").
 * Separar "vazio" de "inválido" importa: tempo vazio é permitido; "abc" não.
 */
export type NumeroLido = number | 'vazio' | 'invalido'

/**
 * Lê um número escrito do jeito brasileiro: aceita vírgula decimal ("1,5")
 * e também ponto ("1.5"), além de frações simples ("1/2").
 *
 * Por que não usar só `Number(texto)`? Porque `Number('1,5')` dá `NaN`
 * ("Not a Number"): o JavaScript só entende ponto como separador decimal.
 * E `Number('')` dá `0` (!), o que transformaria um campo vazio em zero.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Number
 */
export function lerNumero(texto: string): NumeroLido {
  const limpo = texto.trim().replace(',', '.')
  if (limpo === '') return 'vazio'

  // Fração "a/b". A expressão regular confere o formato inteiro do texto:
  //   ^ e $   → início e fim (nada antes nem depois)
  //   (\d+)   → um ou mais dígitos, "capturados" para usarmos depois
  //   \s*     → espaços opcionais em volta da barra
  // Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Guide/Regular_expressions
  const fracao = limpo.match(/^(\d+)\s*\/\s*(\d+)$/)
  if (fracao) {
    const numerador = Number(fracao[1])
    const denominador = Number(fracao[2])
    return denominador === 0 ? 'invalido' : numerador / denominador
  }

  // Só dígitos, com no máximo um ponto decimal. Recusamos coisas que o
  // `Number` aceitaria mas que não fazem sentido aqui: "1e3", "0x10", "-2".
  if (!/^\d+(\.\d+)?$/.test(limpo) && !/^\.\d+$/.test(limpo)) return 'invalido'

  return Number(limpo)
}

/**
 * O caminho inverso: número → texto no formato brasileiro, para preencher
 * o formulário quando o usuário edita uma receita. 1.5 → "1,5".
 * `undefined` (campo não informado) vira texto vazio.
 */
export function formatarNumero(numero: number | undefined): string {
  if (numero === undefined) return ''
  // `maximumFractionDigits: 2` evita mostrar 0.3333333333 numa fração 1/3.
  // `useGrouping: false` evita "1.000" (com ponto de milhar) num campo de
  // texto que depois será lido de volta por `lerNumero`.
  // Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Number/toLocaleString
  return numero.toLocaleString('pt-BR', { maximumFractionDigits: 2, useGrouping: false })
}

/**
 * Junta nomes numa frase: ["ovo"] → "ovo"; ["ovo", "leite"] → "ovo e leite";
 * ["a", "b", "c"] → "a, b e c". `Intl.ListFormat` já sabe fazer isso em
 * português, incluindo o "e" no lugar certo.
 * (Na Fase 4 isto morava em CartaoSugestao.tsx; na Fase 5 a TelaSugestoes
 * também precisou, e a função veio para cá.)
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Intl/ListFormat
 */
const FORMATO_LISTA = new Intl.ListFormat('pt-BR', { style: 'long', type: 'conjunction' })

export function juntarNomes(nomes: readonly string[]): string {
  return FORMATO_LISTA.format(nomes)
}

// ---------------------------------------------------------------------------
// Etiquetas (tags)
// ---------------------------------------------------------------------------

/**
 * Separa o texto das etiquetas em uma lista limpa:
 *   "Doce,  rápida, , doce" → ["doce", "rápida"]
 * Minúsculas, sem espaços nas pontas, sem vazias e sem repetidas. Os acentos
 * são mantidos, porque a etiqueta é para EXIBIR ("rápida", não "rapida").
 *
 * `new Set(lista)` cria um conjunto, que por definição não tem repetidos; o
 * `[...conjunto]` o transforma de volta em lista, mantendo a ordem original.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Set
 */
export function separarTags(texto: string): string[] {
  const tags = texto
    .split(',')
    .map((tag) => tag.trim().toLocaleLowerCase('pt-BR'))
    .filter((tag) => tag !== '')
  return [...new Set(tags)]
}

// ---------------------------------------------------------------------------
// Validação da receita inteira
// ---------------------------------------------------------------------------

/**
 * Diz se uma linha de ingrediente do formulário ficou totalmente em branco.
 * Linhas em branco são IGNORADAS (o formulário sempre oferece uma linha
 * vazia a mais), e não tratadas como erro.
 */
function linhaEmBranco(linha: CamposIngrediente): boolean {
  return linha.nome.trim() === '' && linha.quantidade.trim() === '' && linha.unidade.trim() === ''
}

/**
 * Confere os campos do formulário e, se estiver tudo certo, monta a receita.
 *
 * Em vez de parar no primeiro problema, juntamos TODOS os erros numa lista:
 * assim o usuário corrige tudo de uma vez, sem um vai-e-volta irritante.
 * (Analogia: um relatório de lint que lista todas as violações, e não só a
 * primeira.)
 *
 * Regras:
 *   - nome obrigatório;
 *   - porções: número inteiro ≥ 1;
 *   - tempo: opcional; se informado, inteiro ≥ 1 (minutos);
 *   - pelo menos um ingrediente;
 *   - cada ingrediente precisa de nome com letras ou números;
 *   - quantidade: opcional; se informada, número > 0;
 *   - o mesmo ingrediente não pode aparecer duas vezes. "Tomate" e
 *     "Tomates", ou "aipim" e "mandioca", contam como repetidos, porque têm
 *     a mesma chave (veja `chaveDoIngrediente`).
 */
export function validarReceita(campos: CamposReceita): ResultadoValidacao {
  const erros: string[] = []

  const nome = campos.nome.trim()
  if (nome === '') erros.push('Dê um nome à receita.')

  const porcoes = lerNumero(campos.porcoes)
  // `Number.isInteger` é falso para 'vazio', 'invalido' e números quebrados.
  // Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Number/isInteger
  const porcoesOk = Number.isInteger(porcoes) && (porcoes as number) >= 1
  if (!porcoesOk) erros.push('Porções deve ser um número inteiro, de 1 para cima.')

  const tempo = lerNumero(campos.tempo)
  const tempoOk = tempo === 'vazio' || (Number.isInteger(tempo) && (tempo as number) >= 1)
  if (!tempoOk) erros.push('O tempo de preparo deve ser um número inteiro de minutos.')

  // Ingredientes: ignoramos as linhas em branco e validamos as demais.
  // Guardamos o número da linha (posição + 1) para mensagens como
  // "Ingrediente 2: ...", que dizem ao usuário ONDE está o problema.
  const linhas = campos.ingredientes
    .map((linha, i) => ({ linha, numero: i + 1 }))
    .filter(({ linha }) => !linhaEmBranco(linha))

  if (linhas.length === 0) erros.push('Adicione pelo menos um ingrediente.')

  const ingredientes: IngredienteDoRascunho[] = []
  // Mapa "chave do ingrediente → nome como foi digitado na 1ª vez", para
  // detectar repetições e citar os dois nomes na mensagem de erro.
  const vistos = new Map<string, string>()

  for (const { linha, numero } of linhas) {
    const nomeIngrediente = linha.nome.trim()
    const chave = chaveDoIngrediente(nomeIngrediente)

    if (chave === '') {
      erros.push(`Ingrediente ${numero}: digite um nome com letras ou números.`)
      continue // pula para a próxima linha; esta não tem como ser usada
    }

    const anterior = vistos.get(chave)
    if (anterior !== undefined) {
      erros.push(`Ingrediente ${numero}: "${nomeIngrediente}" repete "${anterior}".`)
      continue
    }
    vistos.set(chave, nomeIngrediente)

    const quantidade = lerNumero(linha.quantidade)
    if (quantidade === 'invalido' || quantidade === 0) {
      erros.push(`Ingrediente ${numero}: a quantidade deve ser um número maior que zero.`)
      continue
    }

    const unidade = linha.unidade.trim()
    ingredientes.push({
      nome: nomeIngrediente,
      // Campos opcionais só entram no objeto quando foram informados. O
      // "spread condicional" `...(cond ? { campo } : {})` adiciona o campo
      // ou não adiciona nada.
      ...(quantidade !== 'vazio' ? { quantidade } : {}),
      ...(unidade !== '' ? { unidade } : {}),
      opcional: linha.opcional,
    })
  }

  if (erros.length > 0) return { ok: false, erros }

  return {
    ok: true,
    receita: {
      nome,
      // Aqui já sabemos que são números (a validação passou); o `as number`
      // avisa o TypeScript, que não consegue deduzir isso sozinho.
      porcoes: porcoes as number,
      ...(tempo !== 'vazio' ? { tempo: tempo as number } : {}),
      tags: separarTags(campos.tags),
      modoPreparo: campos.modoPreparo.trim(),
      ingredientes,
    },
  }
}
