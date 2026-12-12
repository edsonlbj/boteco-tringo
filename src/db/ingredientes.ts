/**
 * db/ingredientes.ts — Acesso aos ingredientes guardados no banco
 * ================================================================
 * Funções que leem/gravam ingredientes. A regra de negócio (normalização,
 * sinônimos, básicos) vem pronta do `domain/`; aqui só conversamos com o
 * banco. Esta separação permite testar a lógica sem banco, e trocar o banco
 * no futuro sem reescrever a lógica.
 *
 * Funções de banco são ASSÍNCRONAS: o IndexedDB responde "mais tarde", sem
 * travar a tela. Elas devolvem uma Promise ("promessa de um valor futuro"),
 * e usamos `await` para esperar o resultado.
 * Analogia: é como disparar uma transação no barramento e esperar o
 * handshake de resposta, em vez de ler um registrador combinacional.
 *
 * Docs:
 *   async/await: https://developer.mozilla.org/pt-BR/docs/Learn/JavaScript/Asynchronous/Promises
 *   Dexie where: https://dexie.org/docs/Table/Table.where()
 */
import { agoraISO, novoId } from '../domain/ids'
import { chaveDoIngrediente, novoIngrediente } from '../domain/ingredientes'
import type { Ingrediente } from '../domain/tipos'
import { db } from './db'

/**
 * Procura um ingrediente pelo nome (em qualquer forma de escrita ou por um
 * sinônimo). Devolve `undefined` se ele ainda não existir.
 */
export async function buscarIngrediente(nome: string): Promise<Ingrediente | undefined> {
  const chave = chaveDoIngrediente(nome)
  if (chave === '') return undefined

  // 1ª tentativa: pela chave (índice único `nomeNormalizado`).
  const peloNome = await db.ingredientes.where('nomeNormalizado').equals(chave).first()
  if (peloNome) return peloNome

  // 2ª tentativa: algum ingrediente que tenha esta chave entre os sinônimos
  // (índice multiEntry `*sinonimos`).
  return db.ingredientes.where('sinonimos').equals(chave).first()
}

/**
 * Lista todos os ingredientes conhecidos, em ordem alfabética (pt-BR).
 * Usado para SUGERIR nomes no formulário de receita (autocompletar), o que
 * ajuda o usuário a reaproveitar o ingrediente que já existe.
 */
export async function listarIngredientes(): Promise<Ingrediente[]> {
  const todos = await db.ingredientes.toArray()
  return todos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }))
}

/**
 * Devolve o ingrediente com este nome, criando-o se ainda não existir.
 * É a porta de entrada para cadastrar ingredientes: a despensa e as receitas
 * devem sempre passar por aqui, para que ambas apontem para o MESMO registro.
 *
 * Por que uma TRANSAÇÃO (`db.transaction`)? Sem ela, duas chamadas quase
 * simultâneas com "tomate" poderiam ambas não achar nada e ambas tentar
 * criar. Dentro da transação, "procurar + criar" vira uma operação atômica.
 * (Analogia: um lock/semáforo em volta de um read-modify-write.)
 * 'rw' = leitura e escrita; listamos as tabelas que a transação usa.
 * Docs: https://dexie.org/docs/Dexie/Dexie.transaction()
 *
 * Rejeita a Promise (lança erro) se o nome não tiver letras nem números.
 */
export async function obterOuCriarIngrediente(nome: string): Promise<Ingrediente> {
  // Montamos o registro ANTES da transação: se o nome for inválido, o erro
  // sai daqui, sem abrir transação à toa.
  const novo = novoIngrediente(nome)

  return db.transaction('rw', db.ingredientes, async () => {
    const existente = await buscarIngrediente(nome)
    if (existente) return existente

    // `{ ...novo, id, atualizadoEm }`: um objeto novo com todos os campos de
    // `novo` + o id (UUID gerado aqui, no aparelho) + o carimbo de tempo.
    const ingrediente: Ingrediente = { ...novo, id: novoId(), atualizadoEm: agoraISO() }
    await db.ingredientes.add(ingrediente)
    return ingrediente
  })
}
