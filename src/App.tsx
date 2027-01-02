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
 * O App tem quatro telas, "Geladeira", "Receitas" (Fase 3), "Sugestões"
 * (Fase 4) e "Conta" (Fase 6.3, login opcional). As três primeiras são abas;
 * a Conta, usada só de vez em quando, abre pelo menu ☰ no canto superior
 * esquerdo. (A Fase 5 trouxe também uma tela "Backup", que saiu depois que a
 * sincronização da Fase 6 passou a guardar uma cópia dos dados na nuvem.)
 *
 * NAVEGAÇÃO SEM BIBLIOTECA: apps maiores usam um "roteador" (ex.: React
 * Router), que liga cada tela a um endereço (/receitas) e faz o botão
 * "voltar" do navegador funcionar. Com só quatro telas, um `useState` com a
 * tela atual resolve, e evitamos uma dependência. Se o app crescer, trocar
 * por um roteador é uma mudança localizada aqui.
 *
 * Tutorial oficial (excelente, comece por aqui):
 *   https://react.dev/learn
 */

import { useState, type ComponentType } from 'react'
import { MenuPrincipal } from './components/MenuPrincipal'
import { ConviteLogin } from './features/conta/ConviteLogin'
import { TelaConta } from './features/conta/TelaConta'
import { useSessao } from './features/conta/useSessao'
import { useSincronizacaoAutomatica } from './features/conta/useSincronizacao'
import { TelaGeladeira } from './features/despensa/TelaGeladeira'
import { TelaReceitas } from './features/receitas/TelaReceitas'
import { TelaSugestoes } from './features/sugestoes/TelaSugestoes'

/**
 * As telas do app, como DADOS, separadas por onde se chega a elas: as abas
 * (uso constante) e o menu ☰ (uso ocasional). Para criar uma tela nova,
 * acrescente uma linha em uma das duas listas e o componente dela em
 * COMPONENTE_DA_TELA, logo abaixo.
 * `as const` congela a lista e faz o TypeScript guardar os valores exatos
 * ('geladeira', 'receitas') em vez de só "string".
 * Docs: https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-4.html#const-assertions
 */
const ABAS = [
  { id: 'geladeira', emoji: '🧊', rotulo: 'Geladeira' },
  { id: 'receitas', emoji: '📖', rotulo: 'Receitas' },
  { id: 'sugestoes', emoji: '✨', rotulo: 'Sugestões' },
] as const

const ITENS_DO_MENU = [{ id: 'conta', emoji: '👤', rotulo: 'Conta' }] as const

/**
 * O tipo "um dos ids das listas acima": 'geladeira' | 'receitas' | ... | 'conta'.
 * `(typeof ABAS)[number]` = o tipo de um item qualquer da lista; `['id']`
 * pega o tipo do campo id; o `|` junta os ids das duas listas. Se uma tela
 * for acrescentada em uma delas, este tipo se atualiza sozinho.
 */
type IdTela = (typeof ABAS)[number]['id'] | (typeof ITENS_DO_MENU)[number]['id']

/**
 * Qual componente desenha cada tela. Com duas telas, um `a ? B : C` no JSX
 * bastava; com três, ficaria uma cadeia de ternários difícil de ler.
 *
 * O `Record<IdTela, ...>` traz uma garantia extra: o TypeScript exige UMA
 * entrada para CADA id das listas. Acrescentar uma tela e esquecer o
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
  conta: TelaConta,
}

// `export default` permite que outros arquivos façam `import App from './App'`.
export default function App() {
  // Qual tela está aberta. Começa na geladeira.
  const [tela, setTela] = useState<IdTela>('geladeira')
  /**
   * A sincronização (Fase 6.4) é ligada AQUI, no topo, e não na tela Conta:
   * ela precisa funcionar com qualquer tela aberta. O App só sabe "quem está
   * logado"; o resto mora no hook.
   */
  const { carregando, sessao } = useSessao()
  useSincronizacaoAutomatica(sessao)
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
          {/* -ml-2 puxa o botão para a esquerda, alinhando os traços (e não
              a margem interna do botão) com a borda do conteúdo. */}
          <div className="-ml-2">
            <MenuPrincipal itens={ITENS_DO_MENU} atual={tela} aoEscolher={setTela} />
          </div>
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
          {/* Uma coluna por aba, todas da mesma largura: grid-flow-col cria
              as colunas conforme os itens, e auto-cols-fr divide o espaço
              por igual, seja qual for o número de abas. Num celular, o emoji
              fica EM CIMA do rótulo (flex-col), e o texto é menor (text-xs);
              ele volta ao normal (sm:text-sm) em telas a partir de 640px: o
              prefixo `sm:` é um "breakpoint".
              Docs: https://tailwindcss.com/docs/grid-auto-columns
                    https://tailwindcss.com/docs/responsive-design */}
          <ul className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-orange-100">
            {ABAS.map(({ id, emoji, rotulo }) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setTela(id)}
                  // `undefined` = o atributo nem aparece no HTML.
                  aria-current={tela === id ? 'page' : undefined}
                  className="flex w-full flex-col items-center rounded-xl px-1 py-2 text-xs font-medium sm:text-sm text-stone-700 hover:bg-orange-50 aria-[current=page]:bg-orange-700 aria-[current=page]:text-white"
                >
                  <span aria-hidden="true" className="text-lg">
                    {emoji}
                  </span>
                  {rotulo}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        {/*
          `!carregando`: enquanto a sessão salva é lida, `sessao` é null mesmo
          para quem está logado. Sem este teste, o convite piscaria na tela.
        */}
        {!carregando && sessao === null && tela !== 'conta' && (
          <ConviteLogin aoEntrar={() => setTela('conta')} />
        )}

        {/*
          Só a tela escolhida é desenhada. Trocar de tela DESMONTA a outra:
          o estado dela (ex.: um formulário pela metade) se perde, mas os
          dados já salvos estão no banco e voltam ao abrir a tela de novo.
        */}
        <Tela />
      </main>
    </div>
  )
}
