/**
 * sincronizacao.ts — Como juntar os dados do aparelho com os da nuvem (Fase 6.4)
 * ===============================================================================
 * Esta é a REGRA da sincronização, escrita como funções PURAS: recebem duas
 * "fotos" (o que há no aparelho e o que há na nuvem) e devolvem o que cada
 * lado precisa gravar e apagar. Nada de rede nem de banco aqui: quem lê as
 * fotos e aplica o resultado é o src/db/sync.ts.
 *
 * Por que separar assim? Porque é aqui que moram os casos difíceis (edições
 * nos dois lados, exclusões, ingrediente duplicado), e uma função pura se
 * testa com dezenas de casos em milissegundos. Analogia: é o MODELO DE
 * REFERÊNCIA (o "golden model") do protocolo de coerência, verificado à
 * parte, antes de ligar no barramento de verdade.
 *
 * ESTRATÉGIA: sincronização por ESTADO (e não por log de operações).
 *   1. Para cada registro, fica a versão mais nova: "a última escrita vence",
 *      decidida pelo `atualizadoEm` (relógio do aparelho que editou).
 *   2. Uma LÁPIDE (Exclusao) mais nova que o registro o mata. Se o registro
 *      foi editado DEPOIS da exclusão, a edição vence.
 *   3. Ingredientes com o mesmo nome normalizado e ids diferentes (o celular
 *      e o computador criaram "tomate" offline) são FUNDIDOS no de menor id,
 *      e quem apontava para o outro passa a apontar para ele.
 *   4. O resultado (`mesclado`) é comparado com cada lado: o que falta ou
 *      está diferente é gravado; o que sobra é apagado.
 *
 * Toda decisão é DETERMINÍSTICA (não depende de qual aparelho roda): dados
 * os mesmos dados, o celular e o computador chegam ao MESMO resultado. É o
 * que garante que os aparelhos CONVERGEM, em vez de ficarem trocando versões
 * para sempre (um "ping-pong", como dois mestres desfazendo a escrita um do
 * outro).
 *
 * Limitação conhecida (e aceita): o relógio dos aparelhos pode estar errado.
 * Um celular com a hora adiantada "vence" edições feitas depois em outro
 * aparelho. Para um app pessoal, é um preço aceitável pela simplicidade.
 *
 * Docs:
 *   Map:  https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Map
 *   Generics no TypeScript: https://www.typescriptlang.org/docs/handbook/2/generics.html
 */
import type {
  Exclusao,
  Id,
  Ingrediente,
  IngredienteReceita,
  ItemDespensa,
  Receita,
  Registro,
  TabelaComLapide,
} from './tipos'

/** Tudo o que um lado (aparelho ou nuvem) tem, num dado momento. */
export type Foto = {
  ingredientes: Ingrediente[]
  despensa: ItemDespensa[]
  receitas: Receita[]
  ingredientesReceita: IngredienteReceita[]
  exclusoes: Exclusao[]
}

/** Uma ligação é identificada pelo par (receita, ingrediente). */
export type ChaveLigacao = Pick<IngredienteReceita, 'receitaId' | 'ingredienteId'>

/** O que é preciso fazer num lado para ele ficar igual ao estado mesclado. */
export type Diferenca = {
  ingredientes: { gravar: Ingrediente[]; apagar: Id[] }
  despensa: { gravar: ItemDespensa[]; apagar: Id[] }
  receitas: { gravar: Receita[]; apagar: Id[] }
  ingredientesReceita: { gravar: IngredienteReceita[]; apagar: ChaveLigacao[] }
}

export type PlanoDeSincronizacao = {
  /** O estado final, igual para os dois lados (com todas as lápides). */
  mesclado: Foto
  /** O que gravar/apagar no aparelho. */
  paraLocal: Diferenca
  /** O que gravar/apagar na nuvem. */
  paraNuvem: Diferenca
  /** Lápides que a nuvem ainda não tem (enviadas ANTES de apagar, veja sync.ts). */
  lapidesParaNuvem: Exclusao[]
}

