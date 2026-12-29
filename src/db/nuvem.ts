/**
 * nuvem.ts — O "driver" da nuvem para a sincronização (Fase 6.4)
 * ===============================================================
 * A sincronização (db/sync.ts) só conhece a interface `Nuvem`, com duas
 * operações: `baixar()` tudo e `enviar()` as diferenças. Este arquivo é a
 * implementação dessa interface para o Supabase. Nos testes, a sync usa uma
 * nuvem FALSA em memória, com a mesma interface.
 * Analogia: o mesmo testbench rodando com o modelo da memória (nuvem falsa)
 * ou com a memória de verdade (Supabase), porque os dois têm as mesmas portas.
 *
 * Três responsabilidades, separadas para serem testadas à parte:
 *   1. TRADUZIR entre o formato do app (camelCase, campo ausente) e o da
 *      nuvem (snake_case, `null`): funções `deLinha...` e `paraLinha...`.
 *   2. Decidir a ORDEM das operações de envio: `passosDeEnvio()`, pura.
 *   3. EXECUTAR os passos no Supabase: `criarNuvemSupabase()`.
 *
 * Docs:
 *   Ler (select):        https://supabase.com/docs/reference/javascript/select
 *   Paginação (range):   https://supabase.com/docs/reference/javascript/range
 *   Inserir/atualizar:   https://supabase.com/docs/reference/javascript/upsert
 *   Apagar:              https://supabase.com/docs/reference/javascript/delete
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Diferenca, Foto } from '../domain/sincronizacao'
import type {
  Exclusao,
  Id,
  Ingrediente,
  IngredienteReceita,
  ItemDespensa,
  Receita,
  TabelaComLapide,
} from '../domain/tipos'
import type { Database, Tables, TablesInsert } from './supabase.types'

/** O que a sincronização precisa de uma nuvem. */
export interface Nuvem {
  /** Tudo o que o usuário logado tem na nuvem (a RLS filtra pelo dono). */
  baixar(): Promise<Foto>
  /** Aplica as diferenças na nuvem. */
  enviar(diferenca: Diferenca, lapides: Exclusao[]): Promise<void>
}

/** Erro com mensagem em português, para a tela mostrar. */
export class ErroDeSincronizacao extends Error {
  constructor(mensagem: string) {
    super(mensagem)
    this.name = 'ErroDeSincronizacao'
  }
}

// ---------------------------------------------------------------------------
// 1. Tradução entre os dois formatos
// ---------------------------------------------------------------------------
//
// Na nuvem, "sem valor" é `null`; no app, é o campo AUSENTE (`?` no tipo).
// Ao BAIXAR, os `null` são descartados. Ao ENVIAR, o ausente vira `null`
// EXPLÍCITO: se o usuário apagou a validade de um item, mandar o campo
// omitido deixaria a validade velha na nuvem (o upsert só muda as colunas
// enviadas). Mandar `null` apaga.

/**
 * O Postgres devolve "2026-12-13T10:00:00+00:00"; o app usa
 * "2026-12-13T10:00:00.000Z". É o mesmo instante: aqui uniformizamos para o
 * formato do app, para não ter dois textos diferentes do mesmo instante.
 */
export function normalizarInstante(instante: string): string {
  return new Date(instante).toISOString()
}

/**
 * `{ campo: valor }` se o valor existir, `{}` se for null. Espalhado com
 * `...` dentro de um objeto, acrescenta o campo só quando há valor.
 */
function seHouver<K extends string, V>(campo: K, valor: V | null): Partial<Record<K, V>> {
  return valor === null ? {} : ({ [campo]: valor } as Partial<Record<K, V>>)
}

export function deLinhaIngrediente(linha: Tables<'ingredientes'>): Ingrediente {
  return {
    id: linha.id,
    nome: linha.nome,
    nomeNormalizado: linha.nome_normalizado,
    sinonimos: linha.sinonimos,
    basico: linha.basico,
    atualizadoEm: normalizarInstante(linha.atualizado_em),
  }
}

export function paraLinhaIngrediente(i: Ingrediente): TablesInsert<'ingredientes'> {
  return {
    id: i.id,
    nome: i.nome,
    nome_normalizado: i.nomeNormalizado,
    sinonimos: i.sinonimos,
    basico: i.basico ?? false,
    atualizado_em: i.atualizadoEm,
  }
}

export function deLinhaItem(linha: Tables<'despensa'>): ItemDespensa {
  return {
    id: linha.id,
    ingredienteId: linha.ingrediente_id,
    ...seHouver('quantidade', linha.quantidade),
    ...seHouver('unidade', linha.unidade),
    ...seHouver('validade', linha.validade),
    atualizadoEm: normalizarInstante(linha.atualizado_em),
  }
}

