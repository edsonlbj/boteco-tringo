/**
 * MenuPrincipal.tsx — O botão de três traços (☰) e o menu que ele abre
 * =====================================================================
 * As abas ficam para o que se usa o tempo todo (geladeira, receitas...). O
 * que se abre de vez em quando, como a Conta, mora aqui, no canto superior
 * esquerdo. Esse botão é conhecido como "menu hambúrguer".
 *
 * O padrão de acessibilidade é o "disclosure" (mostrar/esconder): um botão
 * comum com `aria-expanded`, que diz ao leitor de tela se o conteúdo está
 * aberto. NÃO usamos role="menu": apesar do nome, ele é para menus de
 * programas de desktop e obrigaria a tratar as setas do teclado.
 * Docs: https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/
 *
 * O componente não conhece as telas do App: recebe a lista de itens e avisa
 * qual foi escolhido. Analogia: um módulo parametrizado, com a lista na
 * entrada e um pulso de "escolhido" na saída.
 */
import { useEffect, useRef, useState } from 'react'

/**
 * `<Id extends string>` é um tipo GENÉRICO, parecido com um `parameter type`
 * do SystemVerilog: quem usa o componente define quais ids existem, e o
 * TypeScript garante que `aoEscolher` só recebe um deles.
 * Docs: https://www.typescriptlang.org/docs/handbook/2/generics.html
 */
type Props<Id extends string> = {
  itens: readonly { id: Id; emoji: string; rotulo: string }[]
  /** O id da tela aberta (pode ser uma que não está neste menu). */
  atual: string
  aoEscolher: (id: Id) => void
}

export function MenuPrincipal<Id extends string>({ itens, atual, aoEscolher }: Props<Id>) {
  const [aberto, setAberto] = useState(false)
  /**
   * `useRef` guarda uma referência ao elemento real da página (DOM). Aqui
   * servem para saber se um toque foi fora do menu e para devolver o foco.
   * Docs: https://react.dev/learn/manipulating-the-dom-with-refs
   */
  const caixa = useRef<HTMLElement>(null)
  const botao = useRef<HTMLButtonElement>(null)

  function fechar() {
    setAberto(false)
    // O item focado some junto com o menu. Sem isto, quem usa teclado
    // perderia o lugar e voltaria para o começo da página.
    botao.current?.focus()
  }

  /**
   * Com o menu aberto, um toque fora dele ou a tecla Esc o fecham. Esses
   * eventos acontecem fora do componente, então escutamos o documento
   * inteiro, mas só enquanto o menu está aberto: a função devolvida
   * (cleanup) desliga os dois "monitores" quando ele fecha.
   * Docs: https://react.dev/reference/react/useEffect#connecting-to-an-external-system
   */
  useEffect(() => {
    if (!aberto) return

    function aoTocar(evento: PointerEvent) {
      // Um toque no próprio botão ☰ não conta como "fora": ele já alterna.
      if (!caixa.current?.contains(evento.target as Node)) setAberto(false)
    }
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === 'Escape') fechar()
    }

    document.addEventListener('pointerdown', aoTocar)
    document.addEventListener('keydown', aoTeclar)
    return () => {
      document.removeEventListener('pointerdown', aoTocar)
      document.removeEventListener('keydown', aoTeclar)
    }
  }, [aberto])

  return (
    // `relative` faz deste <nav> a origem das coordenadas do painel, que é
    // `absolute`: ele flutua sobre a página sem empurrar o que está embaixo.
    // Docs: https://tailwindcss.com/docs/position
    <nav ref={caixa} aria-label="Menu" className="relative">
      <button
        ref={botao}
        type="button"
        onClick={() => setAberto(!aberto)}
        aria-expanded={aberto}
        // O botão só tem um desenho; o aria-label é o nome dele.
        aria-label="Menu"
        className="flex size-11 items-center justify-center rounded-xl text-stone-700 hover:bg-orange-100"
      >
        {/* Os três traços, em SVG: cada "M x y h 16" é uma linha horizontal.
            Docs: https://developer.mozilla.org/pt-BR/docs/Web/SVG/Tutorials/SVG_from_scratch/Paths */}
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-7 stroke-current stroke-2"
          strokeLinecap="round"
        >
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      {aberto && (
        <ul className="absolute top-full left-0 z-20 mt-1 w-48 rounded-2xl bg-white p-1 shadow-lg ring-1 ring-orange-100">
          {itens.map(({ id, emoji, rotulo }) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => {
                  aoEscolher(id)
                  fechar()
                }}
                aria-current={atual === id ? 'page' : undefined}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left font-medium text-stone-700 hover:bg-orange-50 aria-[current=page]:bg-orange-700 aria-[current=page]:text-white"
              >
                <span aria-hidden="true" className="text-lg">
                  {emoji}
                </span>
                {rotulo}
              </button>
            </li>
          ))}
        </ul>
      )}
    </nav>
  )
}