/** Uma foto vazia: útil como ponto de partida e nos testes. */
export function fotoVazia(): Foto {
  return { ingredientes: [], despensa: [], receitas: [], ingredientesReceita: [], exclusoes: [] }
}

// ---------------------------------------------------------------------------
// Peças pequenas
// ---------------------------------------------------------------------------

/**
 * Um instante ISO convertido em milissegundos desde 1970, para COMPARAR.
 *
 * ARMADILHA: não dá para comparar os textos diretamente. O app grava
 * "2026-12-13T10:00:00.000Z", mas o Postgres devolve o MESMO instante como
 * "2026-12-13T10:00:00+00:00". Como textos, são diferentes; como instantes,
 * iguais. Comparar números resolve.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Date/parse
 */
function ms(instante: string): number {
  return Date.parse(instante)
}

/** Chave de uma lápide num Map: "receitas:3f2b...". */
function chaveDaLapide(tabela: TabelaComLapide, id: Id): string {
  return `${tabela}:${id}`
}

function chaveDaLigacao(ligacao: ChaveLigacao): string {
  return `${ligacao.receitaId}|${ligacao.ingredienteId}`
}

/**
 * "Impressão digital" do CONTEÚDO de cada tipo de registro: um texto que é
 * igual se, e só se, os registros são iguais para a sincronização.
 *
 * Por que não comparar os objetos com `===`? Porque `===` compara se são o
 * MESMO objeto na memória, não se têm o mesmo conteúdo. E os dois lados
 * representam a "ausência" de formas diferentes: no aparelho um campo
 * opcional simplesmente não existe (`undefined`); na nuvem ele vem `null`;
 * e `basico` ausente equivale a `false`. Aqui tudo isso é uniformizado
 * (`?? null`, `?? false`) antes de virar texto com JSON.stringify.
 * Analogia: comparar dois barramentos pelo valor LÓGICO, tratando X/Z de
 * forma definida, e não pela forma de onda crua.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/JSON/stringify
 */
function conteudoIngrediente(i: Ingrediente): string {
  return JSON.stringify([
    i.id,
    i.nome,
    i.nomeNormalizado,
    i.sinonimos,
    i.basico ?? false,
    ms(i.atualizadoEm),
  ])
}

function conteudoItem(item: ItemDespensa): string {
  return JSON.stringify([
    item.id,
    item.ingredienteId,
    item.quantidade ?? null,
    item.unidade ?? null,
    item.validade ?? null,
    ms(item.atualizadoEm),
  ])
}

function conteudoReceita(r: Receita): string {
  return JSON.stringify([
    r.id,
    r.nome,
    r.modoPreparo,
    r.porcoes,
    r.tempo ?? null,
    r.tags,
    ms(r.atualizadoEm),
  ])
}

function conteudoLigacao(l: IngredienteReceita): string {
  return JSON.stringify([
    l.receitaId,
    l.ingredienteId,
    l.quantidade ?? null,
    l.unidade ?? null,
    l.opcional ?? false,
    l.ordem ?? null,
  ])
}

/** Uma receita com as suas ligações: elas são sincronizadas JUNTAS. */
type ReceitaComLigacoes = { registro: Receita; ligacoes: IngredienteReceita[] }

function conteudoReceitaComLigacoes(r: ReceitaComLigacoes): string {
  // As ligações são ordenadas pela chave para que a ORDEM em que vieram do
  // banco não faça duas listas iguais parecerem diferentes.
  const ligacoes = r.ligacoes.map(conteudoLigacao).sort()
  return conteudoReceita(r.registro) + ligacoes.join('')
}

/** Agrupa as ligações por receita. */
function receitasComLigacoes(foto: Foto): ReceitaComLigacoes[] {
  const porReceita = new Map<Id, IngredienteReceita[]>()
  for (const ligacao of foto.ingredientesReceita) {
    const lista = porReceita.get(ligacao.receitaId) ?? []
    lista.push(ligacao)
    porReceita.set(ligacao.receitaId, lista)
  }
  return foto.receitas.map((registro) => ({
    registro,
    ligacoes: porReceita.get(registro.id) ?? [],
  }))
}

/**
 * Junta as lápides dos dois lados. Se as duas têm lápide para o mesmo
 * registro, fica a mais nova.
 */
