/**
 * supabase.ts — O cliente do Supabase (um só para o app inteiro)
 * ===============================================================
 * O `createClient` monta o objeto que conversa com o projeto Supabase: login
 * (`supabase.auth`) e, a partir da PR 6.4, as tabelas (`supabase.from(...)`).
 *
 * POR QUE UM SÓ? O cliente guarda a sessão (o "crachá" JWT) e renova o
 * token sozinho em segundo plano. Dois clientes seriam dois "donos" da mesma
 * sessão, brigando pelo mesmo espaço no localStorage. Por isso ele é criado
 * uma vez, aqui, e importado por quem precisar (padrão "singleton").
 *
 * CONFIGURAÇÃO POR VARIÁVEIS DE AMBIENTE. O endereço do projeto e a chave
 * vêm de `import.meta.env`, que o Vite preenche a partir dos arquivos `.env`
 * no momento do build. Só as variáveis que começam com `VITE_` chegam ao
 * navegador (uma proteção contra vazar segredos por engano).
 * Veja `.env.example` e docs/fase-6.md.
 * Docs: https://vite.dev/guide/env-and-mode
 *
 * A CHAVE É PÚBLICA, E TUDO BEM. A chave "publishable" (sb_publishable_...)
 * vai dentro do JavaScript do app, que qualquer um pode baixar e ler. Ela só
 * identifica o projeto. Quem protege os dados é a Row Level Security da PR
 * 6.2: sem um JWT de login válido, o papel é `anon`, que não acessa nada.
 * (A chave SECRETA, `service_role`/`sb_secret_...`, ignora a RLS e NUNCA
 * pode aparecer no app.)
 * Docs: https://supabase.com/docs/guides/api/api-keys
 *
 * LOGIN OPCIONAL, CONFIGURAÇÃO TAMBÉM. Sem as variáveis (ex.: no CI, ou numa
 * cópia do projeto sem `.env.local`), `supabase` fica `null` e o app
 * funciona só local, como antes da Fase 6. A tela "Conta" mostra um aviso.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './supabase.types'

const url = import.meta.env.VITE_SUPABASE_URL
const chave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/**
 * `SupabaseClient<Database>`: o cliente "conhece" o schema gerado em
 * supabase.types.ts. Na PR 6.4, `supabase.from('receitas')` já saberá quais
 * colunas existem e de que tipo, e o `tsc` acusa um nome errado.
 */
export const supabase: SupabaseClient<Database> | null =
  url && chave
    ? createClient<Database>(url, chave, {
        auth: {
          // Guarda a sessão no localStorage: fechar e abrir o app não desloga.
          persistSession: true,
          // Renova o token de acesso (vale ~1 hora) antes de ele vencer.
          autoRefreshToken: true,
          // Não procura sessão no endereço da página: isso só serve para o
          // login por LINK, que não usamos (escolhemos o código de 6 dígitos).
          detectSessionInUrl: false,
        },
      })
    : null
