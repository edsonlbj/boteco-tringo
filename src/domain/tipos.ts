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
 * Identificador numérico gerado pelo banco (auto-incremento).
 * Dar um nome ao tipo, mesmo sendo só `number`, deixa o código mais legível:
 * `ingredienteId: Id` diz mais do que `ingredienteId: number`.
 */
export type Id = number

/**
 * Um ingrediente "do mundo": tomate, farinha de trigo, mandioca...
 *
 * É uma entidade ÚNICA e COMPARTILHADA: a despensa e as receitas apontam
 * para o mesmo registro (pelo `id`). Assim, "Tomates" na despensa e "tomate"
 * numa receita são reconhecidos como a mesma coisa, sem comparar textos
 * livres. (Analogia: um único sinal com vários fan-outs, em vez de fios
 * paralelos com o mesmo nome.)
 */
export type Ingrediente = {
  id: Id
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
export type ItemDespensa = {
  id: Id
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
export type Receita = {
  id: Id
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
   * do banco ([receitaId+ingredienteId]), ou seja, a ordem de CRIAÇÃO dos
   * ingredientes, e não a da receita.
   * Adicionado na Fase 3. Como não é um índice, o schema do banco não muda
   * (veja o comentário em db/db.ts).
   */
  ordem?: number
}