function unirLapides(...listas: Exclusao[][]): Map<string, Exclusao> {
  const lapides = new Map<string, Exclusao>()
  for (const lista of listas) {
    for (const lapide of lista) {
      const chave = chaveDaLapide(lapide.tabela, lapide.id)
      const atual = lapides.get(chave)
      if (!atual || ms(lapide.apagadoEm) > ms(atual.apagadoEm)) lapides.set(chave, lapide)
    }
  }
  return lapides
}

/**
 * Escolhe entre duas versões do MESMO registro (mesmo id).
 *
 * A mais nova vence. Empate de horário com conteúdo diferente (raro) é
 * desempatado pelo próprio conteúdo: vence o "maior" texto. Parece
 * arbitrário, e é, mas é o MESMO em todo aparelho, e isso é o que importa
 * (veja "determinístico" no topo do arquivo).
 *
 * `<V>` é um GENÉRICO: a função serve para ingredientes, itens e receitas.
 * Quem chama diz como achar o carimbo (`registro`) e o conteúdo.
 */
function escolherVersao<V>(
  a: V | undefined,
  b: V | undefined,
  registro: (v: V) => Registro,
  conteudo: (v: V) => string,
): V {
  if (a === undefined) return b as V
  if (b === undefined) return a
  const diferenca = ms(registro(a).atualizadoEm) - ms(registro(b).atualizadoEm)
  if (diferenca !== 0) return diferenca > 0 ? a : b
  return conteudo(a) >= conteudo(b) ? a : b
}

/**
 * Regras 1 e 2 para uma tabela: a versão mais nova de cada id e, depois, as
 * lápides. Devolve os VIVOS e os MORTOS (registros que existiam, mas cuja
 * lápide é mais nova). Os mortos são usados na fusão de ingredientes.
 */
function mesclarTabela<V>(
  tabela: TabelaComLapide,
  locais: V[],
  daNuvem: V[],
  lapides: Map<string, Exclusao>,
  registro: (v: V) => Registro,
  conteudo: (v: V) => string,
): { vivos: V[]; mortos: V[] } {
  const porIdLocal = new Map(locais.map((v) => [registro(v).id, v]))
  const porIdNuvem = new Map(daNuvem.map((v) => [registro(v).id, v]))
  // `new Set([...a, ...b])`: todos os ids, sem repetição.
  const ids = new Set([...porIdLocal.keys(), ...porIdNuvem.keys()])

  const vivos: V[] = []
  const mortos: V[] = []
  for (const id of ids) {
    const versao = escolherVersao(porIdLocal.get(id), porIdNuvem.get(id), registro, conteudo)
    const lapide = lapides.get(chaveDaLapide(tabela, id))
    // `>=`: empate entre exclusão e edição = apagado.
    if (lapide && ms(lapide.apagadoEm) >= ms(registro(versao).atualizadoEm)) {
      mortos.push(versao)
    } else {
      vivos.push(versao)
    }
  }
  return { vivos, mortos }
}

/** Ordena por id (texto): a ordem final não depende da ordem de chegada. */
function porId<T extends { id: Id }>(a: T, b: T): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

// ---------------------------------------------------------------------------
// A mesclagem
// ---------------------------------------------------------------------------

/**
 * Junta as duas fotos num estado final único. `agora` é o carimbo usado nos
 * registros que a PRÓPRIA mesclagem altera (fusão de ingredientes); é
 * parâmetro, e não `new Date()` aqui dentro, para a função continuar pura e
 * os testes serem reprodutíveis.
 */
