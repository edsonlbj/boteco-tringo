/**
 * catalogo.ts — O catálogo de receitas que vem com o app
 * =======================================================
 * As receitas do usuário moram no banco (Dexie). As do catálogo moram em
 * arquivos JSON, embutidos no app e iguais para todos. Analogia: o banco é
 * a RAM; o catálogo é uma ROM.
 *
 * O PROBLEMA: o algoritmo de sugestão compara ingredientes pelo ID, e o
 * catálogo só conhece NOMES (os ids são gerados em cada aparelho). A função
 * principal daqui, `ligarCatalogo`, resolve isso: para cada nome, acha o
 * ingrediente que o usuário já tem ou cria um "virtual", que só existe na
 * memória. O resultado tem o mesmo formato das receitas do usuário, então o
 * algoritmo funciona sem saber de onde a receita veio.
 * Analogia: um adaptador de protocolo entre a ROM e o barramento.
 *
 * Nada é gravado no banco até o usuário apertar "Salvar nas minhas receitas".
 *
 * Formato dos arquivos: docs/catalogo.md
 */
import { chaveDoIngrediente, novoIngrediente } from './ingredientes'
import { normalizarNome } from './normalizacao'
import { formatarNumero, type RascunhoReceita } from './receitas'
import type { ReceitaParaSugestao } from './sugestoes'
import type { Id, Ingrediente, IngredienteReceita } from './tipos'

// ---------------------------------------------------------------------------
// Formato dos arquivos
// ---------------------------------------------------------------------------

export type ItemDoArquivo = {
  nome: string
  quantidade?: number
  unidade?: string
  opcional?: boolean
}

export type LinhaDoArquivo = {
  /** Parte da receita ("Massa", "Molho"), quando houver. */
  grupo?: string
  /** A linha como está na fonte. */
  texto: string
  /** A leitura da linha. Ausente nas receitas fora do catálogo. */
  itens?: ItemDoArquivo[]
}

export type ReceitaDoArquivo = {
  id: string
  titulo: string
  categoria: string
  noCatalogo: boolean
  tags: string[]
  tempo: string | null
  porcoes: string | null
  incompleta: boolean
  aviso: string | null
  ingredientes: LinhaDoArquivo[]
  preparo: string[]
  notas: string | null
}

export type FonteDoArquivo = { id: string; url: string }

/** Uma receita do catálogo pronta para o algoritmo e para a tela. */
export type ReceitaDoCatalogo = ReceitaParaSugestao & {
  catalogo: NonNullable<ReceitaParaSugestao['catalogo']>
}

// ---------------------------------------------------------------------------
// Leitura de tempo, porções e unidades
// ---------------------------------------------------------------------------

/**
 * "Descanso 40 min + forno 20–25 min a 200 °C" → 65 minutos.
 *
 * Soma as etapas e, numa faixa ("20–25"), usa o MAIOR valor: é melhor
 * prometer de mais do que de menos. O que está entre parênteses é
 * alternativa ("ou até 2 h na geladeira") e não entra. Serve para ordenar as
 * sugestões; a tela mostra o texto original.
 */
export function minutosDoTexto(texto: string | null): number | undefined {
  if (texto === null) return undefined
  const semParenteses = texto.replace(/\(.*?\)/g, '')
  let total = 0
  // (\d+) início; (?:–(\d+))? fim opcional da faixa; (h|min) a unidade.
  // `matchAll` percorre todas as ocorrências.
  // Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/String/matchAll
  for (const [, inicio, fim, unidade] of semParenteses.matchAll(
    /(\d+)(?:\s*[–-]\s*(\d+))?\s*(h|min)\b/g,
  )) {
    total += Number(fim ?? inicio) * (unidade === 'h' ? 60 : 1)
  }
  return total > 0 ? total : undefined
}

