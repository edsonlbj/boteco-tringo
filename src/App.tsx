/**
 * App.tsx — Componente principal
 * ===============================
 * No React, a interface é montada com COMPONENTES: funções que recebem dados
 * e devolvem "o que deve aparecer na tela" (em JSX).
 *
 * Analogia com hardware: um componente é como um módulo; você o instancia
 * dentro de outros (<Secao ... />) e passa "portas" de entrada chamadas
 * PROPS. Quando as entradas mudam, o React "re-renderiza" a saída.
 *
 * Na Fase 2 o App mostra a tela "Minha geladeira" (TelaGeladeira) e, abaixo,
 * as seções que ainda vão chegar. Quando houver mais de uma tela pronta
 * (Fase 3), entra uma navegação entre elas.
 *
 * Tutorial oficial (excelente, comece por aqui):
 *   https://react.dev/learn
 */

import { TelaGeladeira } from './features/despensa/TelaGeladeira'

// `type` define o FORMATO de um dado (só existe para o TypeScript; some no
// JavaScript final). Aqui descrevemos as props que o componente Secao recebe.
// Docs: https://www.typescriptlang.org/docs/handbook/2/objects.html
type SecaoProps = {
  emoji: string
  titulo: string
  descricao: string
  fase: number
}

/**
 * Um cartão que descreve uma seção futura do app.
 * Usa <h3> porque fica abaixo do título "Em breve" (<h2>): os níveis de
 * título formam um sumário da página, como um índice de capítulos.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/Heading_Elements
 * Repare na "desestruturação" `{ emoji, titulo, ... }`: pega cada campo do
 * objeto de props direto em uma variável.
 */
function Secao({ emoji, titulo, descricao, fase }: SecaoProps) {
  return (
    // `className` (e não `class`) porque `class` é palavra reservada em JS.
    // As classes são do Tailwind: rounded-2xl = cantos arredondados,
    // p-4 = padding, shadow-sm = sombra leve, etc.
    <li className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-orange-100">
      <div className="flex items-center gap-3">
        {/* Chaves { } no JSX = "aqui vai uma expressão JavaScript". */}
        <span className="text-3xl" aria-hidden="true">
          {emoji}
        </span>
        <div>
          <h3 className="font-semibold text-stone-800">{titulo}</h3>
          <p className="text-sm text-stone-600">{descricao}</p>
        </div>
      </div>
      <p className="mt-2 text-xs font-medium text-orange-700">Chega na fase {fase}</p>
    </li>
  )
}

/**
 * Dados das seções. Mantê-los numa lista separada da apresentação é uma boa
 * prática: para adicionar uma seção, mexemos só nos dados, não no layout.
 */
const secoesFuturas: SecaoProps[] = [
  {
    emoji: '📖',
    titulo: 'Receitas',
    descricao: 'Guarde suas receitas e os ingredientes de cada uma.',
    fase: 3,
  },
  {
    emoji: '✨',
    titulo: 'Sugestões',
    descricao: 'Descubra o que dá para cozinhar agora (ou quase).',
    fase: 4,
  },
]

// `export default` permite que outros arquivos façam `import App from './App'`.
export default function App() {
  return (
    // min-h-dvh = altura mínima de 100% da tela do dispositivo.
    <div className="min-h-dvh bg-orange-50">
      {/* mx-auto + max-w-md = centraliza e limita a largura (fica bom no celular e no PC). */}
      <main className="mx-auto max-w-md space-y-10 px-4 py-8">
        <header className="flex items-center gap-3">
          <img src="/icon.svg" alt="" className="size-12" />
          <div>
            <h1 className="text-2xl font-bold text-stone-900">Boteco Tringo</h1>
            <p className="text-sm text-stone-600">
              Diga o que tem na geladeira e descubra o que cozinhar.
            </p>
          </div>
        </header>

        {/* Componente da tela, instanciado como um módulo sem portas (sem props). */}
        <TelaGeladeira />

        <section aria-labelledby="titulo-em-breve">
          <h2 id="titulo-em-breve" className="mb-3 text-lg font-semibold text-stone-800">
            Em breve
          </h2>
          <ul className="space-y-3">
            {/*
              .map() transforma cada item da lista em um componente.
              A prop especial `key` ajuda o React a identificar cada item
              quando a lista muda. Docs: https://react.dev/learn/rendering-lists
              O `{...secao}` ("spread") passa todos os campos como props.
            */}
            {secoesFuturas.map((secao) => (
              <Secao key={secao.titulo} {...secao} />
            ))}
          </ul>
        </section>
      </main>
    </div>
  )
}
