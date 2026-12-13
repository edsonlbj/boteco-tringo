/**
 * env.d.ts — Tipos das variáveis de ambiente do Vite
 * ===================================================
 * Um arquivo `.d.ts` só DECLARA tipos (não gera código). Aqui dizemos ao
 * TypeScript quais variáveis `import.meta.env.VITE_...` existem. Sem isso,
 * um erro de digitação como `VITE_SUPABSE_URL` passaria despercebido.
 *
 * Elas são `string | undefined` (opcionais, `?`) porque o login é opcional:
 * o app precisa funcionar mesmo sem elas (veja src/db/supabase.ts).
 *
 * Analogia: é como declarar os `define`/parâmetros esperados do build no
 * pacote de configuração, para o compilador checar quem os usa.
 * Docs: https://vite.dev/guide/env-and-mode#intellisense-for-typescript
 */
interface ImportMetaEnv {
  /** Endereço do projeto, ex.: https://<ref>.supabase.co */
  readonly VITE_SUPABASE_URL?: string
  /** Chave pública do projeto, ex.: sb_publishable_... */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
