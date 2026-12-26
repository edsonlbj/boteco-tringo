/**
 * tipos.ts — O modelo de dados do Boteco Tringo
 * ===============================================
 * Aqui definimos o FORMATO de cada entidade do app. São só tipos do
 * TypeScript: não geram código nenhum no JavaScript final, servem para o
 * compilador checar que usamos os dados corretamente.
 *
 * Analogia com hardware: é como declarar as structs/interfaces de um
 * barramento. Se alguém tentar ligar um campo que não existe, ou passar um
 * texto onde se espera um número, o "elaborador" (o `tsc`) reclama antes de
 * rodar qualquer coisa.
 *
 * Este arquivo fica em `domain/` porque descreve o NEGÓCIO (receitas,
 * ingredientes), e não depende de React nem do banco de dados.
 *
 * Docs:
 *   Tipos de objeto:     https://www.typescriptlang.org/docs/handbook/2/objects.html
 *   Propriedade opcional (`?`): https://www.typescriptlang.org/docs/handbook/2/objects.html#optional-properties
 */

/**
 * Identificador de um registro: um UUID em texto, gerado no próprio aparelho
 * por `novoId()` (veja ids.ts), como "3f2b8c1e-9a4d-4f6e-8b1a-2c3d4e5f6a7b".
 *
 * Até a Fase 5 era um número dado pelo banco (1, 2, 3...). Mudou na Fase 6
 * porque, com a sincronização, vários aparelhos criam registros ao mesmo
 * tempo, e números contados por cada um colidiriam.
 *
 * Dar um nome ao tipo deixa o código mais legível (`ingredienteId: Id` diz
 * mais do que `ingredienteId: string`) e permitiu trocar `number` por
 * `string` mudando UMA linha: o compilador apontou todos os lugares que
 * dependiam do tipo antigo.
 */
export type Id = string

/**
 * Campos que todo registro "principal" (ingrediente, item da despensa,
 * receita) tem, para a sincronização (Fase 6).
 *
 * `atualizadoEm`: instante da última gravação, em texto ISO UTC
 * ("2026-12-12T18:30:00.000Z"). Quando o mesmo registro for alterado em dois
 * aparelhos, a sincronização vai usar este campo para decidir quem vence
 * ("a última escrita vence"). É obrigatório (sem `?`) de propósito: assim o
 * TypeScript recusa criar um registro sem ele.
 *
 * Um tipo pode ser COMBINADO com outro com `&` (interseção): `Ingrediente`
 * abaixo tem os seus campos E os de `Registro`.
 * Docs: https://www.typescriptlang.org/docs/handbook/2/objects.html#intersection-types
 */
export type Registro = {
  id: Id
  atualizadoEm: string
}

/**
 * Um ingrediente "do mundo": tomate, farinha de trigo, mandioca...
 *
 * É uma entidade ÚNICA e COMPARTILHADA: a despensa e as receitas apontam
 * para o mesmo registro (pelo `id`). Assim, "Tomates" na despensa e "tomate"
 * numa receita são reconhecidos como a mesma coisa, sem comparar textos
 * livres. (Analogia: um único sinal com vários fan-outs, em vez de fios
 * paralelos com o mesmo nome.)
 */
export type Ingrediente = Registro & {
  /** Nome como o usuário escreveu da primeira vez, para exibir na tela. */
  nome: string
  /**
   * "Chave" de comparação: minúsculas, sem acento, no singular e já com o
   * sinônimo resolvido (ex.: "Aipins" → "mandioca"). É única no banco.
   * Veja `chaveDoIngrediente()` em ingredientes.ts.
   */
  nomeNormalizado: string
  /** Outros nomes (já normalizados) pelos quais o ingrediente é conhecido. */
  sinonimos: string[]
  /**
   * Ingrediente básico (sal, água, óleo...): considerado sempre disponível.
   * O `?` torna o campo opcional: ausente equivale a `false`.
   */
  basico?: boolean
}

/**
 * Um item na despensa/geladeira do usuário: "eu tenho este ingrediente".
 * Quantidade e validade são opcionais: o essencial é saber se TEM.
 */
export type ItemDespensa = Registro & {
  ingredienteId: Id
  quantidade?: number
  /** Unidade livre: "g", "kg", "un", "xícara"... */
  unidade?: string
  /**
   * Data de validade no formato ISO "AAAA-MM-DD" (ex.: "2026-12-31").
   * Guardamos como texto, e não como objeto Date, porque texto ISO:
   *  - ordena corretamente como string ("2026-01-05" < "2026-02-01");
   *  - vira JSON sem conversão (útil para o backup da Fase 5);
   *  - não sofre com fuso horário (uma validade é um DIA, não um instante).
   */
  validade?: string
}

/** Uma receita cadastrada pelo usuário. */
export type Receita = Registro & {
  nome: string
  modoPreparo: string
  porcoes: number
  /** Tempo de preparo em minutos. */
  tempo?: number
  /** Etiquetas livres: "doce", "vegetariana", "rápida"... */
  tags: string[]
}

/**
 * Liga uma receita a um ingrediente ("a receita X usa o ingrediente Y").
 *
 * É uma tabela de ASSOCIAÇÃO (relação muitos-para-muitos): uma receita tem
 * vários ingredientes, e um ingrediente aparece em várias receitas. Não tem
 * `id` próprio: o par (receitaId, ingredienteId) já identifica a linha.
 *
 * Também não tem `atualizadoEm`: as ligações PERTENCEM à receita. Toda vez
 * que a lista de ingredientes muda, a receita inteira é regravada (e ganha
 * um `atualizadoEm` novo), então o carimbo da receita vale para elas.
 */
export type IngredienteReceita = {
  receitaId: Id
  ingredienteId: Id
  quantidade?: number
  unidade?: string
  /** Ingrediente opcional não conta para "dá para fazer" (ex.: "salsinha a gosto"). */
  opcional?: boolean
  /**
   * Posição do ingrediente na lista da receita (0, 1, 2...), para mostrar na
   * mesma ordem em que o usuário escreveu. Sem isso, a ordem viria da chave
   * do banco ([receitaId+ingredienteId]), e não a da receita. (Desde a Fase 6
   * os ids são UUIDs aleatórios, então essa ordem seria um sorteio.)
   * Adicionado na Fase 3. Como não é um índice, o schema do banco não muda
   * (veja o comentário em db/db.ts).
   */
  ordem?: number
}

/**
 * As tabelas cujos registros podem ser apagados e precisam de lápide na
 * sincronização (Fase 6, PR 6.4). As ligações (IngredienteReceita) não
 * estão aqui: elas viajam junto com a receita.
 *
 * Um tipo feito de textos fixos (união de literais): o TypeScript só aceita
 * exatamente estes três valores. É o mesmo `check` da tabela na nuvem.
 * Docs: https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#literal-types
 */
export type TabelaComLapide = 'ingredientes' | 'despensa' | 'receitas'

/**
 * Uma LÁPIDE (tombstone): "o registro `id` da `tabela` foi apagado em
 * `apagadoEm`". Sem ela, a sincronização não distinguiria "apaguei aqui"
 * de "nunca tive aqui". Veja domain/sincronizacao.ts e a migration
 * supabase/migrations/..._exclusoes.sql.
 */
export type Exclusao = {
  tabela: TabelaComLapide
  id: Id
  /** Instante da exclusão, texto ISO UTC, como o `atualizadoEm`. */
  apagadoEm: string
}
