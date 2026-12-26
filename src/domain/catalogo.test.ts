/**
 * catalogo.test.ts — Confere os DADOS do catálogo de receitas
 * ============================================================
 * Aqui não testamos uma função, e sim os arquivos de Receitas/. Eles são
 * editados à mão, então um erro de digitação ("coler de sopa", um id
 * repetido) passaria despercebido até alguém ver a receita quebrada no app.
 * Analogia: checar o conteúdo de uma ROM antes de gravá-la no chip.
 *
 * Formato e regras: docs/catalogo.md
 */
import { describe, expect, it } from 'vitest'
// O Vite (e o Vitest) sabem importar JSON como se fosse um módulo.
// Docs: https://vite.dev/guide/features.html#json
import fontes from '../../Receitas/fontes.json'
import receitasJson from '../../Receitas/receitas.json'
import { chaveDoIngrediente } from './ingredientes'

type Item = { nome: string; quantidade?: number; unidade?: string; opcional?: boolean }
type ReceitaDoArquivo = {
  id: string
  titulo: string
  noCatalogo: boolean
  incompleta: boolean
  aviso: string | null
  ingredientes: { grupo?: string; texto: string; itens?: Item[] }[]
}

const receitas: ReceitaDoArquivo[] = receitasJson
const doCatalogo = receitas.filter((r) => r.noCatalogo)
/** Todos os itens do catálogo, com o id da receita para a mensagem de erro. */
const itens = doCatalogo.flatMap((r) =>
  r.ingredientes.flatMap((linha) => (linha.itens ?? []).map((item) => ({ receita: r.id, ...item }))),
)

/** Unidades aceitas, sempre no singular. Uma nova entra aqui de propósito. */
const UNIDADES = new Set([
  'g', 'kg', 'ml', 'xícara',
  'colher', 'colher de sopa', 'colher de chá', 'colher de sobremesa',
  'pitada', 'fio', 'a gosto',
  'dente', 'cabeça', 'fatia', 'espiga', 'ramo', 'lata', 'gema', 'raspas', 'grãos',
  'ml de suco', 'colher de sopa de suco', 'g cozido', 'g por unidade',
])

describe('dados do catálogo', () => {
  it('tem ids únicos', () => {
    expect(new Set(receitas.map((r) => r.id)).size).toBe(receitas.length)
  })

  it('separa os ingredientes de todas as linhas das receitas do catálogo', () => {
    const semSeparar = doCatalogo.filter((r) => r.ingredientes.some((l) => l.itens === undefined))
    expect(semSeparar.map((r) => r.id)).toEqual([])
  })

  it('tem pelo menos um ingrediente obrigatório e não básico por receita', () => {
    // Sem nenhum, o app diria "dá para fazer agora" com a geladeira vazia.
    const basicos = new Set(['sal', 'água', 'óleo', 'açúcar'].map(chaveDoIngrediente))
    const vazias = doCatalogo.filter(
      (r) =>
        !itens.some(
          (i) => i.receita === r.id && !i.opcional && !basicos.has(chaveDoIngrediente(i.nome)),
        ),
    )
    expect(vazias.map((r) => r.id)).toEqual([])
  })

  it('escreve cada ingrediente sempre do mesmo jeito', () => {
    // "Tomate" e "tomates" têm a mesma chave: seriam o mesmo ingrediente
    // escrito de duas formas.
    const nomes = [...new Set(itens.map((i) => i.nome))]
    expect(nomes.filter((nome) => chaveDoIngrediente(nome) === '')).toEqual([])
    expect(new Set(nomes.map(chaveDoIngrediente)).size).toBe(nomes.length)
  })

  it('usa quantidades positivas e unidades conhecidas', () => {
    const invalidos = itens.filter(
      (i) =>
        (i.quantidade !== undefined && !(i.quantidade > 0)) ||
        (i.unidade !== undefined && !UNIDADES.has(i.unidade)),
    )
    expect(invalidos).toEqual([])
  })

  it('explica o que falta em toda receita incompleta', () => {
    expect(receitas.filter((r) => r.incompleta !== (r.aviso !== null)).map((r) => r.id)).toEqual([])
  })

  it('só tem links de receitas que existem', () => {
    const ids = new Set(receitas.map((r) => r.id))
    expect(fontes.filter((f) => !ids.has(f.id) || !f.url.startsWith('https://'))).toEqual([])
  })
})