/** "6 cookies grandes" → 6. Sem número no começo, 1 (o app exige um valor). */
export function porcoesDoTexto(texto: string | null): number {
  return Number(texto?.match(/^\d+/)?.[0] ?? 1)
}

/** Unidades que vão para o plural a partir de 2. As outras (g, ml) não mudam. */
const PLURAIS: Record<string, string> = {
  xícara: 'xícaras',
  colher: 'colheres',
  pitada: 'pitadas',
  fio: 'fios',
  dente: 'dentes',
  cabeça: 'cabeças',
  fatia: 'fatias',
  espiga: 'espigas',
  ramo: 'ramos',
  lata: 'latas',
  peito: 'peitos',
}

/** (2, "colher de sopa") → "colheres de sopa". Só a 1ª palavra muda. */
export function unidadeNoPlural(quantidade: number, unidade: string): string {
  if (quantidade < 2) return unidade
  const [primeira, ...resto] = unidade.split(' ')
  return [PLURAIS[primeira] ?? primeira, ...resto].join(' ')
}

// ---------------------------------------------------------------------------
// Ligação com os ingredientes do usuário
// ---------------------------------------------------------------------------

/**
 * Outros nomes que servem para o ingrediente do catálogo. Quem tem "peito de
 * frango" pode fazer uma receita que pede "frango".
 *
 * Por que não pôr isto em GRUPOS_DE_SINONIMOS (ingredientes.ts)? Lá, dois
 * nomes viram o MESMO ingrediente gravado, e mudar a lista mudaria a chave
 * de registros que já existem (criando duplicatas). Aqui a equivalência só
 * vale na hora de comparar, e num sentido só: "queijo" aceita muçarela, mas
 * uma receita que pede muçarela não aceita qualquer queijo.
 */
const SERVEM_COMO: Record<string, string[]> = {
  frango: ['peito de frango', 'filé de frango', 'filé de peito de frango', 'frango desfiado'],
  shoyu: ['molho de soja', 'molho shoyu'],
  'amido de milho': ['maisena', 'maizena'],
  muçarela: ['mussarela', 'mozarela', 'queijo muçarela', 'queijo mussarela'],
  queijo: ['muçarela', 'mussarela', 'queijo prato', 'queijo minas'],
  parmesão: ['queijo parmesão'],
  'iogurte natural': ['iogurte'],
  'pimenta-do-reino': ['pimenta'],
  'cacau em pó': ['cacau'],
  'achocolatado em pó': ['achocolatado', 'Nescau'],
  'essência de baunilha': ['baunilha', 'extrato de baunilha'],
  'fermento em pó': ['fermento químico', 'fermento'],
  'fermento biológico': ['fermento de pão', 'fermento biológico seco'],
  limão: ['limão Tahiti', 'limão-siciliano'],
  'água tônica': ['tônica'],
  'pão de forma': ['pão de forma integral'],
  chia: ['semente de chia'],
}

/** Índice "chave → ingrediente", incluindo os sinônimos de cada um. */
function indexar(conhecidos: readonly Ingrediente[]): Map<string, Ingrediente> {
  const indice = new Map<string, Ingrediente>()
  for (const ingrediente of conhecidos) {
    for (const sinonimo of ingrediente.sinonimos) indice.set(sinonimo, ingrediente)
  }
  // Os nomes principais por último: se houver conflito, eles vencem.
  for (const ingrediente of conhecidos) indice.set(ingrediente.nomeNormalizado, ingrediente)
  return indice
}

/**
 * Acha o ingrediente do usuário para um nome do catálogo. Entre os que
 * servem, prefere um que ESTEJA na geladeira. Se não houver nenhum, cria um
 * virtual, com um id que nunca coincide com um UUID.
 */
