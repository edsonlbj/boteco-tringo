/**
 * login.ts — Regras do login por código (funções puras)
 * ======================================================
 * O login da Fase 6.3 é SEM SENHA:
 *   1. o usuário digita o e-mail;
 *   2. o Supabase manda um código de 6 dígitos para esse e-mail;
 *   3. o usuário digita o código e ganha uma SESSÃO (um "crachá" assinado,
 *      o JWT, que a RLS do banco lê com `auth.uid()`).
 *
 * Este arquivo só tem as regras que NÃO dependem do Supabase nem do React:
 * limpar e validar o que o usuário digitou e traduzir os erros do servidor
 * para mensagens em português. Por ser puro, é fácil de testar à exaustão
 * (login.test.ts), como um bloco combinacional verificado sozinho antes de
 * entrar no SoC.
 *
 * Quem conversa com o Supabase de verdade é `src/db/auth.ts`.
 *
 * Docs: https://supabase.com/docs/guides/auth/auth-email-passwordless#with-otp
 */

/**
 * Erro com uma mensagem já pronta para mostrar ao usuário (em português).
 * Mesmo padrão do `ErroDeBackup`: a tela mostra `erro.message` dos erros
 * desta classe e uma mensagem genérica para qualquer outro erro.
 *
 * `this.name` ajuda na depuração: aparece no console no lugar de "Error".
 */
export class ErroDeLogin extends Error {
  constructor(mensagem: string) {
    super(mensagem)
    this.name = 'ErroDeLogin'
  }
}

/**
 * Deixa o e-mail num formato canônico: sem espaços nas pontas e em
 * minúsculas. Quem copia o e-mail de outro lugar costuma trazer um espaço
 * junto, e o teclado do celular às vezes começa com letra maiúscula.
 */
export function normalizarEmail(texto: string): string {
  return texto.trim().toLowerCase()
}

/**
 * Checagem SIMPLES de formato: "algo@algo.algo", sem espaços.
 *
 * Validar e-mail com perfeição por expressão regular é praticamente
 * impossível (a especificação é enorme). Não precisamos disso: a prova
 * definitiva é o código chegar na caixa de entrada. Aqui só barramos os
 * erros óbvios de digitação antes de gastar uma requisição ao servidor.
 *
 * Lendo a expressão regular /^[^\s@]+@[^\s@]+\.[^\s@]+$/:
 *   ^ e $      o texto INTEIRO precisa casar (não só um pedaço)
 *   [^\s@]+    um ou mais caracteres que não são espaço nem @
 *   @  \.      um @ literal e um ponto literal
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Guide/Regular_expressions
 */
export function emailValido(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

/**
 * Tira do código tudo o que não é dígito. Assim, "123 456" ou "123-456"
 * (como alguns clientes de e-mail exibem ou copiam o código) viram "123456".
 * `\D` = qualquer caractere que NÃO é dígito; a flag `g` troca todos.
 */
export function limparCodigo(texto: string): string {
  return texto.replace(/\D/g, '')
}

/**
 * Tamanhos de código aceitos. Escolhemos 6 dígitos, que é o padrão do
 * Supabase, mas o tamanho é uma configuração do PROJETO no painel
 * (Authentication → Sign In / Providers → Email → "Email OTP Length", de 6
 * a 10). Aceitar a faixa toda evita que uma mudança no painel quebre o app;
 * quem confere se o código está CERTO é sempre o servidor.
 */
export const TAMANHO_MINIMO_DO_CODIGO = 6
export const TAMANHO_MAXIMO_DO_CODIGO = 10

/** O código (já limpo) tem só dígitos, no tamanho aceito? */
export function codigoValido(codigo: string): boolean {
  return (
    /^\d+$/.test(codigo) &&
    codigo.length >= TAMANHO_MINIMO_DO_CODIGO &&
    codigo.length <= TAMANHO_MAXIMO_DO_CODIGO
  )
}

/**
 * O que precisamos saber de um erro do Supabase Auth para explicá-lo.
 * O `AuthError` da biblioteca tem esses campos (e outros); declaramos só o
 * que usamos, para este arquivo não depender da biblioteca. Analogia: em vez
 * de importar o pacote inteiro do periférico, declarar só a interface que o
 * bloco enxerga.
 *
 *   code    código estável do erro, ex.: 'otp_expired' (pode faltar)
 *   name    nome da classe, ex.: 'AuthRetryableFetchError' (falha de rede)
 *   status  código HTTP da resposta, ex.: 429 (muitas requisições)
 *
 * Lista de códigos: https://supabase.com/docs/guides/auth/debugging/error-codes
 */
export type ErroDoServidor = {
  code?: string
  name?: string
  status?: number
}

/**
 * Mensagens para os códigos de erro que fazem sentido no nosso fluxo.
 * Dados separados da lógica: para tratar um código novo, acrescente uma
 * linha aqui.
 */
const MENSAGENS_POR_CODIGO: Record<string, string> = {
  otp_expired: 'Código inválido ou expirado. Confira os dígitos ou peça um novo código.',
  over_email_send_rate_limit:
    'Muitos e-mails enviados em pouco tempo. Espere alguns minutos e tente de novo.',
  over_request_rate_limit: 'Muitas tentativas em pouco tempo. Espere um pouco e tente de novo.',
  email_address_invalid: 'Este endereço de e-mail não foi aceito. Confira se está certo.',
  email_provider_disabled: 'O login por e-mail está desativado no servidor.',
  signup_disabled: 'O cadastro de novos usuários está desativado no servidor.',
}

/**
 * Traduz um erro do servidor numa mensagem para o usuário.
 *
 * A ordem dos testes importa (como prioridade num árbitro):
 *   1. falha de rede (sem internet, servidor fora do ar);
 *   2. código conhecido;
 *   3. HTTP 429 sem código conhecido (limite de requisições);
 *   4. qualquer outra coisa: mensagem genérica.
 */
export function mensagemDeErroDeLogin(erro: ErroDoServidor): string {
  // O supabase-js usa a classe AuthRetryableFetchError quando a requisição
  // nem chegou a ter resposta. O `status: 0` é outra forma do mesmo caso.
  if (erro.name === 'AuthRetryableFetchError' || erro.status === 0) {
    return 'Sem conexão com o servidor. Confira sua internet e tente de novo.'
  }
  // `Object.hasOwn` e não `erro.code in MENSAGENS_POR_CODIGO`: o `in` também
  // enxerga o que o objeto HERDA (ex.: 'toString', 'constructor'), e um
  // código com esse nome devolveria uma função no lugar de uma mensagem.
  // Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Object/hasOwn
  if (erro.code && Object.hasOwn(MENSAGENS_POR_CODIGO, erro.code)) {
    return MENSAGENS_POR_CODIGO[erro.code]
  }
  if (erro.status === 429) {
    return MENSAGENS_POR_CODIGO.over_request_rate_limit
  }
  return 'Não foi possível concluir o login. Tente de novo em instantes.'
}
