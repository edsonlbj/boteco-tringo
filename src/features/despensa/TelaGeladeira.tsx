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
 * Fase 5: cada item ganhou um campo de VALIDADE (um <input type="date">) e um
 * selo colorido ("vence amanhã", "venceu ontem"...). Quem decide o texto e a
 * cor é a função pura `estadoDaValidade` (domain/validade.ts); esta tela só
 * desenha. Para isso a tela precisa saber a data de HOJE, e ela é lida dentro
 * da consulta (`carregarGeladeira`), pelo mesmo motivo explicado em
 * TelaSugestoes.tsx: o corpo de um componente deve ser puro.
 *
 * Docs:
 *   useLiveQuery:    https://dexie.org/docs/dexie-react-hooks/useLiveQuery()
 *   Hooks em geral:  https://react.dev/reference/react/hooks
 *   Renderizar listas: https://react.dev/learn/rendering-lists
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import {
  adicionarNaDespensa,
  definirValidade,
  listarDespensa,
  removerDaDespensa,
} from '../../db/despensa'
import { restaurarNaDespensa, type DespensaRemovida } from '../../db/desfazer'
import type { Id } from '../../domain/tipos'
import { estadoDaValidade, paraDataISO, type SituacaoValidade } from '../../domain/validade'
import { AreaDeAviso, type Aviso } from '../../components/Aviso'
import { FormularioAdicionar } from './FormularioAdicionar'

/** Lê a despensa e a data de hoje juntas (veja o comentário no topo). */
async function carregarGeladeira() {
  return { itens: await listarDespensa(), hoje: paraDataISO(new Date()) }
}

/**
 * Cores do selo de validade por situação (dados separados da apresentação,
 * como em components/Aviso.tsx). O `Record` obriga a ter uma cor para cada
 * situação: se surgir uma nova em domain/validade.ts, o compilador avisa.
 */
const COR_DA_SITUACAO: Record<SituacaoValidade, string> = {
  vencido: 'bg-red-100 text-red-800',
  'vence-em-breve': 'bg-amber-100 text-amber-900',
  ok: 'bg-stone-100 text-stone-600',
}

export function TelaGeladeira() {
  // `undefined` enquanto carrega; depois, { itens, hoje }.
  const dados = useLiveQuery(carregarGeladeira)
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
    const removida = await removerDaDespensa(itemId)
    // Clique duplo: o segundo não achou nada. Sem este teste, ele trocaria o
    // "Desfazer" bom por um que não devolve nada.
    if (removida.itens.length === 0) return
    setAviso({
      tipo: 'info',
      texto: `${nome} saiu da geladeira.`,
      // A função "lembra" de `removida` e `nome` mesmo depois que `remover`
      // termina: é uma CLOSURE. A foto vive só dentro dela e some junto com o
      // aviso, sem precisar de mais um estado na tela.
      // Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Guide/Closures
      acao: { rotulo: 'Desfazer', executar: () => desfazer(removida, nome) },
    })
  }

  async function desfazer(removida: DespensaRemovida, nome: string) {
    try {
      await restaurarNaDespensa(removida)
      setAviso({ tipo: 'sucesso', texto: `${nome} voltou para a geladeira.` })
    } catch {
      setAviso({ tipo: 'erro', texto: `Não foi possível devolver ${nome} à geladeira.` })
    }
  }

  /**
   * O <input type="date"> entrega o valor já no formato ISO "AAAA-MM-DD"
   * (o mesmo que guardamos!), ou '' quando o usuário apaga a data. Por
   * isso '' vira `undefined` ("sem validade").
   * Docs: https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/input/date
   */
  async function mudarValidade(itemId: Id, valor: string) {
    await definirValidade(itemId, valor === '' ? undefined : valor)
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
          - ainda carregando (dados === undefined)
          - geladeira vazia
          - lista de itens
      */}
      {/*
        Depois do teste `dados === undefined ? ... :`, o TypeScript SABE que,
        nos outros ramos, `dados` existe ("narrowing", estreitamento de tipo).
        Docs: https://www.typescriptlang.org/docs/handbook/2/narrowing.html
      */}
      {dados === undefined ? (
        <p className="text-stone-500">Carregando...</p>
      ) : dados.itens.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-center text-stone-600 shadow-sm ring-1 ring-orange-100">
          Sua geladeira está vazia. Adicione o primeiro ingrediente acima.
        </p>
      ) : (
        <>
          {/* <>...</> é um "Fragment": agrupa elementos sem criar uma div extra. */}
          <p className="text-sm text-stone-600">
            {dados.itens.length} {dados.itens.length === 1 ? 'ingrediente' : 'ingredientes'}
          </p>
          <ul aria-label="Ingredientes na geladeira" className="space-y-2">
            {dados.itens.map(({ item, ingrediente }) => {
              const estado = estadoDaValidade(item.validade, dados.hoje)
              return (
                // A `key` deve ser estável e única: o id do item no banco.
                <li
                  key={item.id}
                  className="space-y-1 rounded-xl bg-white px-4 py-2 shadow-sm ring-1 ring-orange-100"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-stone-800">
                      {ingrediente.nome}
                      {ingrediente.basico && (
                        <span className="ml-2 rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600">
                          básico
                        </span>
                      )}
                      {estado && (
                        <span
                          className={`ml-2 rounded-full px-2 py-0.5 text-xs ${COR_DA_SITUACAO[estado.situacao]}`}
                        >
                          {estado.texto}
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
                  </div>
                  {/*
                    Básicos (sal, água...) não precisam de validade: o app os
                    considera sempre disponíveis.
                    O campo é CONTROLADO pelo banco: o `value` vem do item, e
                    cada mudança grava direto (o useLiveQuery redesenha). Não
                    há botão "salvar".
                  */}
                  {!ingrediente.basico && (
                    <label className="flex items-center gap-2 text-sm text-stone-600">
                      Validade
                      <input
                        type="date"
                        value={item.validade ?? ''}
                        onChange={(evento) => mudarValidade(item.id, evento.target.value)}
                        // O rótulo visível é "Validade"; o aria-label diz de quê.
                        aria-label={`Validade de ${ingrediente.nome}`}
                        className="rounded-lg border border-stone-300 bg-white px-2 py-0.5 text-stone-900"
                      />
                    </label>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