function resolver(
  nome: string,
  indice: ReadonlyMap<string, Ingrediente>,
  naDespensa: ReadonlySet<Id>,
): Ingrediente {
  const candidatos = [nome, ...(SERVEM_COMO[nome] ?? [])]
    .map((candidato) => indice.get(chaveDoIngrediente(candidato)))
    .filter((ingrediente) => ingrediente !== undefined)
  return (
    candidatos.find((ingrediente) => naDespensa.has(ingrediente.id)) ??
    candidatos[0] ?? {
      ...novoIngrediente(nome),
      id: `catalogo:${chaveDoIngrediente(nome)}`,
      atualizadoEm: '',
    }
  )
}

/** "2 colheres de sopa", "3", "a gosto" ou "" (nada informado). */
function descreverMedida({ quantidade, unidade }: Pick<ItemDoArquivo, 'quantidade' | 'unidade'>) {
  if (quantidade === undefined) return unidade ?? ''
  const numero = formatarNumero(quantidade)
  return unidade === undefined ? numero : `${numero} ${unidadeNoPlural(quantidade, unidade)}`
}

/**
 * Junta as aparições do mesmo ingrediente numa receita, porque o app aceita
 * cada um uma vez só (o shoyu pode estar no tempero E no molho).
 *   - mesma unidade: soma (1 + 2 colheres = 3 colheres);
 *   - unidades diferentes: não dá para somar colheres com ml, então as
 *     medidas viram um texto no campo unidade ("2 colheres de sopa + 60 ml").
 */
function juntarMedidas(
  itens: readonly ItemDoArquivo[],
): Pick<ItemDoArquivo, 'quantidade' | 'unidade'> {
  // Quem não tem medida nenhuma não acrescenta informação.
  const comMedida = itens.filter((i) => i.quantidade !== undefined || i.unidade !== undefined)
  if (comMedida.length === 0) return {}

  const { unidade } = comMedida[0]
  const somaveis = comMedida.every((i) => i.quantidade !== undefined && i.unidade === unidade)
  if (somaveis) {
    const quantidade = comMedida.reduce((soma, i) => soma + (i.quantidade ?? 0), 0)
    return {
      quantidade,
      ...(unidade !== undefined ? { unidade: unidadeNoPlural(quantidade, unidade) } : {}),
    }
  }
  return { unidade: [...new Set(comMedida.map(descreverMedida))].join(' + ') }
}

/**
 * O texto do preparo. Se a receita tem partes ("Massa", "Molho"), elas são
 * listadas antes dos passos: a lista de ingredientes do app não tem grupos,
 * e um passo como "misture os ingredientes do molho" ficaria sem sentido.
 */
function montarPreparo(receita: ReceitaDoArquivo): string {
  const grupos = new Map<string, string[]>()
  for (const { grupo, texto } of receita.ingredientes) {
    if (grupo !== undefined) grupos.set(grupo, [...(grupos.get(grupo) ?? []), texto])
  }
  // O aviso aparece separado, em destaque; aqui ele seria repetição.
  const notas = (receita.notas ?? '').replace(receita.aviso ?? '', '').trim()
  return [
    [...grupos].map(([grupo, textos]) => `${grupo}: ${textos.join('; ')}.`).join('\n'),
    receita.preparo.map((passo, i) => `${i + 1}. ${passo}`).join('\n'),
    notas,
  ]
    .filter((bloco) => bloco !== '')
    .join('\n\n')
}

/**
 * Transforma o catálogo em receitas que o algoritmo entende, ligadas aos
 * ingredientes DESTE usuário.
 *
 * Receitas que o usuário já tem (mesmo nome) ficam de fora: depois de salvar
 * uma, ela apareceria duas vezes.
 */
