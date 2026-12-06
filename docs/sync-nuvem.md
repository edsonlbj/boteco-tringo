# Sincronização na nuvem por usuário (planejamento futuro)

> **Status: ideia para o futuro, ainda não implementada.** Hoje o app é
> local-first, sem login e sem backend. Este guia registra a decisão de
> direção e as informações levantadas, para quando a fase começar. Pelo
> `AGENTS.md`, nada de nuvem entra no código sem pedido explícito.

---

## 1. O problema

Hoje cada aparelho tem seu próprio banco (IndexedDB, via Dexie). Se o usuário
troca de celular ou usa o app no computador e no celular, os dados não vão
junto. A ideia é que cada usuário tenha **seus dados salvos na nuvem**,
separados dos dados dos outros usuários, sem perder o funcionamento offline.

Isso pede duas peças:

1. **Autenticação**: saber *quem* é o usuário (login).
2. **Sincronização**: manter o banco local e a cópia na nuvem coerentes.

### Analogia com hardware

O IndexedDB é um **cache local** e o servidor é a **memória principal**. O
difícil não é guardar os dados, é a **coerência**: o usuário pode editar
offline em dois aparelhos, e depois as duas cópias precisam ser reconciliadas.
É o mesmo tipo de problema de um protocolo de coerência de cache, só que com
latências de horas em vez de ciclos.

---

## 2. Opções avaliadas (planos gratuitos)

| Serviço | Pontos fortes | Pontos fracos |
|---|---|---|
| **Supabase** (escolhido) | Postgres (SQL de verdade), autenticação pronta, Row Level Security, MCP oficial | A sincronização com o Dexie é escrita por nós. Projetos grátis pausam após ~1 semana sem uso |
| Dexie Cloud | Integração direta com o Dexie que já usamos, sync e conflitos resolvidos | Esconde quase tudo (aprende-se pouco), plano grátis pequeno, sem MCP |
| Firebase (Firestore) | Offline e sync embutidos, MCP oficial | NoSQL, substituiria o Dexie ou duplicaria o banco local |
| Cloudflare Workers + D1 | Plano grátis generoso, MCP oficial | Autenticação por nossa conta |
| PocketBase (servidor próprio) | Simples, um binário só | Administrar servidor (backup, HTTPS, atualizações) |

Os limites dos planos gratuitos mudam com frequência. Confira a página de
preços antes de começar: <https://supabase.com/pricing>.

### Por que o Supabase

- O projeto é de **estudo**: o Supabase ensina SQL, autenticação, segurança
  no banco e sincronização, em vez de esconder tudo.
- **Row Level Security (RLS)**: regras no próprio Postgres do tipo "cada
  usuário só enxerga as linhas em que `user_id = auth.uid()`". O isolamento
  fica garantido pelo banco, não pelo código do app. É como garantir o
  isolamento por hardware em vez de confiar no software.
- Tem **servidor MCP oficial**, que funciona com o Orca (seção 4).

---

## 3. Esboço da arquitetura

```
 Aparelho (offline-first)                  Nuvem (Supabase)
┌────────────────────────────┐            ┌──────────────────────────┐
│ UI (React)                 │            │ Auth (login por e-mail)  │
│   ↕                        │   sync     │ Postgres                 │
│ db/ (Dexie / IndexedDB) ◄──┼────────────┼─► tabelas com user_id    │
│   ↕                        │  (quando   │   + Row Level Security   │
│ domain/ (funções puras)    │  online)   │                          │
└────────────────────────────┘            └──────────────────────────┘
```

Princípios que continuam valendo:

- **O app continua funcionando offline.** O Dexie segue como fonte local, e a
  nuvem é uma cópia sincronizada quando há conexão.
- **O `domain/` não muda.** A sincronização é um detalhe de `db/` (por
  exemplo, um módulo `db/sync.ts`), e o `domain/` não conhece a nuvem.
- **Login é opcional.** Quem não fizer login continua usando o app só local.

Decisões em aberto para a fase:

- Como identificar registros entre aparelhos: IDs gerados no cliente (UUID,
  `crypto.randomUUID()`) em vez de autoincremento, para não haver colisão.
- Estratégia de conflito: começar com "a última escrita vence", usando um
  campo `atualizadoEm` em cada registro.
- Exclusões: marcar como apagado (*soft delete*, campo `apagadoEm`) para que a
  exclusão também seja sincronizada.
- Ingredientes "do sistema" (compartilhados) e ingredientes criados pelo
  usuário (com `user_id`).

Pré-requisito sugerido: o **backup em JSON** da Fase 5. Ele já resolve "troquei
de celular" sem servidor e obriga a definir um formato de exportação dos dados,
que ajuda na sincronização depois.

---

## 4. Supabase conectado ao Orca via MCP

### O que é MCP

O **MCP** (*Model Context Protocol*) é um padrão para dar a um agente de IA
ferramentas que operam um serviço externo. Com o servidor MCP do Supabase
configurado no Orca, os agentes (Claude Code, Codex) conseguem, por exemplo:

- listar e criar tabelas, e aplicar **migrations**;
- escrever e testar as políticas de **Row Level Security**;
- rodar SQL e consultar **logs**;
- **gerar os tipos TypeScript** a partir do esquema do banco, para que o
  código e o banco não divirjam.

Analogia: o MCP é como uma interface de debug (JTAG) do serviço. O agente
passa a enxergar e mexer no backend, em vez de só escrever código "às cegas".
E gerar os tipos a partir do banco equivale a gerar o pacote de registradores
a partir da especificação: uma fonte única da verdade.

### Como configurar (quando a fase começar)

1. Criar uma conta e um **projeto de desenvolvimento** no Supabase
   (<https://supabase.com/dashboard>). Não use o projeto de produção para isso.
2. Adicionar o servidor MCP do Supabase no Orca. O servidor é hospedado, em
   `https://mcp.supabase.com/mcp`, e o login é feito pelo navegador (OAuth).
   - Pela linha de comando, o Orca tem `orca mcp list` para conferir os
     servidores configurados. A inclusão é feita nas configurações do Orca.
   - Alternativa: no Claude Code, que roda dentro do Orca, usar
     `claude mcp add --transport http supabase "https://mcp.supabase.com/mcp?project_ref=<ref>&read_only=true"`.
3. Conferir com `orca mcp list` (ou `/mcp` dentro do Claude Code).

### Cuidados de segurança

- O servidor MCP age **com as suas credenciais**: o que o agente fizer, é
  como se você tivesse feito.
- Comece em **modo só leitura** (`read_only=true`) e restrito a **um único
  projeto** (`project_ref=<ref>`). Libere escrita só quando for necessário.
- Use sempre um projeto de **desenvolvimento**, nunca o banco com dados reais
  de usuários.
- Revise as migrations que o agente propuser antes de aplicar, como faria com
  qualquer mudança de RTL antes de mandar para a regressão.

---

## 5. Referências

- Supabase, documentação geral: <https://supabase.com/docs>
- Supabase + MCP: <https://supabase.com/docs/guides/getting-started/mcp>
- Row Level Security: <https://supabase.com/docs/guides/database/postgres/row-level-security>
- Supabase Auth: <https://supabase.com/docs/guides/auth>
- Gerar tipos TypeScript: <https://supabase.com/docs/guides/api/rest/generating-types>
- O que é MCP: <https://modelcontextprotocol.io/introduction>
- Dexie Cloud (alternativa): <https://dexie.org/cloud/>
- `crypto.randomUUID()` (MDN): <https://developer.mozilla.org/pt-BR/docs/Web/API/Crypto/randomUUID>
