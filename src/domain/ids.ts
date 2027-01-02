/**
 * ids.ts — Identificadores e carimbos de tempo dos registros (Fase 6)
 * ====================================================================
 * Até a Fase 5, quem dava o `id` de cada registro era o banco, contando
 * 1, 2, 3... (auto-incremento). Isso funciona enquanto existe UM banco só.
 *
 * Com a sincronização na nuvem, o mesmo usuário terá VÁRIOS bancos (um em
 * cada aparelho), criando registros ao mesmo tempo, às vezes offline. Se o
 * celular e o computador contarem sozinhos, os dois criam um "ingrediente 5"
 * diferente, e na hora de juntar os dados há uma COLISÃO de ids.
 *
 * A solução é o UUID: um número aleatório de 122 bits, escrito como texto
 * ("3f2b8c1e-9a4d-4f6e-8b1a-2c3d4e5f6a7b"). A chance de dois aparelhos
 * sortearem o mesmo valor é tão pequena que, na prática, é zero. Cada
 * aparelho gera ids sozinho, sem combinar com ninguém.
 * Analogia com hardware: é como trocar um contador de transações local
 * (que só é único dentro de um mestre) por um ID global de transação
 * {mestre, número}, para que transações de vários mestres no mesmo
 * barramento nunca se confundam.
 *
 * Docs:
 *   crypto.randomUUID (MDN): https://developer.mozilla.org/pt-BR/docs/Web/API/Crypto/randomUUID
 *   UUID (RFC 9562):         https://www.rfc-editor.org/rfc/rfc9562
 */
import type { Id } from './tipos'

/**
 * Gera um id novo (UUID versão 4, aleatório).
 *
 * ARMADILHA: o navegador só oferece `crypto.randomUUID()` em "contextos
 * seguros": páginas em HTTPS ou em `localhost`. Abrir o servidor de
 * desenvolvimento no celular pelo IP da rede (http://192.168.x.x:5173) NÃO
 * é seguro, e a função não existe ali. Para testar no celular, use o
 * preview da Vercel (HTTPS). Veja docs/fase-6.md.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/Security/Secure_Contexts
 */
export function novoId(): Id {
  return crypto.randomUUID()
}

/**
 * O instante atual como texto ISO completo ("2026-12-12T18:30:00.000Z"),
 * para o campo `atualizadoEm`.
 *
 * Por que texto, e não um objeto Date? Pelo mesmo motivo da `validade`
 * (veja tipos.ts): texto ISO ordena corretamente como string, vira JSON sem
 * conversão e é o formato que o Postgres (Supabase) entende direto. O "Z"
 * no fim indica UTC: todos os aparelhos usam o mesmo relógio de referência,
 * independentemente do fuso horário de cada um.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Date/toISOString
 */
export function agoraISO(): string {
  return new Date().toISOString()
}

/**
 * Formato de um UUID: 8-4-4-4-12 dígitos hexadecimais. Hoje só os testes o
 * usam, para conferir que os ids gravados no banco são mesmo UUIDs.
 * Docs de expressões regulares: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Guide/Regular_expressions
 */
const FORMATO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** `true` se o valor é um texto no formato de UUID. */
export function ehUuid(valor: unknown): valor is Id {
  return typeof valor === 'string' && FORMATO_UUID.test(valor)
}

/**
 * Um carimbo garantidamente MAIS NOVO que `anterior`: normalmente é o próprio
 * `agora`; se os dois empatarem (ou o relógio tiver andado para trás), é
 * `anterior` + 1 ms. Usado pelo "Desfazer" (db/desfazer.ts), porque na
 * sincronização um empate entre exclusão e edição conta como apagado.
 */
export function carimboDepoisDe(anterior: string, agora: string): string {
  return new Date(Math.max(Date.parse(agora), Date.parse(anterior) + 1)).toISOString()
}