export function paraLinhaItem(item: ItemDespensa): TablesInsert<'despensa'> {
  return {
    id: item.id,
    ingrediente_id: item.ingredienteId,
    quantidade: item.quantidade ?? null,
    unidade: item.unidade ?? null,
    validade: item.validade ?? null,
    atualizado_em: item.atualizadoEm,
  }
}

export function deLinhaReceita(linha: Tables<'receitas'>): Receita {
  return {
    id: linha.id,
    nome: linha.nome,
    modoPreparo: linha.modo_preparo,
    porcoes: linha.porcoes,
    ...seHouver('tempo', linha.tempo),
    tags: linha.tags,
    atualizadoEm: normalizarInstante(linha.atualizado_em),
  }
}

export function paraLinhaReceita(r: Receita): TablesInsert<'receitas'> {
  return {
    id: r.id,
    nome: r.nome,
    modo_preparo: r.modoPreparo,
    porcoes: r.porcoes,
    tempo: r.tempo ?? null,
    tags: r.tags,
    atualizado_em: r.atualizadoEm,
  }
}

export function deLinhaLigacao(linha: Tables<'ingredientes_receita'>): IngredienteReceita {
  return {
    receitaId: linha.receita_id,
    ingredienteId: linha.ingrediente_id,
    ...seHouver('quantidade', linha.quantidade),
    ...seHouver('unidade', linha.unidade),
    opcional: linha.opcional,
    ...seHouver('ordem', linha.ordem),
  }
}

export function paraLinhaLigacao(l: IngredienteReceita): TablesInsert<'ingredientes_receita'> {
  return {
    receita_id: l.receitaId,
    ingrediente_id: l.ingredienteId,
    quantidade: l.quantidade ?? null,
    unidade: l.unidade ?? null,
    opcional: l.opcional ?? false,
    ordem: l.ordem ?? null,
  }
}

const TABELAS_COM_LAPIDE: readonly string[] = ['ingredientes', 'despensa', 'receitas']

/**
 * Na nuvem, `tabela` é um texto qualquer para o TypeScript (o `check` do
 * banco é que limita os valores). Esta função confere e devolve `undefined`
 * para um valor desconhecido, em vez de confiar cegamente.
 * `tabela is TabelaComLapide` é um "type guard": se a função devolve true,
 * o TypeScript passa a tratar o valor como TabelaComLapide.
 * Docs: https://www.typescriptlang.org/docs/handbook/2/narrowing.html#using-type-predicates
 */
function ehTabelaComLapide(tabela: string): tabela is TabelaComLapide {
  return TABELAS_COM_LAPIDE.includes(tabela)
}

export function deLinhaLapide(linha: Tables<'exclusoes'>): Exclusao | undefined {
  if (!ehTabelaComLapide(linha.tabela)) return undefined
  return { tabela: linha.tabela, id: linha.id, apagadoEm: normalizarInstante(linha.apagado_em) }
}

export function paraLinhaLapide(l: Exclusao): TablesInsert<'exclusoes'> {
  return { tabela: l.tabela, id: l.id, apagado_em: l.apagadoEm }
}

// ---------------------------------------------------------------------------
// 2. A ordem do envio
// ---------------------------------------------------------------------------

/** Um passo do envio. Cada um vira UMA requisição ao Supabase (ou poucas). */
export type Passo =
  | { tipo: 'gravar'; tabela: 'exclusoes'; linhas: TablesInsert<'exclusoes'>[] }
  | { tipo: 'gravar'; tabela: 'ingredientes'; linhas: TablesInsert<'ingredientes'>[] }
  | { tipo: 'gravar'; tabela: 'receitas'; linhas: TablesInsert<'receitas'>[] }
  | { tipo: 'gravar'; tabela: 'despensa'; linhas: TablesInsert<'despensa'>[] }
  | {
      tipo: 'gravar'
      tabela: 'ingredientes_receita'
      linhas: TablesInsert<'ingredientes_receita'>[]
    }
  | { tipo: 'apagar'; tabela: 'ingredientes' | 'despensa' | 'receitas'; ids: Id[] }
  | { tipo: 'apagarLigacoes'; receitaId: Id; ingredienteIds: Id[] }