export function mesclar(local: Foto, nuvem: Foto, agora: string): Foto {
  const lapides = unirLapides(local.exclusoes, nuvem.exclusoes)
  /** Lápide nova, criada pela própria mesclagem. */
  function enterrar(tabela: TabelaComLapide, id: Id) {
    lapides.set(chaveDaLapide(tabela, id), { tabela, id, apagadoEm: agora })
  }

  // --- Regras 1 e 2, tabela por tabela -------------------------------------
  const ingredientes = mesclarTabela(
    'ingredientes',
    local.ingredientes,
    nuvem.ingredientes,
    lapides,
    (i) => i,
    conteudoIngrediente,
  )
  const despensa = mesclarTabela(
    'despensa',
    local.despensa,
    nuvem.despensa,
    lapides,
    (i) => i,
    conteudoItem,
  )
  const receitas = mesclarTabela(
    'receitas',
    receitasComLigacoes(local),
    receitasComLigacoes(nuvem),
    lapides,
    (r) => r.registro,
    conteudoReceitaComLigacoes,
  )

  // --- Regra 3: fusão de ingredientes com o mesmo nome ----------------------
  // Para cada nome normalizado, o "canônico" é o vivo de MENOR id.
  const canonicoPorNome = new Map<string, Ingrediente>()
  for (const ingrediente of [...ingredientes.vivos].sort(porId)) {
    if (!canonicoPorNome.has(ingrediente.nomeNormalizado)) {
      canonicoPorNome.set(ingrediente.nomeNormalizado, ingrediente)
    }
  }
  // `trocarPor`: id antigo → id do canônico. Os outros vivos com o mesmo nome
  // são enterrados; os mortos também são redirecionados (um aparelho que
  // ainda aponta para um ingrediente fundido em outro aparelho não perde o
  // item: ele passa para o canônico).
  const trocarPor = new Map<Id, Id>()
  for (const ingrediente of [...ingredientes.vivos, ...ingredientes.mortos]) {
    const canonico = canonicoPorNome.get(ingrediente.nomeNormalizado)
    if (!canonico || canonico.id === ingrediente.id) continue
    trocarPor.set(ingrediente.id, canonico.id)
    if (ingredientes.vivos.includes(ingrediente)) enterrar('ingredientes', ingrediente.id)
  }
  const ingredientesFinais = [...canonicoPorNome.values()].sort(porId)
  const idsVivos = new Set(ingredientesFinais.map((i) => i.id))

  // --- Despensa: redireciona, descarta órfãos e tira repetidos -------------
  const itens: ItemDespensa[] = []
  for (const item of despensa.vivos) {
    const novoId = trocarPor.get(item.ingredienteId)
    const ajustado = novoId ? { ...item, ingredienteId: novoId, atualizadoEm: agora } : item
    // Item que aponta para um ingrediente que não existe mais: não deveria
    // acontecer; é descartado para não violar a chave estrangeira na nuvem.
    if (idsVivos.has(ajustado.ingredienteId)) itens.push(ajustado)
  }
  // Um item por ingrediente (o `&ingredienteId` do Dexie e o `unique` da
  // nuvem). Fica o mais novo; empate → menor id. Os outros são enterrados.
  const itemPorIngrediente = new Map<Id, ItemDespensa>()
  for (const item of [...itens].sort(porId)) {
    const atual = itemPorIngrediente.get(item.ingredienteId)
    if (!atual) {
      itemPorIngrediente.set(item.ingredienteId, item)
    } else if (ms(item.atualizadoEm) > ms(atual.atualizadoEm)) {
      enterrar('despensa', atual.id)
      itemPorIngrediente.set(item.ingredienteId, item)
    } else {
      enterrar('despensa', item.id)
    }
  }
  const despensaFinal = [...itemPorIngrediente.values()].sort(porId)

  // --- Receitas: redireciona as ligações de cada receita viva --------------
  const receitasFinais: Receita[] = []
  const ligacoesFinais: IngredienteReceita[] = []
  for (const { registro, ligacoes } of [...receitas.vivos].sort((a, b) =>
    porId(a.registro, b.registro),
  )) {
    const ajustadas: IngredienteReceita[] = []
    const jaUsados = new Set<Id>()
    // Pela ordem da receita, para que, se dois ingredientes viraram um só,
    // fique a posição do primeiro.
    const emOrdem = [...ligacoes].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))
    for (const ligacao of emOrdem) {
      const ingredienteId = trocarPor.get(ligacao.ingredienteId) ?? ligacao.ingredienteId
      if (!idsVivos.has(ingredienteId) || jaUsados.has(ingredienteId)) continue
      jaUsados.add(ingredienteId)
      ajustadas.push({ ...ligacao, ingredienteId })
    }
    // Se a lista mudou, a receita ganha carimbo novo: assim a versão
    // corrigida "vence" nos outros aparelhos também.
    const impressao = (lista: IngredienteReceita[]) => lista.map(conteudoLigacao).sort().join('')
    const mudou = impressao(ajustadas) !== impressao(ligacoes)
    receitasFinais.push(mudou ? { ...registro, atualizadoEm: agora } : registro)
    ligacoesFinais.push(...ajustadas)
  }

  return {
    ingredientes: ingredientesFinais,
    despensa: despensaFinal,
    receitas: receitasFinais,
    ingredientesReceita: ligacoesFinais,
    exclusoes: [...lapides.values()],
  }
}

