/**
 * supabase.types.ts — Tipos TypeScript GERADOS a partir do banco da nuvem
 * ========================================================================
 * NÃO EDITE À MÃO. Este arquivo é gerado a partir do schema do Postgres do
 * Supabase (as migrations em supabase/migrations/). Depois de cada migration
 * nova, gere de novo:
 *   - pelo MCP do Supabase (ferramenta `generate_typescript_types`), ou
 *   - pela linha de comando:
 *     npx supabase gen types typescript --project-id <ref> > src/db/supabase.types.ts
 *     (e recoloque este cabeçalho)
 *
 * Por que gerar em vez de escrever? Fonte única da verdade: se o banco e o
 * código divergirem (uma coluna renomeada, um campo que virou obrigatório),
 * o `tsc` aponta o erro na compilação, e não em produção.
 * Analogia: gerar o pacote de registradores (UVM RAL, headers C) a partir da
 * especificação, em vez de digitá-lo de novo.
 *
 * Como ler: para cada tabela há três "visões" do mesmo registro:
 *   Row     o que vem do banco numa leitura (tudo presente; NULL vira `null`)
 *   Insert  o que se manda ao inserir (colunas com default ficam opcionais,
 *           como `user_id`, preenchido por `auth.uid()`)
 *   Update  o que se manda ao alterar (tudo opcional: muda só o informado)
 *
 * Usado por src/db/nuvem.ts (PR 6.4), que traduz entre estes tipos
 * (snake_case) e os de src/domain/tipos.ts (camelCase).
 *
 * Docs: https://supabase.com/docs/guides/api/rest/generating-types
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      despensa: {
        Row: {
          atualizado_em: string
          id: string
          ingrediente_id: string
          quantidade: number | null
          unidade: string | null
          user_id: string
          validade: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em: string
          id: string
          ingrediente_id: string
          quantidade?: number | null
          unidade?: string | null
          user_id?: string
          validade?: string | null
        }
        Update: {
          atualizado_em?: string
          id?: string
          ingrediente_id?: string
          quantidade?: number | null
          unidade?: string | null
          user_id?: string
          validade?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "despensa_ingrediente_id_user_id_fkey"
            columns: ["ingrediente_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ingredientes"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      exclusoes: {
        Row: {
          apagado_em: string
          id: string
          tabela: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          apagado_em: string
          id: string
          tabela: string
          user_id?: string
        }
        Update: {
          apagado_em?: string
          id?: string
          tabela?: string
          user_id?: string
        }
        Relationships: []
      }
      ingredientes: {
        Row: {
          atualizado_em: string
          basico: boolean
          id: string
          nome: string
          nome_normalizado: string
          sinonimos: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em: string
          basico?: boolean
          id: string
          nome: string
          nome_normalizado: string
          sinonimos?: string[]
          user_id?: string
        }
        Update: {
          atualizado_em?: string
          basico?: boolean
          id?: string
          nome?: string
          nome_normalizado?: string
          sinonimos?: string[]
          user_id?: string
        }
        Relationships: []
      }
      ingredientes_receita: {
        Row: {
          ingrediente_id: string
          opcional: boolean
          ordem: number | null
          quantidade: number | null
          receita_id: string
          unidade: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ingrediente_id: string
          opcional?: boolean
          ordem?: number | null
          quantidade?: number | null
          receita_id: string
          unidade?: string | null
          user_id?: string
        }
        Update: {
          ingrediente_id?: string
          opcional?: boolean
          ordem?: number | null
          quantidade?: number | null
          receita_id?: string
          unidade?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ingredientes_receita_ingrediente_id_user_id_fkey"
            columns: ["ingrediente_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ingredientes"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "ingredientes_receita_receita_id_user_id_fkey"
            columns: ["receita_id", "user_id"]
            isOneToOne: false
            referencedRelation: "receitas"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      receitas: {
        Row: {
          atualizado_em: string
          id: string
          modo_preparo: string
          nome: string
          porcoes: number
          tags: string[]
          tempo: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em: string
          id: string
          modo_preparo: string
          nome: string
          porcoes: number
          tags?: string[]
          tempo?: number | null
          user_id?: string
        }
        Update: {
          atualizado_em?: string
          id?: string
          modo_preparo?: string
          nome?: string
          porcoes?: number
          tags?: string[]
          tempo?: number | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