/**
 * A lista de passos, NA ORDEM em que precisam rodar. A nuvem não tem uma
 * transação que cubra várias requisições, então a ordem é escolhida para que
 * uma interrupção no meio (sem internet, app fechado) nunca deixe a nuvem
 * num estado pior do que o de antes. A próxima sincronização termina o
 * serviço, porque ela compara ESTADOS (é "idempotente": repetir não estraga).
 *
 *   1. Lápides PRIMEIRO. Se cair a conexão depois de apagar e antes de
 *      registrar a lápide, outro aparelho veria "existe lá, não existe
 *      aqui" e devolveria o registro à nuvem (uma "ressurreição").
 *   2. Apagar ligações, itens, receitas e ingredientes. Antes das gravações
 *      por causa dos índices únicos: o item velho do tomate precisa sair
 *      antes de o novo (com outro id) entrar.
 *   3. Gravar ingredientes e receitas ANTES de quem aponta para eles
 *      (itens e ligações): as chaves estrangeiras exigem que o alvo exista.
 *
 * Analogia: a sequência de reset/configuração de um bloco, em que a ordem
 * de escrita dos registradores importa.
 */
export function passosDeEnvio(dif: Diferenca, lapides: Exclusao[]): Passo[] {
  const passos: Passo[] = []

  if (lapides.length > 0) {
    passos.push({ tipo: 'gravar', tabela: 'exclusoes', linhas: lapides.map(paraLinhaLapide) })
  }

  // Ligações a apagar, agrupadas por receita (uma requisição por receita).
  const porReceita = new Map<Id, Id[]>()
  for (const { receitaId, ingredienteId } of dif.ingredientesReceita.apagar) {
    porReceita.set(receitaId, [...(porReceita.get(receitaId) ?? []), ingredienteId])
  }
  for (const [receitaId, ingredienteIds] of porReceita) {
    passos.push({ tipo: 'apagarLigacoes', receitaId, ingredienteIds })
  }
  if (dif.despensa.apagar.length > 0)
    passos.push({ tipo: 'apagar', tabela: 'despensa', ids: dif.despensa.apagar })
  if (dif.receitas.apagar.length > 0)
    passos.push({ tipo: 'apagar', tabela: 'receitas', ids: dif.receitas.apagar })
  if (dif.ingredientes.apagar.length > 0) {
    passos.push({ tipo: 'apagar', tabela: 'ingredientes', ids: dif.ingredientes.apagar })
  }

  if (dif.ingredientes.gravar.length > 0) {
    passos.push({
      tipo: 'gravar',
      tabela: 'ingredientes',
      linhas: dif.ingredientes.gravar.map(paraLinhaIngrediente),
    })
  }
  if (dif.receitas.gravar.length > 0) {
    passos.push({
      tipo: 'gravar',
      tabela: 'receitas',
      linhas: dif.receitas.gravar.map(paraLinhaReceita),
    })
  }
  if (dif.despensa.gravar.length > 0) {
    passos.push({
      tipo: 'gravar',
      tabela: 'despensa',
      linhas: dif.despensa.gravar.map(paraLinhaItem),
    })
  }
  if (dif.ingredientesReceita.gravar.length > 0) {
    passos.push({
      tipo: 'gravar',
      tabela: 'ingredientes_receita',
      linhas: dif.ingredientesReceita.gravar.map(paraLinhaLigacao),
    })
  }
  return passos
}

// ---------------------------------------------------------------------------
// 3. Executar no Supabase
// ---------------------------------------------------------------------------

/**
 * O Supabase devolve no máximo 1000 linhas por consulta (configuração
 * padrão). Lemos em "páginas" até vir uma página incompleta.
 */
const TAMANHO_DA_PAGINA = 1000

/**
 * Listas de ids vão no ENDEREÇO da requisição (`?id=in.(...)`), que tem
 * limite de tamanho. Apagamos em lotes de 100.
 */
const TAMANHO_DO_LOTE = 100

function emLotes<T>(lista: T[], tamanho: number): T[][] {
  const lotes: T[][] = []
  for (let i = 0; i < lista.length; i += tamanho) lotes.push(lista.slice(i, i + tamanho))
  return lotes
}

/** O formato de resposta da biblioteca: `{ data, error }` (não lança erro). */
type Resposta<T> = { data: T[] | null; error: { message: string } | null }

/** Lança ErroDeSincronizacao se a resposta trouxe erro. */
function conferir(resposta: { error: { message: string } | null }, acao: string): void {
  if (resposta.error) {
    throw new ErroDeSincronizacao(`Não foi possível ${acao}: ${resposta.error.message}`)
  }
}

/** Lê todas as páginas de uma consulta. `pagina(de, ate)` faz uma consulta. */
async function lerTudo<T>(
  pagina: (de: number, ate: number) => PromiseLike<Resposta<T>>,
  acao: string,
): Promise<T[]> {
  const todas: T[] = []
  for (let de = 0; ; de += TAMANHO_DA_PAGINA) {
    const resposta = await pagina(de, de + TAMANHO_DA_PAGINA - 1)
    conferir(resposta, acao)
    const linhas = resposta.data ?? []
    todas.push(...linhas)
    if (linhas.length < TAMANHO_DA_PAGINA) return todas
  }
}

