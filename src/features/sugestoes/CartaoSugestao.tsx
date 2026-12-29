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
 *
 * Fase 5, "Cozinhei!": nos cartões de "Dá para fazer agora", um botão abre
 * uma pequena lista "O que acabou?", com os ingredientes da receita que
 * estão na geladeira. Por que perguntar, em vez de tirar tudo? Porque a
 * quantidade é opcional no app: fazer uma omelete gasta 2 ovos, mas não
 * necessariamente a dúzia inteira. Só o usuário sabe o que acabou.
 *
 * O cartão guarda o estado LOCAL do formulário (aberto? o que está
 * marcado?), mas não grava nada: ao confirmar, chama `onCozinhar`, e quem
 * mexe no banco é a tela (o "pai"). Mesmo padrão do FormularioAdicionar.
 */
import { useState } from 'react'
import type { ReceitaDoCatalogo } from '../../domain/catalogo'
import { formatarNumero, juntarNomes } from '../../domain/receitas'
import type { Sugestao } from '../../domain/sugestoes'
import type { Id, Ingrediente } from '../../domain/tipos'

type CartaoSugestaoProps = {
  sugestao: Sugestao
  /**
   * Opcional: se vier, o cartão mostra o botão "Cozinhei!". Recebe a lista
   * dos ingredientes que ACABARAM (os que o usuário deixou marcados).
   */
  onCozinhar?: (acabou: Ingrediente[]) => Promise<void>
  /** Chamada pelo botão "Salvar nas minhas receitas" (só no catálogo). */
  onSalvar: (receita: ReceitaDoCatalogo) => Promise<void>
}

/**
 * "2 porções · 15 min" (mesmo formato do cartão de receita). No catálogo, o
 * texto da fonte ("6 cookies grandes"), que diz mais do que um número.
 */
