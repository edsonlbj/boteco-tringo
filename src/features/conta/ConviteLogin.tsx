/**
 * ConviteLogin.tsx — "Entre para ter uma cópia dos seus dados"
 * =============================================================
 * Aparece para quem usa o app SEM conta e já cadastrou alguma coisa. É um
 * convite, não uma barreira: nada fica bloqueado, e "Agora não" o esconde
 * por um mês. Quem decide se é hora é a regra pura em domain/conviteLogin.ts.
 *
 * O App só monta este componente quando sabe que ninguém está logado.
 *
 * `useLiveQuery` observa as tabelas que a consulta leu: ao cadastrar o
 * quinto item, o convite aparece; ao gravar o "Agora não", ele some. Nenhum
 * `useState` é necessário, porque o estado já está no banco.
 * Docs: https://dexie.org/docs/dexie-react-hooks/useLiveQuery()
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { loginDisponivel } from '../../db/auth'
import { conviteDeveAparecer, dispensarConvite } from '../../db/conviteLogin'

type ConviteLoginProps = {
  /** Leva à tela Conta. Quem conhece as telas é o App. */
  aoEntrar: () => void
}

export function ConviteLogin({ aoEntrar }: ConviteLoginProps) {
  // `undefined` enquanto carrega: também não mostra nada.
  const aparecer = useLiveQuery(conviteDeveAparecer)
  if (!aparecer || !loginDisponivel()) return null

  return (
    // <aside>: conteúdo à parte do principal. Com nome, vira uma região que
    // leitores de tela conseguem listar e pular.
    // Docs: https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/aside
    <aside
      aria-label="Convite para entrar na conta"
      className="space-y-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-200"
    >
      <p>
        <strong>O que você cadastra fica só neste aparelho.</strong> Entre com seu e-mail para ter
        uma cópia na nuvem e não perder nada se trocar de celular.
      </p>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={dispensarConvite}
          className="rounded-lg px-3 py-2 font-medium hover:bg-amber-100"
        >
          Agora não
        </button>
        <button
          type="button"
          onClick={aoEntrar}
          className="rounded-lg bg-orange-700 px-3 py-2 font-semibold text-white hover:bg-orange-800"
        >
          Entrar
        </button>
      </div>
    </aside>
  )
}
