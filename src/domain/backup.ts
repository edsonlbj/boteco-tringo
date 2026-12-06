/**
 * backup.ts — Formato e validação do arquivo de backup (JSON)
 * ============================================================
 * O app é local-first: os dados existem SÓ no aparelho. Se o usuário limpar
 * o navegador ou trocar de celular, perde tudo. O backup resolve isso: um
 * arquivo .json com todas as tabelas, que pode ser guardado e restaurado.
 *
 * Este módulo é puro (sem banco, sem tela). Ele define:
 *   1. o FORMATO do arquivo (`Backup`);
 *   2. `montarBackup`: dados → objeto pronto para virar JSON;
 *   3. `validarBackup`: texto vindo de um arquivo → `Backup` confiável, ou um
 *      erro com uma mensagem que o usuário entende.
 *
 * POR QUE VALIDAR À MÃO? Os tipos do TypeScript SOMEM quando o código roda
 * (veja tipos.ts). `JSON.parse` devolve "qualquer coisa": o arquivo pode ser
 * de outro app, estar corrompido ou ter sido editado à mão. Se gravássemos
 * isso direto no banco, o app quebraria depois, longe da causa. Então
 * conferimos tudo NA FRONTEIRA, no momento em que o dado entra.
 * Analogia: um checker de protocolo na entrada do DUT. Os tipos estáticos são
 * como a largura declarada dos sinais; mas o que chega de um mundo externo
 * (um arquivo, a rede) precisa ser checado em tempo de execução.
 *
 * Docs:
 *   JSON.parse: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse
 *   `unknown`:  https://www.typescriptlang.org/docs/handbook/2/functions.html#unknown
 *   Narrowing (estreitamento de tipo): https://www.typescriptlang.org/docs/handbook/2/narrowing.html
 */
import type { Id, Ingrediente, IngredienteReceita, ItemDespensa, Receita } from './tipos'

/** Identifica o arquivo como nosso (e não um JSON qualquer). */
export const APP_DO_BACKUP = 'boteco-tringo'

/**
 * Versão do FORMATO do arquivo. Se um dia o formato mudar de um jeito
 * incompatível, sobe para 2, e o app pode converter arquivos antigos (ou
 * recusar arquivos de uma versão mais nova que ele não conhece).
 */
export const VERSAO_DO_BACKUP = 1

/** Todas as tabelas do banco, como listas. */
export type DadosDoBackup = {
  ingredientes: Ingrediente[]
  despensa: ItemDespensa[]
  receitas: Receita[]
  ingredientesReceita: IngredienteReceita[]
}

/** O conteúdo do arquivo de backup. */
export type Backup = {
  app: typeof APP_DO_BACKUP
  versao: typeof VERSAO_DO_BACKUP
  /** Quando o backup foi feito (instante ISO completo, ex.: "2026-12-06T21:30:00.000Z"). */
  exportadoEm: string
  dados: DadosDoBackup
}

/** Monta o objeto do backup. `agora` é parâmetro para a função ser pura. */
export function montarBackup(dados: DadosDoBackup, agora: Date): Backup {
  return {
    app: APP_DO_BACKUP,
    versao: VERSAO_DO_BACKUP,
    exportadoEm: agora.toISOString(),
    dados,
  }
}

/** Nome sugerido para o arquivo: "boteco-tringo-backup-2026-12-06.json". */
export function nomeDoArquivo(hoje: string): string {
  return `${APP_DO_BACKUP}-backup-${hoje}.json`
}

// ---------------------------------------------------------------------------
// Validação
// ---------------------------------------------------------------------------

/**
 * Um erro "esperado" (arquivo inválido), com uma mensagem para o usuário.
 * Criar uma classe própria permite à tela distinguir este erro de um bug
 * (`erro instanceof ErroDeBackup`).
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Error#tipos_de_erro_personalizados
 */
export class ErroDeBackup extends Error {
  constructor(mensagem: string) {
    super(mensagem)
    this.name = 'ErroDeBackup'
  }
}

/** Um objeto comum ({ ... }), e não null, lista, número... */
function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  // `typeof null === 'object'` é uma pegadinha antiga do JavaScript!
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
}

/**
 * Pequenos "checkers" de campo. Cada um devolve `true` se o valor tem o
 * formato esperado. Os opcionais aceitam também `undefined` (campo ausente).
 */
const ehTexto = (v: unknown) => typeof v === 'string'
const ehId = (v: unknown) => Number.isInteger(v) && (v as number) > 0
const ehNumero = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const ehBooleano = (v: unknown) => typeof v === 'boolean'
const ehListaDeTextos = (v: unknown) => Array.isArray(v) && v.every(ehTexto)
const ehDataISO = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const opcional = (checar: (v: unknown) => boolean) => (v: unknown) => v === undefined || checar(v)

/**
 * O "esquema" de cada tabela: campo → checker. São DADOS, não código
 * espalhado em ifs: para acrescentar um campo, basta uma linha aqui.
 * Campos que não estão no esquema não são checados (e não atrapalham o
 * app, que simplesmente não os lê).
 */
type Esquema = Record<string, (valor: unknown) => boolean>

