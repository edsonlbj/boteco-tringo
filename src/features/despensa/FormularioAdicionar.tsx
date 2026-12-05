/**
 * FormularioAdicionar.tsx — Campo de texto + botão "Adicionar"
 * =============================================================
 * Conceitos novos nesta fase:
 *
 * ESTADO (`useState`): um componente React é uma função que roda de novo a
 * cada mudança. Variáveis comuns "esquecem" o valor entre uma execução e
 * outra. O `useState` guarda um valor que SOBREVIVE entre execuções e, ao
 * ser alterado com a função `set...`, faz o React redesenhar o componente.
 * Analogia: um registrador (flip-flop) dentro do módulo. O resto do
 * componente é lógica combinacional que recalcula a saída a partir dele.
 *   Docs: https://react.dev/learn/state-a-components-memory
 *
 * INPUT CONTROLADO: o valor do <input> vem do estado (`value={texto}`) e
 * cada tecla atualiza o estado (`onChange`). Assim o estado é a "fonte da
 * verdade" e podemos, por exemplo, limpar o campo só com `setTexto('')`.
 *   Docs: https://react.dev/reference/react-dom/components/input#controlling-an-input-with-a-state-variable
 *
 * FORMULÁRIO: usar <form> com `onSubmit` (em vez de só um clique no botão)
 * faz a tecla Enter também enviar, de graça, e é mais acessível.
 *   Docs: https://developer.mozilla.org/pt-BR/docs/Learn/Forms
 */
import { useId, useState, type FormEvent } from 'react'

type FormularioAdicionarProps = {
  /**
   * Chamada com o nome digitado quando o usuário envia o formulário.
   * O componente PAI decide o que fazer (gravar no banco, mostrar aviso).
   * Este componente só cuida do campo de texto: separação de
   * responsabilidades, como um módulo com uma única função bem definida.
   * Devolve uma Promise porque gravar no banco é assíncrono.
   */
  onAdicionar: (nome: string) => Promise<void>
}

export function FormularioAdicionar({ onAdicionar }: FormularioAdicionarProps) {
  // [valor atual, função para mudar o valor] = useState(valor inicial)
  const [texto, setTexto] = useState('')
  // Enquanto grava, desabilitamos o botão para evitar cliques duplos.
  const [enviando, setEnviando] = useState(false)

  // `useId` gera um id único, usado para ligar o <label> ao <input>
  // (htmlFor ↔ id). Isso permite clicar no rótulo para focar o campo e faz
  // leitores de tela anunciarem "Ingrediente, campo de texto".
  // Docs: https://react.dev/reference/react/useId
  const idCampo = useId()

  // `trim()` tira espaços das pontas: "   " não conta como texto.
  const vazio = texto.trim() === ''

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    // Por padrão, enviar um <form> RECARREGA a página (comportamento antigo
    // da web, de quando o formulário ia para um servidor). Cancelamos isso.
    // Docs: https://developer.mozilla.org/pt-BR/docs/Web/API/Event/preventDefault
    evento.preventDefault()
    if (vazio || enviando) return

    setEnviando(true)
    try {
      await onAdicionar(texto)
      setTexto('') // limpa o campo para o próximo ingrediente
    } finally {
      // `finally` roda com ou sem erro: o botão nunca fica travado.
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="flex items-end gap-2">
      <div className="flex-1">
        <label htmlFor={idCampo} className="mb-1 block text-sm font-medium text-stone-700">
          Ingrediente
        </label>
        <input
          id={idCampo}
          type="text"
          value={texto}
          // `evento.target.value` é o texto atual do campo.
          onChange={(evento) => setTexto(evento.target.value)}
          placeholder="Ex.: tomate, ovos, aipim"
          // Desliga o corretor/autocompletar do navegador, que atrapalha aqui.
          autoComplete="off"
          className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-200 focus:outline-none"
        />
      </div>
      <button
        type="submit"
        disabled={vazio || enviando}
        className="rounded-xl bg-orange-700 px-4 py-2 font-semibold text-white hover:bg-orange-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Adicionar
      </button>
    </form>
  )
}