export function ligarCatalogo(
  arquivo: readonly ReceitaDoArquivo[],
  fontes: readonly FonteDoArquivo[],
  usuario: {
    ingredientes: readonly Ingrediente[]
    idsNaDespensa: ReadonlySet<Id>
    nomesDasReceitas: readonly string[]
  },
): ReceitaDoCatalogo[] {
  const indice = indexar(usuario.ingredientes)
  const jaTem = new Set(usuario.nomesDasReceitas.map(normalizarNome))
  const urlPorId = new Map(fontes.map(({ id, url }) => [id, url] as const))

  return arquivo
    .filter((r) => r.noCatalogo && !jaTem.has(normalizarNome(r.titulo)))
    .map((r) => {
      const receitaId = `catalogo:${r.id}`

      // Agrupa pelo id JÁ RESOLVIDO: dois nomes do catálogo ("queijo" e
      // "muçarela") podem cair no mesmo ingrediente do usuário.
      const porIngrediente = new Map<Id, { ingrediente: Ingrediente; itens: ItemDoArquivo[] }>()
      for (const item of r.ingredientes.flatMap((linha) => linha.itens ?? [])) {
        const ingrediente = resolver(item.nome, indice, usuario.idsNaDespensa)
        const grupo = porIngrediente.get(ingrediente.id) ?? { ingrediente, itens: [] }
        grupo.itens.push(item)
        porIngrediente.set(ingrediente.id, grupo)
      }

      const tempo = minutosDoTexto(r.tempo)
      const fonte = urlPorId.get(r.id)
      return {
        receita: {
          id: receitaId,
          atualizadoEm: '',
          nome: r.titulo,
          modoPreparo: montarPreparo(r),
          porcoes: porcoesDoTexto(r.porcoes),
          ...(tempo !== undefined ? { tempo } : {}),
          tags: [r.categoria, ...r.tags].map((tag) => tag.toLocaleLowerCase('pt-BR')),
        },
        ingredientes: [...porIngrediente.values()].map(({ ingrediente, itens }, ordem) => {
          const uso: IngredienteReceita = {
            receitaId,
            ingredienteId: ingrediente.id,
            ...juntarMedidas(itens),
            // Basta UMA aparição obrigatória para ele ser obrigatório.
            opcional: itens.every((item) => item.opcional === true),
            ordem,
          }
          return { ingrediente, uso }
        }),
        catalogo: {
          ...(r.tempo !== null ? { tempo: r.tempo } : {}),
          ...(r.porcoes !== null ? { porcoes: r.porcoes } : {}),
          ...(r.aviso !== null
            ? { aviso: r.aviso.replace(/^INCOMPLETA/, 'Receita incompleta') }
            : {}),
          ...(fonte !== undefined ? { fonte } : {}),
        },
      }
    })
}

/**
 * Prepara a cópia de uma receita do catálogo para `salvarReceita`.
 *
 * Um rascunho não tem ids: o banco gera ids NOVOS. Isso é essencial: na
 * nuvem o id é único entre todos os usuários, e um id fixo do catálogo faria
 * a sincronização da segunda pessoa a salvar a mesma receita falhar.
 *
 * O que não tem campo próprio no app (aviso, rendimento, fonte) vai para o
 * fim do modo de preparo, para não se perder.
 */
export function rascunhoDoCatalogo({
  receita,
  ingredientes,
  catalogo,
}: ReceitaDoCatalogo): RascunhoReceita {
  const { id: _id, atualizadoEm: _atualizadoEm, ...dados } = receita
  const extras = [
    catalogo.aviso,
    `Rendimento: ${catalogo.porcoes ?? 'não informado'}.`,
    catalogo.tempo && `Tempo: ${catalogo.tempo}.`,
    catalogo.fonte && `Fonte: ${catalogo.fonte}`,
  ].filter((linha) => linha !== undefined)

  return {
    ...dados,
    modoPreparo: [dados.modoPreparo, extras.join('\n')].filter((b) => b !== '').join('\n\n'),
    ingredientes: ingredientes.map(({ ingrediente, uso }) => ({
      nome: ingrediente.nome,
      ...(uso.quantidade !== undefined ? { quantidade: uso.quantidade } : {}),
      ...(uso.unidade !== undefined ? { unidade: uso.unidade } : {}),
      opcional: uso.opcional === true,
    })),
  }
}