function resumo({ receita, catalogo }: Sugestao['receita']): string {
  if (catalogo) return [catalogo.porcoes, catalogo.tempo].filter(Boolean).join(' · ')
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

/**
 * O formulário "O que acabou?". Fica num componente separado porque tem o
 * seu próprio estado (as marcações). Ele só EXISTE enquanto está aberto:
 * fechar desmonta o componente e o estado some junto; abrir de novo começa
 * do zero, com tudo marcado. Isso nos poupa de "resetar" o estado à mão.
 * Docs: https://react.dev/learn/preserving-and-resetting-state
 */
function FormularioCozinhei({
  nomeReceita,
  naGeladeira,
  onConfirmar,
  onCancelar,
}: {
  nomeReceita: string
  naGeladeira: Ingrediente[]
  onConfirmar: (acabou: Ingrediente[]) => Promise<void>
  onCancelar: () => void
}) {
  /**
   * Os ids MARCADOS. Começa com todos: o caso mais comum é a receita gastar
   * o ingrediente. Um `Set` responde "está marcado?" com `has(id)`.
   *
   * ATENÇÃO, estado imutável: para mudar, criamos um Set NOVO (`new
   * Set(anterior)`) em vez de alterar o atual. O React compara o objeto
   * antigo com o novo para saber se algo mudou; se mexêssemos no mesmo Set,
   * ele "não veria" a mudança e não redesenharia.
   * Docs: https://react.dev/learn/updating-objects-in-state
   */
  const [marcados, setMarcados] = useState<Set<Id>>(
    () => new Set(naGeladeira.map((ingrediente) => ingrediente.id)),
  )
  const [enviando, setEnviando] = useState(false)

  function alternar(id: Id) {
    setMarcados((anterior) => {
      const novo = new Set(anterior)
      if (novo.has(id)) novo.delete(id)
      else novo.add(id)
      return novo
    })
  }

  async function confirmar() {
    setEnviando(true)
    try {
      await onConfirmar(naGeladeira.filter((ingrediente) => marcados.has(ingrediente.id)))
    } finally {
      setEnviando(false)
    }
  }

  return (
    // <fieldset> + <legend> agrupam as caixas de marcação com um título,
    // que o leitor de tela anuncia ao entrar no grupo.
    // Docs: https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/fieldset
    <fieldset
      aria-label={`Cozinhei ${nomeReceita}`}
      className="space-y-2 rounded-xl bg-orange-50 p-3 ring-1 ring-orange-200"
    >
      <legend className="sr-only">Cozinhei {nomeReceita}</legend>
      {naGeladeira.length === 0 ? (
        <p className="text-sm text-stone-700">Nada desta receita está na geladeira.</p>
      ) : (
        <>
          <p className="text-sm font-medium text-stone-800">
            O que acabou? Os marcados saem da geladeira.
          </p>
          <ul className="space-y-1">
            {naGeladeira.map((ingrediente) => (
              <li key={ingrediente.id}>
                {/* Um <label> em volta do checkbox: clicar no texto marca. */}
                <label className="flex items-center gap-2 text-stone-800">
                  <input
                    type="checkbox"
                    checked={marcados.has(ingrediente.id)}
                    onChange={() => alternar(ingrediente.id)}
                    className="size-4 accent-orange-700"
                  />
                  {ingrediente.nome}
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={confirmar}
          disabled={enviando}
          className="rounded-xl bg-orange-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-orange-800 disabled:opacity-50"
        >
          Confirmar
        </button>
        <button
          type="button"
          onClick={onCancelar}
          className="rounded-xl px-3 py-1.5 text-sm text-stone-700 hover:bg-white"
        >
          Cancelar
        </button>
      </div>
    </fieldset>
  )
}

export function CartaoSugestao({ sugestao, onCozinhar, onSalvar }: CartaoSugestaoProps) {
  const { receita, ingredientes, catalogo } = sugestao.receita
  // Um Set com os ids que faltam, para marcar cada ingrediente da lista.
  const idsFaltando = new Set(sugestao.faltando.map((ingrediente) => ingrediente.id))
  // O formulário "O que acabou?" está aberto?
  const [cozinhando, setCozinhando] = useState(false)
  // Trava o botão enquanto grava: um toque duplo salvaria duas cópias.
  const [salvando, setSalvando] = useState(false)

  return (
    <article
      aria-label={receita.nome}
      className="space-y-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-orange-100"
    >
      <header>
        <h4 className="text-lg font-semibold text-stone-900">{receita.nome}</h4>
        <p className="text-sm text-stone-600">{resumo(sugestao.receita)}</p>
        {catalogo && (
          <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs text-orange-900">
            Catálogo
          </span>
        )}
      </header>

      {catalogo?.aviso && (
        <p className="text-sm text-amber-900">
          <span aria-hidden="true">⚠️ </span>
          {catalogo.aviso}
        </p>
      )}

      {sugestao.faltando.length > 0 && (
        <p className="text-sm text-amber-900">
          <span className="font-semibold">Falta:</span>{' '}
          {juntarNomes(sugestao.faltando.map((ingrediente) => ingrediente.nome))}
        </p>
      )}

      {sugestao.vencendo.length > 0 && (
        <p className="text-sm text-red-800">
          <span aria-hidden="true">⏰ </span>
          <span className="font-semibold">Vence em breve:</span>{' '}
          {juntarNomes(sugestao.vencendo.map((ingrediente) => ingrediente.nome))}
        </p>
      )}

      {/* <details>: abre e fecha sem JavaScript (veja a Fase 3). */}
      <details className="text-stone-800">
        <summary className="cursor-pointer text-sm font-medium text-orange-800">
          Ver receita
        </summary>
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
        {/* target="_blank" abre em outra aba; rel="noreferrer" não conta ao
            site de destino de onde a pessoa veio.
            Docs: https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/a */}
        {catalogo?.fonte && (
          <a
            href={catalogo.fonte}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-block text-sm font-medium text-orange-800 underline"
          >
            Ver receita original
          </a>
        )}
      </details>

      {/* `onCozinhar &&`: o botão só existe quando a tela pediu por ele. */}
      {onCozinhar &&
        (cozinhando ? (
          <FormularioCozinhei
            nomeReceita={receita.nome}
            naGeladeira={sugestao.naGeladeira}
            onConfirmar={async (acabou) => {
              await onCozinhar(acabou)
              setCozinhando(false)
            }}
            onCancelar={() => setCozinhando(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setCozinhando(true)}
            className="rounded-xl bg-orange-100 px-3 py-1.5 text-sm font-semibold text-orange-900 hover:bg-orange-200"
          >
            <span aria-hidden="true">🍳 </span>Cozinhei!
          </button>
        ))}

      {catalogo && (
        <button
          type="button"
          disabled={salvando}
          onClick={async () => {
            setSalvando(true)
            try {
              await onSalvar({ ...sugestao.receita, catalogo })
            } finally {
              setSalvando(false)
            }
          }}
          className="block rounded-xl px-3 py-1.5 text-sm font-medium text-orange-900 ring-1 ring-orange-200 hover:bg-orange-50 disabled:opacity-50"
        >
          Salvar nas minhas receitas
        </button>
      )}
    </article>
  )
}
