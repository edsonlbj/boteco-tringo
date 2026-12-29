/**
 * auth.ts — Login por código de e-mail, via Supabase Auth
 * ========================================================
 * O ADAPTADOR entre o app e o Supabase Auth. A tela "Conta" só conhece as
 * funções daqui (enviarCodigo, confirmarCodigo, sair, observarSessao), em
 * português e com erros já traduzidos. Os detalhes da biblioteca
 * (`signInWithOtp`, `AuthError`...) ficam presos neste arquivo.
 *
 * Analogia: é o "driver" de um periférico. O resto do sistema usa uma API
 * simples; se trocarmos de periférico (outro serviço de login), só o driver
 * muda. Também facilita o teste: a tela é testada com um dublê DESTE módulo,
 * sem rede.
 *
 * Fluxo do login (dois passos, duas requisições):
 *
 *   enviarCodigo(email)  ──► Supabase manda e-mail com o código
 *   confirmarCodigo(email, codigo) ──► Supabase devolve a SESSÃO
 *                                      (gravada no localStorage pelo cliente)
 *   observarSessao(...)  ◄── avisa a tela sempre que a sessão muda
 *
 * Docs: https://supabase.com/docs/reference/javascript/auth-signinwithotp
 *       https://supabase.com/docs/reference/javascript/auth-verifyotp
 */
import {
  codigoValido,
  emailValido,
  ErroDeLogin,
  limparCodigo,
  mensagemDeErroDeLogin,
  normalizarEmail,
  type ErroDoServidor,
} from '../domain/login'
import { supabase } from './supabase'

/**
 * O que o app precisa saber do usuário logado. Um tipo NOSSO, pequeno, em
 * vez do `Session` inteiro do Supabase (que tem tokens, metadados...): a
 * tela não deve depender dos detalhes da biblioteca.
 */
export type Sessao = {
  /** O id do usuário (UUID). É o mesmo que `auth.uid()` devolve na RLS. */
  userId: string
  email: string
}

/** O login está configurado neste build? (veja src/db/supabase.ts) */
export function loginDisponivel(): boolean {
  return supabase !== null
}

/**
 * Devolve o cliente, ou lança um erro amigável se o login não estiver
 * configurado. Centraliza essa checagem em vez de repeti-la em cada função.
 */
function cliente() {
  if (!supabase) {
    throw new ErroDeLogin('O login não está configurado nesta versão do app.')
  }
  return supabase
}

/** Converte um erro da biblioteca no nosso ErroDeLogin, com texto em pt-BR. */
function erroDeLogin(erro: ErroDoServidor): ErroDeLogin {
  return new ErroDeLogin(mensagemDeErroDeLogin(erro))
}

/**
 * Passo 1: pede ao Supabase que mande o código para o e-mail.
 *
 * `shouldCreateUser: true` (o padrão, escrito aqui para ficar explícito):
 * no primeiro login, a conta é criada automaticamente. Para o usuário, não
 * existe "cadastrar" separado de "entrar".
 *
 * A biblioteca não LANÇA erros: devolve `{ data, error }` e cabe a nós
 * conferir o `error`. É um estilo comum em APIs de rede (como um registrador
 * de status que o driver precisa ler depois de cada operação).
 */
export async function enviarCodigo(emailDigitado: string): Promise<void> {
  const email = normalizarEmail(emailDigitado)
  if (!emailValido(email)) {
    throw new ErroDeLogin('Digite um e-mail válido, por exemplo: nome@exemplo.com.')
  }
  const { error } = await cliente().auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true },
  })
  if (error) throw erroDeLogin(error)
}

/**
 * Passo 2: confere o código. Se estiver certo, o Supabase devolve a sessão,
 * o cliente a grava no localStorage e dispara o evento SIGNED_IN, que chega
 * à tela por `observarSessao`.
 *
 * `type: 'email'` = "código recebido por e-mail". Serve tanto para quem já
 * tinha conta quanto para quem acabou de ser criado no passo 1.
 */
export async function confirmarCodigo(
  emailDigitado: string,
  codigoDigitado: string,
): Promise<void> {
  const email = normalizarEmail(emailDigitado)
  const codigo = limparCodigo(codigoDigitado)
  if (!codigoValido(codigo)) {
    throw new ErroDeLogin('Digite o código de 6 dígitos que chegou no seu e-mail.')
  }
  const { error } = await cliente().auth.verifyOtp({ email, token: codigo, type: 'email' })
  if (error) throw erroDeLogin(error)
}

/**
 * Sai da conta NESTE aparelho.
 *
 * `scope: 'local'`: encerra só a sessão deste aparelho. O padrão ('global')
 * deslogaria também o celular quando você sai no computador, o que
 * surpreenderia o usuário.
 *
 * Atenção: sair também conversa com o servidor (para invalidar o token de
 * renovação). Sem internet, a biblioteca devolve erro e MANTÉM a sessão;
 * a tela mostra "Sem conexão".
 *
 * Os dados locais (geladeira, receitas) NÃO são apagados: nesta fase eles
 * nem foram para a nuvem. O que fazer com eles ao sair é decisão da PR 6.4.
 */
export async function sair(): Promise<void> {
  const { error } = await cliente().auth.signOut({ scope: 'local' })
  if (error) throw erroDeLogin(error)
}

/**
 * Avisa `aoMudar` sempre que a sessão mudar (entrou, saiu, token renovado)
 * e devolve uma função para PARAR de avisar.
 *
 * O `onAuthStateChange` dispara logo de início um evento INITIAL_SESSION com
 * a sessão salva (ou null). Por isso não precisamos de um `getSession()`
 * separado para saber o estado inicial.
 *
 * ARMADILHA documentada pelo Supabase: o callback NÃO deve ser `async` nem
 * chamar outras funções do `supabase.auth` com `await`; isso pode travar o
 * cliente (um "deadlock", como dois mestres esperando um pelo outro no
 * barramento). Aqui só repassamos os dados, sem esperar nada.
 * Docs: https://supabase.com/docs/reference/javascript/auth-onauthstatechange
 *
 * Sem login configurado: avisa "sem sessão" uma vez e não há o que parar.
 */
export function observarSessao(aoMudar: (sessao: Sessao | null) => void): () => void {
  if (!supabase) {
    aoMudar(null)
    return () => {}
  }
  const { data } = supabase.auth.onAuthStateChange((_evento, sessao) => {
    aoMudar(sessao ? { userId: sessao.user.id, email: sessao.user.email ?? '' } : null)
  })
  return () => data.subscription.unsubscribe()
}
