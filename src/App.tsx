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
 * O App tem três telas, "Geladeira", "Receitas" (Fase 3) e "Sugestões"
 * (Fase 4), e uma barra de navegação para alternar entre elas. Abaixo, a
 * seção "Em breve" mostra o que ainda vai chegar.
 *
 * NAVEGAÇÃO SEM BIBLIOTECA: apps maiores usam um "roteador" (ex.: React
 * Router), que liga cada tela a um endereço (/receitas) e faz o botão
 * "voltar" do navegador funcionar. Com só três telas, um `useState` com a
 * tela atual resolve, e evitamos uma dependência. Se o app crescer, trocar
 * por um roteador é uma mudança localizada aqui.
 *
 * Tutorial oficial (excelente, comece por aqui):
 *   https://react.dev/learn
 */

import { useState, type ComponentType } from 'react'
import { TelaGeladeira } from './features/despensa/TelaGeladeira'
import { TelaReceitas } from './features/receitas/TelaReceitas'
import { TelaSugestoes } from './features/sugestoes/TelaSugestoes'

/**
 * As telas do app, como DADOS: para criar uma tela nova, acrescente uma
 * linha aqui e o componente dela em COMPONENTE_DA_TELA, logo abaixo.
 * `as const` congela a lista e faz o TypeScript guardar os valores exatos
 * ('geladeira', 'receitas') em vez de só "string".
 * Docs: https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-4.html#const-assertions
 */
const TELAS = [
  { id: 'geladeira', emoji: '🧊', rotulo: 'Geladeira' },
  { id: 'receitas', emoji: '📖', rotulo: 'Receitas' },
  { id: 'sugestoes', emoji: '✨', rotulo: 'Sugestões' },
] as const

/**
 * O tipo "um dos ids da lista acima": 'geladeira' | 'receitas' | 'sugestoes'.
 * `(typeof TELAS)[number]` = o tipo de um item qualquer da lista; `['id']`
 * pega o tipo do campo id. Se uma tela for acrescentada em TELAS, este tipo
 * se atualiza sozinho.
 */
type IdTela = (typeof TELAS)[number]['id']

/**
 * Qual componente desenha cada tela. Com duas telas, um `a ? B : C` no JSX
 * bastava; com três, ficaria uma cadeia de ternários difícil de ler.
 *
 * O `Record<IdTela, ...>` traz uma garantia extra: o TypeScript exige UMA
 * entrada para CADA id de TELAS. Acrescentar uma tela em TELAS e esquecer o
 * componente dela aqui é erro de compilação. Analogia: um `case` com
 * checagem de completude (como um `unique case` que o lint acusa quando
 * falta um estado da FSM).
 * `ComponentType` = "um componente React" (aqui, sem props).
 * Docs: https://www.typescriptlang.org/docs/handbook/utility-types.html#recordkeys-type
 */
const COMPONENTE_DA_TELA: Record<IdTela, ComponentType> = {
  geladeira: TelaGeladeira,
  receitas: TelaReceitas,
  sugestoes: TelaSugestoes,
}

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
    emoji: '⏰',
    titulo: 'Validade',
    descricao: 'Anote a validade e use primeiro o que vai vencer.',
    fase: 5,
  },
  {
    emoji: '🍳',
    titulo: 'Cozinhei!',
    descricao: 'Tire da geladeira o que a receita gastou.',
    fase: 5,
  },
  {
    emoji: '💾',
    titulo: 'Backup',
    descricao: 'Guarde e restaure seus dados num arquivo.',
    fase: 5,
  },
]

// `export default` permite que outros arquivos façam `import App from './App'`.
export default function App() {
  // Qual tela está aberta. Começa na geladeira.
  const [tela, setTela] = useState<IdTela>('geladeira')
  // Nome com letra MAIÚSCULA: no JSX, `<tela />` (minúscula) seria lido como
  // uma tag HTML; `<Tela />` é lido como componente.
  // Docs: https://react.dev/learn/your-first-component#naming-a-component
  const Tela = COMPONENTE_DA_TELA[tela]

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

        {/*
          <nav>: uma região de navegação. Cada botão troca a tela.
          `aria-current="page"` marca o botão da tela atual: leitores de tela
          anunciam "página atual", e usamos o mesmo atributo no CSS
          (`aria-[current=page]:...`, uma variante do Tailwind) para destacá-lo.
          Docs: https://developer.mozilla.org/pt-BR/docs/Web/Accessibility/ARIA/Attributes/aria-current
                https://tailwindcss.com/docs/hover-focus-and-other-states#aria-states
        */}
        <nav aria-label="Telas do app">
          <ul className="grid grid-cols-3 gap-1 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-orange-100">
            {TELAS.map(({ id, emoji, rotulo }) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setTela(id)}
                  // `undefined` = o atributo nem aparece no HTML.
                  aria-current={tela === id ? 'page' : undefined}
                  className="w-full rounded-xl px-2 py-2 font-medium text-stone-700 hover:bg-orange-50 aria-[current=page]:bg-orange-700 aria-[current=page]:text-white"
                >
                  <span aria-hidden="true">{emoji}</span> {rotulo}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        {/*
          Só a tela escolhida é desenhada. Trocar de tela DESMONTA a outra:
          o estado dela (ex.: um formulário pela metade) se perde, mas os
          dados já salvos estão no banco e voltam ao abrir a tela de novo.
        */}
        <Tela />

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
