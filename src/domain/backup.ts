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
import { agoraISO, ehUuid, novoId } from './ids'
import { converterDadosV1, type DadosV1 } from './migracaoUuid'
import type { Id, Ingrediente, IngredienteReceita, ItemDespensa, Receita } from './tipos'

/** Identifica o arquivo como nosso (e não um JSON qualquer). */
export const APP_DO_BACKUP = 'boteco-tringo'

/**
 * Versão do FORMATO do arquivo. Quando o formato muda de um jeito
 * incompatível, ela sobe, e o app converte arquivos antigos (ou recusa
 * arquivos de uma versão mais nova, que ele não conhece).
 *
 *   1: Fase 5. Ids numéricos (1, 2, 3...).
 *   2: Fase 6. Ids UUID ("3f2b8c1e-...") e `atualizadoEm` em cada registro.
 *      Arquivos da versão 1 continuam aceitos: são convertidos ao importar
 *      (veja migracaoUuid.ts).
 */
export const VERSAO_DO_BACKUP = 2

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
/** Id da versão 1 do arquivo: inteiro positivo. */
const ehIdV1 = (v: unknown) => Number.isInteger(v) && (v as number) > 0
/** Instante ISO completo, como "2026-12-12T18:30:00.000Z". */
const ehInstanteISO = (v: unknown) =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v))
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

/**
 * Monta os esquemas de uma versão do arquivo. As duas versões têm os mesmos
 * campos, exceto pelo formato dos ids e pelo `atualizadoEm` (só na 2). Em vez
 * de copiar a tabela inteira duas vezes, ela é gerada a partir dessas duas
 * diferenças. Analogia: um módulo parametrizado (com `parameter`), em vez de
 * dois módulos quase iguais copiados e colados.
 */
function esquemasDaVersao(versao: 1 | 2): Record<keyof DadosDoBackup, Esquema> {
  const ehId = versao === 1 ? ehIdV1 : ehUuid
  // Na versão 2, todo registro principal tem `atualizadoEm`.
  const carimbo: Esquema = versao === 1 ? {} : { atualizadoEm: ehInstanteISO }
  return {
    ingredientes: {
      id: ehId,
      ...carimbo,
      nome: ehTexto,
      nomeNormalizado: ehTexto,
      sinonimos: ehListaDeTextos,
      basico: opcional(ehBooleano),
    },
    despensa: {
      id: ehId,
      ...carimbo,
      ingredienteId: ehId,
      quantidade: opcional(ehNumero),
      unidade: opcional(ehTexto),
      validade: opcional(ehDataISO),
    },
    receitas: {
      id: ehId,
      ...carimbo,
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
function validarTabela(
  dados: Record<string, unknown>,
  tabela: keyof DadosDoBackup,
  esquema: Esquema,
): void {
  const lista = dados[tabela]
  if (!Array.isArray(lista)) {
    throw new ErroDeBackup(`O arquivo não tem a lista de ${NOME_DA_TABELA[tabela]}.`)
  }
  lista.forEach((registro, i) => {
    const valido =
      ehObjeto(registro) &&
      Object.entries(esquema).every(([campo, checar]) => checar(registro[campo]))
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
 *
 * Serve para as duas versões do arquivo: o parâmetro só exige os campos de
 * id e de referência, sem dizer se são números (versão 1) ou textos
 * (versão 2). O TypeScript aceita qualquer objeto que TENHA esses campos
 * ("tipagem estrutural").
 * Docs: https://www.typescriptlang.org/docs/handbook/type-compatibility.html
 */
type ComReferencias = {
  ingredientes: { id: unknown }[]
  despensa: { id: unknown; ingredienteId: unknown }[]
  receitas: { id: unknown }[]
  ingredientesReceita: { receitaId: unknown; ingredienteId: unknown }[]
}

function validarReferencias(dados: ComReferencias): void {
  const semRepetir = (ids: unknown[]) => new Set(ids).size === ids.length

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
 *
 * Arquivos da versão 1 (ids numéricos) são validados com as regras da
 * versão 1 e depois CONVERTIDOS para a versão atual, com ids novos. Por isso
 * a função recebe um gerador de ids e o instante atual. Os dois têm valor
 * padrão (a tela não precisa passar nada); os testes passam valores
 * previsíveis.
 * Docs (parâmetros com valor padrão): https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Functions/Default_parameters
 */
export function validarBackup(
  texto: string,
  gerarId: () => Id = novoId,
  agora: string = agoraISO(),
): Backup {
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
  const versao = conteudo.versao
  if (versao !== 1 && versao !== 2) {
    throw new ErroDeBackup('Versão de backup desconhecida.')
  }
  if (!ehObjeto(conteudo.dados)) {
    throw new ErroDeBackup('O arquivo não tem os dados do backup.')
  }

  const esquemas = esquemasDaVersao(versao)
  const tabelas = Object.keys(esquemas) as (keyof DadosDoBackup)[]
  for (const tabela of tabelas) validarTabela(conteudo.dados, tabela, esquemas[tabela])

  // Daqui em diante os dados passaram em todos os checkers, então podemos
  // afirmar o tipo com `as`. É seguro porque ACABAMOS de verificar.
  validarReferencias(conteudo.dados as ComReferencias)
  const dados =
    versao === 1
      ? converterDadosV1(conteudo.dados as DadosV1, gerarId, agora)
      : (conteudo.dados as DadosDoBackup)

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
