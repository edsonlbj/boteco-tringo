/**
 * TelaReceitas.tsx — A tela "Receitas"
 * =====================================
 * Lista as receitas cadastradas e permite criar, editar e excluir.
 *
 * A tela tem três "modos": a lista, o formulário de receita nova e o
 * formulário de edição. Guardamos o modo atual num estado com o tipo
 * `Modo`, outra UNIÃO DISCRIMINADA (como `ResultadoValidacao` no domain):
 * o campo `tipo` diz qual é o modo, e só o modo 'editando' carrega a
 * receita sendo editada. Assim é impossível, por construção, estar
 * "editando" sem saber QUAL receita.
 * Analogia: o registrador de estado de uma FSM, onde alguns estados
 * carregam dados junto (como um estado "BURST" que guarda o endereço).
 *
 * Os dados vêm do banco com `useLiveQuery` (veja a Fase 2): a lista se
 * atualiza sozinha depois de salvar ou excluir.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { AreaDeAviso, type Aviso } from '../../components/Aviso'
import { restaurarReceita, type ReceitaExcluida } from '../../db/desfazer'
import { listarIngredientes } from '../../db/ingredientes'
import { excluirReceita, listarReceitas, salvarReceita, type ReceitaCompleta } from '../../db/receitas'
import type { RascunhoReceita } from '../../domain/receitas'
import { CartaoReceita } from './CartaoReceita'
import { FormularioReceita } from './FormularioReceita'

type Modo =
  | { tipo: 'lista' }
  | { tipo: 'nova' }
  | { tipo: 'editando'; receita: ReceitaCompleta }

export function TelaReceitas() {
  const receitas = useLiveQuery(listarReceitas)
  // Só precisamos dos nomes, para as sugestões do formulário.
  const ingredientes = useLiveQuery(listarIngredientes)
  const nomesConhecidos = ingredientes?.map((ingrediente) => ingrediente.nome) ?? []

  const [modo, setModo] = useState<Modo>({ tipo: 'lista' })
  const [aviso, setAviso] = useState<Aviso | null>(null)

  async function salvar(rascunho: RascunhoReceita) {
    // Na edição, passamos o id para SUBSTITUIR a receita em vez de criar outra.
    const id = modo.tipo === 'editando' ? modo.receita.receita.id : undefined
    try {
      await salvarReceita(rascunho, id)
      setModo({ tipo: 'lista' })
      setAviso({ tipo: 'sucesso', texto: `Receita "${rascunho.nome}" salva.` })
    } catch {
      // Não esperado (a validação já passou), mas, se o banco falhar, o
      // formulário continua aberto e nada do que foi digitado se perde.
      setAviso({ tipo: 'erro', texto: 'Não foi possível salvar a receita. Tente de novo.' })
    }
  }

  async function excluir(receita: ReceitaCompleta) {
    const excluida = await excluirReceita(receita)
    setAviso({
      tipo: 'info',
      texto: `Receita "${receita.receita.nome}" excluída.`,
      // A foto da receita fica guardada nesta função até o aviso sumir.
      acao: { rotulo: 'Desfazer', executar: () => desfazer(excluida) },
    })
  }

  async function desfazer(excluida: ReceitaExcluida) {
    const { nome } = excluida.receita
    try {
      await restaurarReceita(excluida)
      setAviso({ tipo: 'sucesso', texto: `Receita "${nome}" recuperada.` })
    } catch {
      setAviso({ tipo: 'erro', texto: `Não foi possível recuperar a receita "${nome}".` })
    }
  }

  function abrirFormulario(novoModo: Modo) {
    setAviso(null) // um aviso antigo não faz sentido com o formulário aberto
    setModo(novoModo)
  }

  return (
    <section aria-labelledby="titulo-receitas" className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="titulo-receitas" className="text-xl font-bold text-stone-900">
            📖 Receitas
          </h2>
          <p className="text-sm text-stone-600">Guarde suas receitas e os ingredientes de cada uma.</p>
        </div>
        {modo.tipo === 'lista' && (
          <button
            type="button"
            onClick={() => abrirFormulario({ tipo: 'nova' })}
            className="shrink-0 rounded-xl bg-orange-700 px-4 py-2 font-semibold text-white hover:bg-orange-800"
          >
            Nova receita
          </button>
        )}
      </div>

      <AreaDeAviso aviso={aviso} />

      {modo.tipo !== 'lista' ? (
        <FormularioReceita
          // A `key` muda de receita para receita. Quando a key muda, o React
          // descarta o formulário antigo e cria um novo, com o estado
          // inicial certo. Sem ela, editar a receita A, cancelar e editar a
          // B poderia reaproveitar os campos de A.
          // Docs: https://react.dev/learn/preserving-and-resetting-state#option-2-resetting-state-with-a-key
          key={modo.tipo === 'editando' ? modo.receita.receita.id : 'nova'}
          inicial={modo.tipo === 'editando' ? modo.receita : undefined}
          nomesConhecidos={nomesConhecidos}
          onSalvar={salvar}
          onCancelar={() => setModo({ tipo: 'lista' })}
        />
      ) : receitas === undefined ? (
        <p className="text-stone-500">Carregando...</p>
      ) : receitas.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-center text-stone-600 shadow-sm ring-1 ring-orange-100">
          Nenhuma receita ainda. Toque em "Nova receita" para cadastrar a primeira.
        </p>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-stone-600">
            {receitas.length} {receitas.length === 1 ? 'receita' : 'receitas'}
          </p>
          {receitas.map((receita) => (
            <CartaoReceita
              key={receita.receita.id}
              receita={receita}
              onEditar={() => abrirFormulario({ tipo: 'editando', receita })}
              onExcluir={() => excluir(receita)}
            />
          ))}
        </div>
      )}
    </section>
  )
}