const ESQUEMAS: Record<keyof DadosDoBackup, Esquema> = {
  ingredientes: {
    id: ehId,
    nome: ehTexto,
    nomeNormalizado: ehTexto,
    sinonimos: ehListaDeTextos,
    basico: opcional(ehBooleano),
  },
  despensa: {
    id: ehId,
    ingredienteId: ehId,
    quantidade: opcional(ehNumero),
    unidade: opcional(ehTexto),
    validade: opcional(ehDataISO),
  },
  receitas: {
    id: ehId,
    nome: ehTexto,
    modoPreparo: ehTexto,
    porcoes: ehNumero,
    tempo: opcional(ehNumero),
    tags: ehListaDeTextos,
  },
  ingredientesReceita: {
    receitaId: ehId,
    ingredienteId: ehId,
    quantidade: opcional(ehNumero),
    unidade: opcional(ehTexto),
    opcional: opcional(ehBooleano),
    ordem: opcional(ehNumero),
  },
}

/** Nomes das tabelas em português, para as mensagens de erro. */
const NOME_DA_TABELA: Record<keyof DadosDoBackup, string> = {
  ingredientes: 'ingredientes',
  despensa: 'geladeira',
  receitas: 'receitas',
  ingredientesReceita: 'ingredientes das receitas',
}

/**
 * Confere uma tabela inteira contra o seu esquema. Lança ErroDeBackup no
 * primeiro registro inválido, dizendo qual (contando a partir de 1, como
 * uma pessoa conta).
 */
function validarTabela(dados: Record<string, unknown>, tabela: keyof DadosDoBackup): void {
  const lista = dados[tabela]
  if (!Array.isArray(lista)) {
    throw new ErroDeBackup(`O arquivo não tem a lista de ${NOME_DA_TABELA[tabela]}.`)
  }
  lista.forEach((registro, i) => {
    const valido =
      ehObjeto(registro) &&
      Object.entries(ESQUEMAS[tabela]).every(([campo, checar]) => checar(registro[campo]))
    if (!valido) {
      throw new ErroDeBackup(`O item ${i + 1} da lista de ${NOME_DA_TABELA[tabela]} é inválido.`)
    }
  })
}

/**
 * Confere as REFERÊNCIAS entre tabelas: todo `ingredienteId` aponta para um
 * ingrediente que existe, todo `receitaId` para uma receita que existe, e
 * não há ids repetidos. O banco tem regras de unicidade, mas NÃO checa
 * referências (o IndexedDB não tem "chave estrangeira"). Sem esta conferência,
 * um arquivo inconsistente deixaria itens "órfãos" no banco.
 */
function validarReferencias(dados: DadosDoBackup): void {
  const semRepetir = (ids: Id[]) => new Set(ids).size === ids.length

  const idsIngredientes = new Set(dados.ingredientes.map((i) => i.id))
  const idsReceitas = new Set(dados.receitas.map((r) => r.id))

  if (
    !semRepetir(dados.ingredientes.map((i) => i.id)) ||
    !semRepetir(dados.despensa.map((d) => d.id)) ||
    !semRepetir(dados.receitas.map((r) => r.id))
  ) {
    throw new ErroDeBackup('O arquivo tem registros repetidos.')
  }

  const referenciasOk =
    dados.despensa.every((d) => idsIngredientes.has(d.ingredienteId)) &&
    dados.ingredientesReceita.every(
      (ir) => idsReceitas.has(ir.receitaId) && idsIngredientes.has(ir.ingredienteId),
    )
  if (!referenciasOk) {
    throw new ErroDeBackup('O arquivo cita ingredientes ou receitas que não existem nele.')
  }
}

/**
 * Lê o TEXTO de um arquivo de backup e devolve um `Backup` confiável.
 * Lança `ErroDeBackup` (com mensagem para o usuário) se algo estiver errado.
 *
 * Repare no tipo `unknown` do resultado do JSON.parse: diferente de `any`,
 * o TypeScript NÃO deixa usar um `unknown` sem antes provar o que ele é
 * (com `typeof`, `Array.isArray`, `ehObjeto`...). Cada `if` vai "estreitando"
 * o tipo. É o compilador nos obrigando a validar.
 */
export function validarBackup(texto: string): Backup {
  let conteudo: unknown
  try {
    conteudo = JSON.parse(texto)
  } catch {
    throw new ErroDeBackup('O arquivo não é um JSON válido.')
  }

  if (!ehObjeto(conteudo) || conteudo.app !== APP_DO_BACKUP) {
    throw new ErroDeBackup('Este arquivo não é um backup do Boteco Tringo.')
  }
  if (typeof conteudo.versao !== 'number' || conteudo.versao > VERSAO_DO_BACKUP) {
    throw new ErroDeBackup('Este backup é de uma versão mais nova do app. Atualize o app.')
  }
  if (conteudo.versao !== VERSAO_DO_BACKUP) {
    throw new ErroDeBackup('Versão de backup desconhecida.')
  }
  if (!ehObjeto(conteudo.dados)) {
    throw new ErroDeBackup('O arquivo não tem os dados do backup.')
  }

  const tabelas = Object.keys(ESQUEMAS) as (keyof DadosDoBackup)[]
  for (const tabela of tabelas) validarTabela(conteudo.dados, tabela)

  // Daqui em diante os dados passaram em todos os checkers, então podemos
  // afirmar o tipo com `as`. É seguro porque ACABAMOS de verificar.
  const dados = conteudo.dados as DadosDoBackup
  validarReferencias(dados)

  return {
    app: APP_DO_BACKUP,
    versao: VERSAO_DO_BACKUP,
    exportadoEm: typeof conteudo.exportadoEm === 'string' ? conteudo.exportadoEm : '',
    dados,
  }
}

/** Um resumo legível do backup, para a tela pedir confirmação. */
export function resumirBackup({ dados }: Backup): string {
  const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
  return `${plural(dados.receitas.length, 'receita', 'receitas')} e ${plural(
    dados.despensa.length,
    'item na geladeira',
    'itens na geladeira',
  )}`
}
