/**
 * migracaoUuid.ts — Converte dados do formato antigo (ids numéricos) para o
 * novo (ids UUID + `atualizadoEm`). Fase 6.
 * ===========================================================================
 * Dados no formato antigo existem no banco de quem já usava o app antes da
 * Fase 6. O db/db.ts chama esta função ao atualizar esse banco para a versão
 * nova. Não apague este arquivo: um aparelho que ficou muito tempo sem abrir
 * o app ainda pode precisar dele.
 *
 * A conversão mora aqui, como função PURA e testável sem banco. O gerador de
 * ids e o instante atual entram como parâmetros para que o teste possa usar
 * valores previsíveis.
 * Analogia: um conversor de formato de pacote entre a versão 1 e a 2 de um
 * protocolo.
 *
 * O que muda:
 *   - cada ingrediente, item da despensa e receita ganha um UUID novo;
 *   - as REFERÊNCIAS (`ingredienteId`, `receitaId`) são traduzidas pelo
 *     mesmo "dicionário" número → UUID, para continuarem apontando para os
 *     registros certos;
 *   - todos ganham `atualizadoEm` = instante da conversão.
 *
 * Docs:
 *   Map: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Map
 *   Omit: https://www.typescriptlang.org/docs/handbook/utility-types.html#omittype-keys
 */
import type { Id, Ingrediente, IngredienteReceita, ItemDespensa, Receita } from './tipos'

/** O id antigo: um número dado pelo banco (auto-incremento). */
export type IdV1 = number

/**
 * Os tipos antigos, escritos a partir dos novos: "o tipo novo sem `id` e sem
 * `atualizadoEm`, com um `id` numérico". Assim, se um campo comum (como
 * `nome`) mudar no tipo novo, o antigo acompanha sem precisar ser reescrito.
 */
export type IngredienteV1 = Omit<Ingrediente, 'id' | 'atualizadoEm'> & { id: IdV1 }
export type ItemDespensaV1 = Omit<ItemDespensa, 'id' | 'atualizadoEm' | 'ingredienteId'> & {
  id: IdV1
  ingredienteId: IdV1
}
export type ReceitaV1 = Omit<Receita, 'id' | 'atualizadoEm'> & { id: IdV1 }
export type IngredienteReceitaV1 = Omit<IngredienteReceita, 'receitaId' | 'ingredienteId'> & {
  receitaId: IdV1
  ingredienteId: IdV1
}

/** Todas as tabelas no formato antigo. */
export type DadosV1 = {
  ingredientes: IngredienteV1[]
  despensa: ItemDespensaV1[]
  receitas: ReceitaV1[]
  ingredientesReceita: IngredienteReceitaV1[]
}

/** As mesmas tabelas, já no formato novo: o resultado da conversão. */
export type DadosConvertidos = {
  ingredientes: Ingrediente[]
  despensa: ItemDespensa[]
  receitas: Receita[]
  ingredientesReceita: IngredienteReceita[]
}

/**
 * Converte todas as tabelas do formato antigo para o novo.
 *
 * Registros que apontam para algo que não existe (um item da despensa cujo
 * ingrediente sumiu, por exemplo) são DESCARTADOS, em vez de interromper a
 * conversão. Isso não deveria acontecer (as telas nunca criam "órfãos"), mas
 * se acontecer, é melhor o app abrir sem aquele item do que não abrir: um
 * erro aqui, durante a atualização do banco, deixaria o usuário sem acesso a
 * NENHUM dado.
 *
 * @param gerarId função que devolve um UUID novo a cada chamada
 * @param agora   instante ISO usado em `atualizadoEm`
 */
export function converterDadosV1(
  dados: DadosV1,
  gerarId: () => Id,
  agora: string,
): DadosConvertidos {
  // "Dicionários" número antigo → UUID novo. Os ids da despensa não
  // precisam de dicionário: ninguém aponta para um item da despensa.
  const novoIdDoIngrediente = new Map<IdV1, Id>()
  const novoIdDaReceita = new Map<IdV1, Id>()

  const ingredientes = dados.ingredientes.map((antigo) => {
    const id = gerarId()
    novoIdDoIngrediente.set(antigo.id, id)
    // `{ ...antigo, id }`: copia todos os campos e SOBRESCREVE o id.
    return { ...antigo, id, atualizadoEm: agora }
  })

  const receitas = dados.receitas.map((antiga) => {
    const id = gerarId()
    novoIdDaReceita.set(antiga.id, id)
    return { ...antiga, id, atualizadoEm: agora }
  })

  // `flatMap` com `[]` ou `[x]`: um jeito de mapear e FILTRAR ao mesmo tempo
  // (devolver `[]` descarta o item). Com `map` + `filter`, o TypeScript não
  // saberia que os `undefined` foram removidos.
  // Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Array/flatMap
  const despensa = dados.despensa.flatMap((antigo) => {
    const ingredienteId = novoIdDoIngrediente.get(antigo.ingredienteId)
    if (ingredienteId === undefined) return []
    return [{ ...antigo, id: gerarId(), ingredienteId, atualizadoEm: agora }]
  })

  const ingredientesReceita = dados.ingredientesReceita.flatMap((antiga) => {
    const receitaId = novoIdDaReceita.get(antiga.receitaId)
    const ingredienteId = novoIdDoIngrediente.get(antiga.ingredienteId)
    if (receitaId === undefined || ingredienteId === undefined) return []
    return [{ ...antiga, receitaId, ingredienteId }]
  })

  return { ingredientes, despensa, receitas, ingredientesReceita }
}
