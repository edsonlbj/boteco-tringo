/**
 * mudancas.ts — Avisa "os dados deste aparelho mudaram" (Fase 6.4)
 * =================================================================
 * Quando o usuário mexe nos dados (põe tomate na geladeira, salva uma
 * receita...), a sincronização precisa saber, para enviar a mudança para a
 * nuvem logo em seguida. As funções de escrita de db/ chamam
 * `avisarMudancaLocal()` depois de gravar, e o sincronizador (db/sincronizador.ts)
 * se inscreve com `aoMudarLocal(...)`.
 *
 * É o padrão "publicar/assinar" (publish/subscribe) na sua forma mais
 * simples: uma lista de funções a chamar. Quem avisa não sabe quem está
 * ouvindo, e o db/ não passa a depender do sincronizador.
 * Analogia: uma linha de interrupção. O periférico só levanta o sinal; quem
 * trata (ou se ninguém trata) é problema do controlador de interrupções.
 *
 * Por que não observar o IndexedDB direto? O Dexie até tem isso
 * (`liveQuery`), mas ele avisaria também das escritas feitas pela PRÓPRIA
 * sincronização, e uma sincronização dispararia outra, sem fim. Avisar à
 * mão, só nas ações do usuário, evita esse laço.
 */

type Ouvinte = () => void

// `Set` em vez de lista: a mesma função não entra duas vezes, e remover é fácil.
const ouvintes = new Set<Ouvinte>()

/** Chamado pelas funções de escrita de db/ depois de gravar. */
export function avisarMudancaLocal(): void {
  for (const ouvinte of ouvintes) ouvinte()
}

/** Passa a ser avisado das mudanças. Devolve a função que cancela o aviso. */
export function aoMudarLocal(ouvinte: Ouvinte): () => void {
  ouvintes.add(ouvinte)
  return () => {
    ouvintes.delete(ouvinte)
  }
}
