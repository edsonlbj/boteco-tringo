/**
 * Aviso.tsx — Área de mensagens de retorno ("foi salvo", "deu erro"...)
 * ======================================================================
 * Na Fase 2 este código morava dentro da TelaGeladeira. Na Fase 3 a tela de
 * receitas precisou da mesma coisa. Em vez de COPIAR (e depois ter que
 * corrigir bugs em dois lugares), o trecho virou um componente compartilhado
 * em `components/`. Regra prática: na primeira vez, escreva onde precisa; na
 * SEGUNDA, extraia. Analogia: quando o mesmo bloco aparece em dois lugares
 * do RTL, ele vira um módulo instanciado duas vezes.
 *
 * Docs: https://react.dev/learn/your-first-component
 */

/** Uma mensagem de retorno mostrada depois de uma ação do usuário. */
export type Aviso = {
  tipo: 'sucesso' | 'info' | 'erro'
  texto: string
}

/**
 * Cores de cada tipo de aviso. Um objeto "tipo → classes" (dados) evita um
 * if/else no meio do JSX (apresentação).
 * `Record<K, V>`: objeto cujas chaves são K e valores são V. O TypeScript
 * reclama se faltar algum tipo de aviso aqui.
 * Docs: https://www.typescriptlang.org/docs/handbook/utility-types.html#recordkeys-type
 */
const CORES_DO_AVISO: Record<Aviso['tipo'], string> = {
  sucesso: 'bg-green-50 text-green-800 ring-green-200',
  info: 'bg-sky-50 text-sky-800 ring-sky-200',
  erro: 'bg-red-50 text-red-800 ring-red-200',
}

type AreaDeAvisoProps = {
  /** O aviso atual, ou `null` quando não há nenhum. */
  aviso: Aviso | null
}

/**
 * `role="status"` cria uma "live region": leitores de tela anunciam o texto
 * quando ele muda, sem o usuário precisar navegar até ele.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/Accessibility/ARIA/Roles/status_role
 * A região existe sempre (mesmo vazia) para o anúncio funcionar.
 */
export function AreaDeAviso({ aviso }: AreaDeAvisoProps) {
  return (
    <div role="status">
      {/* `{aviso && ...}`: só desenha o <p> se houver aviso. */}
      {aviso && (
        <p className={`rounded-xl px-3 py-2 text-sm ring-1 ${CORES_DO_AVISO[aviso.tipo]}`}>
          {aviso.texto}
        </p>
      )}
    </div>
  )
}
