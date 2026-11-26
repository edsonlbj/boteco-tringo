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
 * Nesta Fase 0 o App é só uma tela de boas-vindas com as seções planejadas.
 * Elas ganharão vida nas próximas fases.
 *
 * Tutorial oficial (excelente, comece por aqui):
 *   https://react.dev/learn
 */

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
          <h2 className="font-semibold text-stone-800">{titulo}</h2>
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
const secoes: SecaoProps[] = [
  {
    emoji: '🧊',
    titulo: 'Minha geladeira',
    descricao: 'Cadastre e atualize os ingredientes que você tem.',
    fase: 2,
  },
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
      <main className="mx-auto max-w-md px-4 py-10">
        <header className="mb-8 text-center">
          <img src="/icon.svg" alt="" className="mx-auto mb-4 size-20" />
          <h1 className="text-3xl font-bold text-stone-900">Boteco Tringo</h1>
          <p className="mt-2 text-stone-600">
            Diga o que tem na geladeira e descubra o que cozinhar.
          </p>
        </header>

        <ul className="space-y-3">
          {/*
            .map() transforma cada item da lista em um componente.
            A prop especial `key` ajuda o React a identificar cada item
            quando a lista muda. Docs: https://react.dev/learn/rendering-lists
            O `{...secao}` ("spread") passa todos os campos como props.
          */}
          {secoes.map((secao) => (
            <Secao key={secao.titulo} {...secao} />
          ))}
        </ul>
      </main>
    </div>
  )
}
