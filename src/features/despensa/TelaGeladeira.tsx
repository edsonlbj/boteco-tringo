/**
 * TelaGeladeira.tsx — A tela "Minha geladeira"
 * =============================================
 * Mostra os ingredientes que o usuário tem, permite adicionar e remover.
 *
 * De onde vêm os dados? Do banco (IndexedDB), pelo hook `useLiveQuery` do
 * pacote dexie-react-hooks. Ele faz duas coisas:
 *   1. executa a consulta (`listarDespensa`) e devolve o resultado;
 *   2. "observa" as tabelas que a consulta leu e, quando ALGUÉM grava nelas,
 *      roda a consulta de novo e redesenha a tela.
 * Por isso, depois de adicionar ou remover, não precisamos avisar a lista:
 * ela se atualiza sozinha. Analogia: a lista é um monitor/observer ligado
 * ao barramento de escrita da memória, reagindo a cada escrita.
 *
 * Enquanto a primeira consulta não termina, `useLiveQuery` devolve
 * `undefined`: é o momento de mostrar "Carregando...".
 *
 * Docs:
 *   useLiveQuery:    https://dexie.org/docs/dexie-react-hooks/useLiveQuery()
 *   Hooks em geral:  https://react.dev/reference/react/hooks
 *   Renderizar listas: https://react.dev/learn/rendering-lists
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { adicionarNaDespensa, listarDespensa, removerDaDespensa } from '../../db/despensa'
import type { Id } from '../../domain/tipos'
import { AreaDeAviso, type Aviso } from '../../components/Aviso'
import { FormularioAdicionar } from './FormularioAdicionar'

export function TelaGeladeira() {
  const itens = useLiveQuery(listarDespensa)
  // `Aviso | null`: ou há um aviso, ou não há nenhum (null).
  const [aviso, setAviso] = useState<Aviso | null>(null)

  async function adicionar(nome: string) {
    try {
      const { ingrediente, jaEstava } = await adicionarNaDespensa(nome)
      setAviso(
        jaEstava
          ? { tipo: 'info', texto: `${ingrediente.nome} já está na sua geladeira.` }
          : { tipo: 'sucesso', texto: `${ingrediente.nome} foi para a geladeira.` },
      )
    } catch {
      // A única falha esperada é um nome sem letras nem números ("!!!").
      setAviso({ tipo: 'erro', texto: 'Digite um nome com letras ou números.' })
    }
  }

  async function remover(itemId: Id, nome: string) {
    await removerDaDespensa(itemId)
    setAviso({ tipo: 'info', texto: `${nome} saiu da geladeira.` })
  }

  return (
    // `aria-labelledby` dá à seção o nome do título dela, para leitores de tela.
    <section aria-labelledby="titulo-geladeira" className="space-y-4">
      <div>
        <h2 id="titulo-geladeira" className="text-xl font-bold text-stone-900">
          🧊 Minha geladeira
        </h2>
        <p className="text-sm text-stone-600">
          Sal, água, óleo e açúcar contam como sempre disponíveis.
        </p>
      </div>

      <FormularioAdicionar onAdicionar={adicionar} />

      {/* Área de avisos, compartilhada com a tela de receitas (components/Aviso.tsx). */}
      <AreaDeAviso aviso={aviso} />

      {/*
        Três situações possíveis, escolhidas com o operador ternário
        (condição ? A : B), encadeado:
          - ainda carregando (itens === undefined)
          - geladeira vazia
          - lista de itens
      */}
      {itens === undefined ? (
        <p className="text-stone-500">Carregando...</p>
      ) : itens.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-center text-stone-600 shadow-sm ring-1 ring-orange-100">
          Sua geladeira está vazia. Adicione o primeiro ingrediente acima.
        </p>
      ) : (
        <>
          {/* <>...</> é um "Fragment": agrupa elementos sem criar uma div extra. */}
          <p className="text-sm text-stone-600">
            {itens.length} {itens.length === 1 ? 'ingrediente' : 'ingredientes'}
          </p>
          <ul aria-label="Ingredientes na geladeira" className="space-y-2">
            {itens.map(({ item, ingrediente }) => (
              // A `key` deve ser estável e única: o id do item no banco.
              <li
                key={item.id}
                className="flex items-center justify-between rounded-xl bg-white px-4 py-2 shadow-sm ring-1 ring-orange-100"
              >
                <span className="text-stone-800">
                  {ingrediente.nome}
                  {ingrediente.basico && (
                    <span className="ml-2 rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600">
                      básico
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => remover(item.id, ingrediente.nome)}
                  // O texto visível é só "Remover"; o aria-label diz O QUÊ
                  // remover, para leitores de tela (e para os testes).
                  aria-label={`Remover ${ingrediente.nome}`}
                  className="rounded-lg px-2 py-1 text-sm text-red-700 hover:bg-red-50"
                >
                  Remover
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
