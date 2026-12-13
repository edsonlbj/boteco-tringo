/**
 * FormularioLogin.tsx — Entrar com um código enviado por e-mail
 * ==============================================================
 * Um formulário em DOIS PASSOS, controlados por um estado `etapa`:
 *
 *   'email'   ──enviar código──►   'codigo'   ──entrar──► (sessão criada)
 *      ▲                              │
 *      └──────"usar outro e-mail"─────┘
 *
 * Analogia: uma pequena máquina de estados (FSM). `etapa` é o registrador de
 * estado; cada botão é uma transição. Quando o login dá certo, quem troca a
 * tela é a TelaConta (ela observa a sessão), e este formulário sai de cena.
 *
 * Docs: https://react.dev/learn/reacting-to-input-with-state
 */
import { useId, useState, type FormEvent } from 'react'
import type { Aviso } from '../../components/Aviso'
import { confirmarCodigo, enviarCodigo } from '../../db/auth'
import { ErroDeLogin } from '../../domain/login'

type Etapa = 'email' | 'codigo'

type FormularioLoginProps = {
  /** Mostra (ou limpa, com null) uma mensagem na área de avisos da tela. */
  avisar: (aviso: Aviso | null) => void
}

/** Texto do erro para o usuário: o nosso, se houver, ou um genérico. */
function textoDoErro(erro: unknown): string {
  return erro instanceof ErroDeLogin ? erro.message : 'Algo deu errado. Tente de novo.'
}

export function FormularioLogin({ avisar }: FormularioLoginProps) {
  const [etapa, setEtapa] = useState<Etapa>('email')
  const [email, setEmail] = useState('')
  const [codigo, setCodigo] = useState('')
  /** Esperando o servidor: desabilita os botões para evitar clique duplo. */
  const [ocupado, setOcupado] = useState(false)
  const idEmail = useId()
  const idCodigo = useId()

  /**
   * Roda uma ação no servidor com o "ocupado" ligado e trata o erro.
   * Devolve true se deu certo. Evita repetir o mesmo try/catch/finally em
   * cada botão.
   */
  async function executar(acao: () => Promise<void>): Promise<boolean> {
    setOcupado(true)
    try {
      await acao()
      return true
    } catch (erro) {
      avisar({ tipo: 'erro', texto: textoDoErro(erro) })
      return false
    } finally {
      setOcupado(false)
    }
  }

  async function pedirCodigo(evento?: FormEvent) {
    // Sem isso, o navegador "enviaria" o formulário recarregando a página.
    // Docs: https://developer.mozilla.org/pt-BR/docs/Web/API/Event/preventDefault
    evento?.preventDefault()
    if (await executar(() => enviarCodigo(email))) {
      setEtapa('codigo')
      setCodigo('')
      avisar({
        tipo: 'info',
        texto: `Enviamos um código para ${email.trim()}. Confira também a caixa de spam.`,
      })
    }
  }

  async function entrar(evento: FormEvent) {
    evento.preventDefault()
    if (await executar(() => confirmarCodigo(email, codigo))) {
      avisar({ tipo: 'sucesso', texto: 'Pronto, você entrou!' })
    }
  }

  function trocarEmail() {
    setEtapa('email')
    setCodigo('')
    avisar(null)
  }

  const classeCampo =
    'w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-stone-900 focus:border-orange-600 focus:outline-none'
  const classeBotao =
    'rounded-xl bg-orange-700 px-4 py-2 font-semibold text-white hover:bg-orange-800 disabled:opacity-50'
  const classeBotaoSecundario =
    'rounded-xl px-3 py-1.5 text-sm text-stone-700 hover:bg-orange-50 disabled:opacity-50'

  if (etapa === 'email') {
    return (
      // `noValidate`: desliga a validação nativa do navegador para o
      // <input type="email">, que mostraria um balão em outro idioma e com
      // regras diferentes das nossas. A validação fica em domain/login.ts,
      // com mensagem em português na área de avisos.
      <form onSubmit={pedirCodigo} noValidate className="space-y-3">
        <div className="space-y-1">
          <label htmlFor={idEmail} className="block text-sm font-medium text-stone-700">
            E-mail
          </label>
          <input
            id={idEmail}
            // type="email" ainda é útil: no celular, abre o teclado com "@".
            type="email"
            // Ajuda o navegador a sugerir o e-mail salvo do usuário.
            // Docs: https://developer.mozilla.org/pt-BR/docs/Web/HTML/Attributes/autocomplete
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nome@exemplo.com"
            className={classeCampo}
          />
        </div>
        <button type="submit" disabled={ocupado} className={classeBotao}>
          Enviar código
        </button>
      </form>
    )
  }

  return (
    <form onSubmit={entrar} noValidate className="space-y-3">
      <div className="space-y-1">
        <label htmlFor={idCodigo} className="block text-sm font-medium text-stone-700">
          Código recebido por e-mail
        </label>
        <input
          id={idCodigo}
          // type="text" com inputMode="numeric", e não type="number": o
          // código é TEXTO (pode começar com zero, não se soma nem se
          // incrementa com a setinha). O inputMode só pede o teclado numérico.
          // Docs: https://developer.mozilla.org/pt-BR/docs/Web/HTML/Global_attributes/inputmode
          type="text"
          inputMode="numeric"
          // "one-time-code": iPhone e Android oferecem colar o código
          // que acabou de chegar, num toque.
          autoComplete="one-time-code"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          placeholder="123456"
          className={`${classeCampo} tracking-widest`}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={ocupado} className={classeBotao}>
          Entrar
        </button>
        {/* type="button": sem isso, um botão dentro de <form> é "submit". */}
        <button
          type="button"
          onClick={() => pedirCodigo()}
          disabled={ocupado}
          className={classeBotaoSecundario}
        >
          Reenviar código
        </button>
        <button
          type="button"
          onClick={trocarEmail}
          disabled={ocupado}
          className={classeBotaoSecundario}
        >
          Usar outro e-mail
        </button>
      </div>
    </form>
  )
}
