/**
 * CartaoReceita.tsx — Uma receita na lista: resumo, ingredientes e ações
 * =======================================================================
 * Mostra os dados de UMA receita e oferece "Editar" e "Excluir".
 *
 * A exclusão pede CONFIRMAÇÃO, porque apagar uma receita perde tudo o que o
 * usuário digitou. Em vez da caixa `window.confirm()` do navegador (feia,
 * bloqueia a página e não pode ser estilizada), o próprio cartão troca os
 * botões por "Excluir de vez" / "Cancelar". Isso é um pequeno estado LOCAL
 * do cartão (`confirmando`): só ele precisa saber disso.
 * Analogia: uma pequena FSM dentro do módulo, com dois estados (normal →
 * confirmando → normal).
 */
import { useState } from 'react'
import type { ReceitaCompleta } from '../../db/receitas'
import { formatarNumero } from '../../domain/receitas'

type CartaoReceitaProps = {
  receita: ReceitaCompleta
  onEditar: () => void
  onExcluir: () => Promise<void>
}

/**
 * "1 porção" / "4 porções" e, se houver tempo, "· 30 min".
 * Uma função pura e pequena, fácil de ler, em vez de lógica no meio do JSX.
 */
function resumo({ receita }: ReceitaCompleta): string {
  const porcoes = `${receita.porcoes} ${receita.porcoes === 1 ? 'porção' : 'porções'}`
  return receita.tempo === undefined ? porcoes : `${porcoes} · ${receita.tempo} min`
}

export function CartaoReceita({ receita, onEditar, onExcluir }: CartaoReceitaProps) {
  const [confirmando, setConfirmando] = useState(false)
  const nome = receita.receita.nome

  return (
    // <article>: um conteúdo independente (como um post ou um cartão).
    // `aria-label` dá a ele o nome da receita; os testes o acham por aí.
    // Docs: https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/article
    <article aria-label={nome} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-orange-100">
      <header>
        <h3 className="text-lg font-semibold text-stone-900">{nome}</h3>
        <p className="text-sm text-stone-600">{resumo(receita)}</p>
        {receita.receita.tags.length > 0 && (
          <ul aria-label="Etiquetas" className="mt-1 flex flex-wrap gap-1">
            {receita.receita.tags.map((tag) => (
              <li key={tag} className="rounded-full bg-orange-100 px-2 py-0.5 text-xs text-orange-900">
                {tag}
              </li>
            ))}
          </ul>
        )}
      </header>

      <ul aria-label={`Ingredientes de ${nome}`} className="list-disc space-y-0.5 pl-5 text-stone-800">
        {receita.ingredientes.map(({ ingrediente, uso }) => (
          <li key={ingrediente.id}>
            {ingrediente.nome}
            {uso.quantidade !== undefined && (
              <span className="text-stone-600">
                {' '}
                — {formatarNumero(uso.quantidade)}
                {uso.unidade && ` ${uso.unidade}`}
              </span>
            )}
            {/* Unidade sem quantidade ("a gosto", "pitada") também aparece. */}
            {uso.quantidade === undefined && uso.unidade && (
              <span className="text-stone-600"> — {uso.unidade}</span>
            )}
            {uso.opcional && <span className="text-sm text-stone-500"> (opcional)</span>}
          </li>
        ))}
      </ul>

      {/*
        <details>/<summary>: um bloco que abre e fecha sozinho, nativo do
        HTML, sem JavaScript nem estado. Bom para esconder o modo de preparo,
        que pode ser longo, até o usuário pedir.
        `whitespace-pre-line` preserva as quebras de linha digitadas.
        Docs: https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/details
      */}
      {receita.receita.modoPreparo !== '' && (
        <details className="text-stone-800">
          <summary className="cursor-pointer text-sm font-medium text-orange-800">
            Modo de preparo
          </summary>
          <p className="mt-2 whitespace-pre-line">{receita.receita.modoPreparo}</p>
        </details>
      )}

      <div className="flex justify-end gap-2">
        {confirmando ? (
          <>
            <span className="mr-auto self-center text-sm text-stone-700">Excluir esta receita?</span>
            <button
              type="button"
              onClick={() => setConfirmando(false)}
              className="rounded-lg px-3 py-1 text-sm text-stone-700 hover:bg-stone-100"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={onExcluir}
              aria-label={`Excluir ${nome} de vez`}
              className="rounded-lg bg-red-700 px-3 py-1 text-sm font-semibold text-white hover:bg-red-800"
            >
              Excluir de vez
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onEditar}
              aria-label={`Editar ${nome}`}
              className="rounded-lg px-3 py-1 text-sm text-orange-800 hover:bg-orange-50"
            >
              Editar
            </button>
            <button
              type="button"
              onClick={() => setConfirmando(true)}
              aria-label={`Excluir ${nome}`}
              className="rounded-lg px-3 py-1 text-sm text-red-700 hover:bg-red-50"
            >
              Excluir
            </button>
          </>
        )}
      </div>
    </article>
  )
}