// ---------------------------------------------------------------------------
// A diferença entre dois estados
// ---------------------------------------------------------------------------

/**
 * O que é preciso fazer em `de` para ele ficar igual a `para`:
 *   gravar = registros de `para` que faltam em `de` ou estão diferentes;
 *   apagar = registros de `de` que não existem em `para`.
 *
 * As lápides ficam de fora: a nuvem recebe as dela em `lapidesParaNuvem`, e
 * o aparelho não precisa guardar as alheias.
 */
export function diferencas(de: Foto, para: Foto): Diferenca {
  return {
    ingredientes: diferencaDaTabela(
      de.ingredientes,
      para.ingredientes,
      (i) => i.id,
      conteudoIngrediente,
    ),
    despensa: diferencaDaTabela(de.despensa, para.despensa, (i) => i.id, conteudoItem),
    receitas: diferencaDaTabela(de.receitas, para.receitas, (r) => r.id, conteudoReceita),
    ingredientesReceita: (() => {
      const { gravar, apagar } = diferencaDaTabela(
        de.ingredientesReceita,
        para.ingredientesReceita,
        chaveDaLigacao,
        conteudoLigacao,
      )
      // Para apagar uma ligação basta o par de ids.
      return {
        gravar,
        apagar: apagar.map((chave) => {
          const [receitaId, ingredienteId] = chave.split('|')
          return { receitaId, ingredienteId }
        }),
      }
    })(),
  }
}

function diferencaDaTabela<T>(
  de: T[],
  para: T[],
  chave: (t: T) => string,
  conteudo: (t: T) => string,
): { gravar: T[]; apagar: string[] } {
  const conteudoEmDe = new Map(de.map((t) => [chave(t), conteudo(t)]))
  const chavesEmPara = new Set(para.map(chave))
  return {
    gravar: para.filter((t) => conteudoEmDe.get(chave(t)) !== conteudo(t)),
    apagar: [...conteudoEmDe.keys()].filter((k) => !chavesEmPara.has(k)),
  }
}

/** `true` se não há nada a fazer. */
export function diferencaVazia(d: Diferenca): boolean {
  return (
    d.ingredientes.gravar.length === 0 &&
    d.ingredientes.apagar.length === 0 &&
    d.despensa.gravar.length === 0 &&
    d.despensa.apagar.length === 0 &&
    d.receitas.gravar.length === 0 &&
    d.receitas.apagar.length === 0 &&
    d.ingredientesReceita.gravar.length === 0 &&
    d.ingredientesReceita.apagar.length === 0
  )
}

/**
 * A função principal: dadas as duas fotos, o plano completo. É ela que o
 * src/db/sync.ts chama.
 */
export function planejarSincronizacao(
  local: Foto,
  nuvem: Foto,
  agora: string,
): PlanoDeSincronizacao {
  const mesclado = mesclar(local, nuvem, agora)
  const lapidesDaNuvem = unirLapides(nuvem.exclusoes)
  return {
    mesclado,
    paraLocal: diferencas(local, mesclado),
    paraNuvem: diferencas(nuvem, mesclado),
    lapidesParaNuvem: mesclado.exclusoes.filter((lapide) => {
      const naNuvem = lapidesDaNuvem.get(chaveDaLapide(lapide.tabela, lapide.id))
      return !naNuvem || ms(naNuvem.apagadoEm) !== ms(lapide.apagadoEm)
    }),
  }
}
