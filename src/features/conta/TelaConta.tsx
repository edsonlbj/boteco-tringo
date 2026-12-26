/**
 * TelaConta.tsx — Login opcional (Fase 6.3)
 * ==========================================
 * O login serve para o app saber QUEM você é. Com alguém logado, os dados
 * são sincronizados com a nuvem (PR 6.4; o estado aparece no
 * PainelSincronizacao). Quem não entrar continua usando o app só neste
 * aparelho, como sempre.
 *
 * A tela tem quatro situações, decididas na ordem abaixo:
 *   1. login não configurado neste build  → aviso explicativo
 *   2. lendo a sessão salva               → "Verificando..."
 *   3. ninguém logado                     → FormularioLogin (e-mail + código)
 *   4. alguém logado                      → e-mail da conta + botão Sair
 *
 * Divisão de trabalho (a mesma das outras telas):
 *   domain/login.ts   validação e mensagens de erro (puro, bem testado)
 *   db/auth.ts        conversa com o Supabase Auth (o "driver")
 *   esta tela         formulários, estados e avisos
 *
 * Docs: https://supabase.com/docs/guides/auth/auth-email-passwordless#with-otp
 */
import { useState } from 'react'
import { AreaDeAviso, type Aviso } from '../../components/Aviso'
import { loginDisponivel, sair } from '../../db/auth'
import { ErroDeLogin } from '../../domain/login'
import { FormularioLogin } from './FormularioLogin'
import { PainelSincronizacao } from './PainelSincronizacao'
import { useSessao } from './useSessao'

export function TelaConta() {
  const { carregando, sessao } = useSessao()
  /**
   * O aviso mora AQUI, e não no formulário, porque ele precisa sobreviver à
   * troca de situação: depois de "Sair", o painel da conta desaparece (é
   * desmontado) e o formulário aparece, mas o aviso "Você saiu" continua.
   * É o "levantar o estado" (lifting state up) do React.
   * Docs: https://react.dev/learn/sharing-state-between-components
   */
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [saindo, setSaindo] = useState(false)

  async function sairDaConta() {
    setSaindo(true)
    try {
      await sair()
      setAviso({
        tipo: 'sucesso',
        texto: 'Você saiu da conta. Seus dados continuam neste aparelho, mas deixam de ser sincronizados.',
      })
    } catch (erro) {
      const texto = erro instanceof ErroDeLogin ? erro.message : 'Não foi possível sair.'
      setAviso({ tipo: 'erro', texto })
    } finally {
      setSaindo(false)
    }
  }

  /**
   * O miolo do cartão, conforme a situação. Uma função com `if`s lê melhor
   * do que uma cadeia de ternários (`a ? b : c ? d : ...`) dentro do JSX.
   */
  function conteudo() {
    if (!loginDisponivel()) {
      return (
        <p className="text-sm text-stone-600">
          O login não está configurado nesta versão do app. Seus dados continuam guardados neste
          aparelho.
        </p>
      )
    }
    if (carregando) {
      return <p className="text-sm text-stone-600">Verificando sua conta...</p>
    }
    if (sessao) {
      return (
        <>
          <p className="text-stone-800">
            Você entrou como <strong className="break-all">{sessao.email}</strong>.
          </p>
          <p className="text-sm text-stone-600">
            Seus dados são sincronizados com a nuvem: entre com o mesmo e-mail em outro aparelho
            para vê-los lá também.
          </p>
          <PainelSincronizacao />
          <button
            type="button"
            onClick={sairDaConta}
            disabled={saindo}
            className="rounded-xl px-4 py-2 font-semibold text-stone-700 ring-1 ring-stone-300 hover:bg-orange-50 disabled:opacity-50"
          >
            Sair
          </button>
        </>
      )
    }
    return (
      <>
        <p className="text-sm text-stone-600">
          Digite seu e-mail. Vamos mandar um código de 6 dígitos para você entrar, sem senha. No
          primeiro acesso, a conta é criada automaticamente.
        </p>
        <FormularioLogin avisar={setAviso} />
      </>
    )
  }

  return (
    <section aria-labelledby="titulo-conta" className="space-y-6">
      <div>
        <h2 id="titulo-conta" className="text-xl font-bold text-stone-900">
          👤 Conta
        </h2>
        <p className="text-sm text-stone-600">
          Entrar é opcional. Sem conta, o app funciona normalmente, com os dados só neste
          aparelho.
        </p>
      </div>

      <AreaDeAviso aviso={aviso} />

      <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-orange-100">
        {conteudo()}
      </div>
    </section>
  )
}