/**
 * A implementação real da `Nuvem`, sobre o cliente do Supabase.
 *
 * Note que NENHUMA consulta filtra por `user_id`: quem garante que só vêm
 * (e só se gravam) as linhas do usuário logado é a Row Level Security, no
 * banco. E o `user_id` também não é enviado: o `default auth.uid()` da
 * tabela o preenche.
 */
export function criarNuvemSupabase(cliente: SupabaseClient<Database>): Nuvem {
  return {
    async baixar() {
      // As cinco leituras são independentes: rodam em PARALELO com
      // Promise.all (como disparar várias transações no barramento sem
      // esperar a resposta de cada uma).
      // `.order(...)`: paginar sem ordem fixa pode repetir ou pular linhas.
      // Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Promise/all
      const [ingredientes, despensa, receitas, ligacoes, lapides] = await Promise.all([
        lerTudo(
          (de, ate) => cliente.from('ingredientes').select('*').order('id').range(de, ate),
          'ler os ingredientes',
        ),
        lerTudo(
          (de, ate) => cliente.from('despensa').select('*').order('id').range(de, ate),
          'ler a despensa',
        ),
        lerTudo(
          (de, ate) => cliente.from('receitas').select('*').order('id').range(de, ate),
          'ler as receitas',
        ),
        lerTudo(
          (de, ate) =>
            cliente
              .from('ingredientes_receita')
              .select('*')
              .order('receita_id')
              .order('ingrediente_id')
              .range(de, ate),
          'ler os ingredientes das receitas',
        ),
        lerTudo(
          (de, ate) =>
            cliente.from('exclusoes').select('*').order('tabela').order('id').range(de, ate),
          'ler as exclusões',
        ),
      ])
      return {
        ingredientes: ingredientes.map(deLinhaIngrediente),
        despensa: despensa.map(deLinhaItem),
        receitas: receitas.map(deLinhaReceita),
        ingredientesReceita: ligacoes.map(deLinhaLigacao),
        // `flatMap` com `[]` descarta as lápides desconhecidas (undefined).
        exclusoes: lapides.flatMap((linha) => deLinhaLapide(linha) ?? []),
      }
    },

    async enviar(diferenca, lapides) {
      // Os passos rodam UM DE CADA VEZ (await dentro do for), porque a
      // ordem importa (veja passosDeEnvio).
      for (const passo of passosDeEnvio(diferenca, lapides)) {
        await executar(cliente, passo)
      }
    },
  }
}

/**
 * Qual coluna (ou colunas) identifica a linha, para o upsert decidir entre
 * "inserir" e "atualizar". Precisa ser uma chave primária ou única.
 */
const CHAVE_DO_UPSERT = {
  exclusoes: 'user_id,tabela,id',
  ingredientes: 'id',
  receitas: 'id',
  despensa: 'id',
  ingredientes_receita: 'receita_id,ingrediente_id',
} as const

async function executar(cliente: SupabaseClient<Database>, passo: Passo): Promise<void> {
  switch (passo.tipo) {
    case 'gravar': {
      // Um `switch` por tabela para o TypeScript saber o tipo das linhas de
      // cada uma (uma chamada genérica com `passo.tabela` misturaria os tipos).
      const opcoes = { onConflict: CHAVE_DO_UPSERT[passo.tabela] }
      const acao = `gravar em ${passo.tabela}`
      switch (passo.tabela) {
        case 'exclusoes':
          return conferir(await cliente.from('exclusoes').upsert(passo.linhas, opcoes), acao)
        case 'ingredientes':
          return conferir(await cliente.from('ingredientes').upsert(passo.linhas, opcoes), acao)
        case 'receitas':
          return conferir(await cliente.from('receitas').upsert(passo.linhas, opcoes), acao)
        case 'despensa':
          return conferir(await cliente.from('despensa').upsert(passo.linhas, opcoes), acao)
        case 'ingredientes_receita':
          return conferir(
            await cliente.from('ingredientes_receita').upsert(passo.linhas, opcoes),
            acao,
          )
      }
      return
    }
    case 'apagar':
      for (const lote of emLotes(passo.ids, TAMANHO_DO_LOTE)) {
        conferir(
          await cliente.from(passo.tabela).delete().in('id', lote),
          `apagar de ${passo.tabela}`,
        )
      }
      return
    case 'apagarLigacoes':
      for (const lote of emLotes(passo.ingredienteIds, TAMANHO_DO_LOTE)) {
        conferir(
          await cliente
            .from('ingredientes_receita')
            .delete()
            .eq('receita_id', passo.receitaId)
            .in('ingrediente_id', lote),
          'apagar ingredientes de uma receita',
        )
      }
      return
  }
}
