/**
 * CartaoSugestao.tsx — Uma receita sugerida
 * ==========================================
 * Mostra o nome da receita, o resumo (porções e tempo), o que falta (se
 * faltar algo) e o que está perto de vencer. Em "Ver receita", a lista de
 * ingredientes com uma marca de "tem" / "falta" e o modo de preparo.
 *
 * É um componente só de APRESENTAÇÃO: recebe uma `Sugestao` já calculada
 * pelo domain e a desenha. Não sabe nada de banco nem de algoritmo.
 * Analogia: um módulo de saída (display) que só decodifica o que recebe nas
 * portas, sem lógica de decisão.
 */
import { formatarNumero } from '../../domain/receitas'
import type { Sugestao } from '../../domain/sugestoes'

type CartaoSugestaoProps = {
  sugestao: Sugestao
}

/**
 * Junta nomes numa frase: ["ovo"] → "ovo"; ["ovo", "leite"] → "ovo e leite";
 * ["a", "b", "c"] → "a, b e c". `Intl.ListFormat` já sabe fazer isso em
 * português, incluindo o "e" no lugar certo.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Intl/ListFormat
 */
const FORMATO_LISTA = new Intl.ListFormat('pt-BR', { style: 'long', type: 'conjunction' })

/** "2 porções · 15 min" (mesmo formato do cartão de receita). */
function resumo({ receita }: Sugestao['receita']): string {
  const porcoes = `${receita.porcoes} ${receita.porcoes === 1 ? 'porção' : 'porções'}`
  return receita.tempo === undefined ? porcoes : `${porcoes} · ${receita.tempo} min`
}

/**
 * A marca de cada ingrediente na lista:
 *   ❌ obrigatório que falta;
 *   ▫️ opcional (não conta para a sugestão; o cartão nem sabe se você tem);
 *   ✅ obrigatório que você tem, ou básico (sal, água...: sempre à mão).
 */
function marca(falta: boolean, opcional: boolean | undefined): string {
  if (falta) return '❌ '
  if (opcional) return '▫️ '
  return '✅ '
}

export function CartaoSugestao({ sugestao }: CartaoSugestaoProps) {
  const { receita, ingredientes } = sugestao.receita
  // Um Set com os ids que faltam, para marcar cada ingrediente da lista.
  const idsFaltando = new Set(sugestao.faltando.map((ingrediente) => ingrediente.id))

  return (
    <article
      aria-label={receita.nome}
      className="space-y-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-orange-100"
    >
      <header>
        <h4 className="text-lg font-semibold text-stone-900">{receita.nome}</h4>
        <p className="text-sm text-stone-600">{resumo(sugestao.receita)}</p>
      </header>

      {sugestao.faltando.length > 0 && (
        <p className="text-sm text-amber-900">
          <span className="font-semibold">Falta:</span>{' '}
          {FORMATO_LISTA.format(sugestao.faltando.map((ingrediente) => ingrediente.nome))}
        </p>
      )}

      {sugestao.vencendo.length > 0 && (
        <p className="text-sm text-red-800">
          <span aria-hidden="true">⏰ </span>
          <span className="font-semibold">Vence em breve:</span>{' '}
          {FORMATO_LISTA.format(sugestao.vencendo.map((ingrediente) => ingrediente.nome))}
        </p>
      )}

      {/* <details>: abre e fecha sem JavaScript (veja a Fase 3). */}
      <details className="text-stone-800">
        <summary className="cursor-pointer text-sm font-medium text-orange-800">Ver receita</summary>
        <ul aria-label={`Ingredientes de ${receita.nome}`} className="mt-2 space-y-0.5">
          {ingredientes.map(({ ingrediente, uso }) => {
            const falta = idsFaltando.has(ingrediente.id)
            return (
              <li key={ingrediente.id} className={falta ? 'text-amber-900' : undefined}>
                {/*
                  O emoji é decorativo (aria-hidden). Para o leitor de tela,
                  o texto "(falta)" diz a mesma coisa. Assim a informação não
                  depende só de cor ou de símbolo (regra de acessibilidade).
                  Docs: https://developer.mozilla.org/pt-BR/docs/Web/Accessibility/ARIA/Attributes/aria-hidden
                */}
                <span aria-hidden="true">{marca(falta, uso.opcional)}</span>
                {ingrediente.nome}
                {uso.quantidade !== undefined && (
                  <span className="text-stone-600">
                    {' '}
                    — {formatarNumero(uso.quantidade)}
                    {uso.unidade && ` ${uso.unidade}`}
                  </span>
                )}
                {uso.quantidade === undefined && uso.unidade && (
                  <span className="text-stone-600"> — {uso.unidade}</span>
                )}
                {uso.opcional && <span className="text-sm text-stone-500"> (opcional)</span>}
                {falta && <span className="text-sm font-medium"> (falta)</span>}
              </li>
            )
          })}
        </ul>
        {receita.modoPreparo !== '' && (
          <p className="mt-2 whitespace-pre-line">{receita.modoPreparo}</p>
        )}
      </details>
    </article>
  )
}
