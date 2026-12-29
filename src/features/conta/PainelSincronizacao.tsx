/**
 * PainelSincronizacao.tsx — Mostra o estado da sincronização (Fase 6.4)
 * ======================================================================
 * Aparece na tela Conta quando há alguém logado: diz se os dados estão em
 * dia, se está sincronizando ou se algo deu errado, e tem o botão
 * "Sincronizar agora".
 *
 * `aria-live="polite"`: uma "região viva" (live region). Leitores de tela
 * anunciam a mudança do texto (sem interromper o que estão lendo) sem que o
 * usuário precise navegar até ele. Não usamos `role="status"` porque a tela
 * já tem uma região assim (a área de avisos), e duas confundiriam.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/Accessibility/ARIA/Attributes/aria-live
 */
import { useState } from 'react'
import {
  pedirSincronizacao,
  resolverOutraConta,
  type EstadoDaSincronizacao,
} from '../../db/sincronizador'
import { useEstadoDaSincronizacao } from './useSincronizacao'

/**
 * "14:05", no fuso e no formato do aparelho.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Date/toLocaleTimeString
 */
function horario(instante: string): string {
  return new Date(instante).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

/**
 * O texto de cada situação. Uma função pura com `switch`: o TypeScript
 * confere que TODAS as situações do tipo têm um texto (se uma nova for
 * criada e esquecida aqui, a função deixa de devolver `string` em todos os
 * caminhos e o `tsc` acusa). Não é exportada: o linter pede que um arquivo
 * de componente exporte só componentes (para o "fast refresh" do Vite).
 */
function textoDoEstado(estado: EstadoDaSincronizacao): string {
  switch (estado.situacao) {
    case 'desligada':
      return 'A sincronização vai começar em instantes.'
    case 'sincronizando':
      return 'Sincronizando...'
    case 'em-dia':
      return `Dados sincronizados às ${horario(estado.ultimaVez)}.`
    case 'sem-conexao':
      return 'Sem conexão. Suas mudanças ficam guardadas neste aparelho e serão enviadas quando a internet voltar.'
    case 'erro':
      return `${estado.mensagem} Vamos tentar de novo na próxima mudança, ou toque em "Sincronizar agora".`
    case 'outra-conta':
      return 'Este aparelho tem dados de outra conta (de quem usou o app aqui antes). Para não misturar as duas contas, a sincronização está parada até você escolher:'
  }
}

export function PainelSincronizacao() {
  const estado = useEstadoDaSincronizacao()
  const ocupado = estado.situacao === 'sincronizando'

  if (estado.situacao === 'outra-conta') {
    return <PerguntaOutraConta texto={textoDoEstado(estado)} />
  }

  return (
    <div className="space-y-2 rounded-xl bg-orange-50 p-3">
      <p
        aria-live="polite"
        className={estado.situacao === 'erro' ? 'text-sm text-red-700' : 'text-sm text-stone-700'}
      >
        {textoDoEstado(estado)}
      </p>
      <button
        type="button"
        onClick={() => void pedirSincronizacao()}
        disabled={ocupado}
        className="rounded-xl bg-orange-700 px-4 py-2 font-semibold text-white hover:bg-orange-800 disabled:opacity-50"
      >
        Sincronizar agora
      </button>
    </div>
  )
}

/**
 * A pergunta "o que fazer com os dados da outra conta?". Um componente
 * separado porque tem o seu próprio estado (`escolhendo`, para desabilitar
 * os botões enquanto a escolha é aplicada e evitar dois cliques).
 */
function PerguntaOutraConta({ texto }: { texto: string }) {
  const [escolhendo, setEscolhendo] = useState(false)

  async function escolher(escolha: 'substituir' | 'juntar') {
    setEscolhendo(true)
    try {
      await resolverOutraConta(escolha)
    } finally {
      setEscolhendo(false)
    }
  }

  return (
    <div className="space-y-3 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
      <p aria-live="polite" className="text-sm text-stone-800">
        {texto}
      </p>
      <div className="space-y-1">
        <button
          type="button"
          onClick={() => void escolher('substituir')}
          disabled={escolhendo}
          className="w-full rounded-xl bg-orange-700 px-4 py-2 font-semibold text-white hover:bg-orange-800 disabled:opacity-50"
        >
          Usar só os meus dados
        </button>
        <p className="text-xs text-stone-600">
          Tira deste aparelho os dados da outra conta e traz os seus. O que a outra conta já
          sincronizou continua guardado na conta dela; o que ela não chegou a sincronizar se perde.
        </p>
      </div>
      <div className="space-y-1">
        <button
          type="button"
          onClick={() => void escolher('juntar')}
          disabled={escolhendo}
          className="w-full rounded-xl px-4 py-2 font-semibold text-stone-700 ring-1 ring-stone-300 hover:bg-orange-50 disabled:opacity-50"
        >
          Juntar com os meus
        </button>
        <p className="text-xs text-stone-600">
          Os dados deste aparelho passam a fazer parte da sua conta. Escolha isto só se eles forem
          seus (por exemplo, de outra conta sua).
        </p>
      </div>
    </div>
  )
}
