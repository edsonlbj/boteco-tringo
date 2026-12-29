# Próximas features

O que pode vir depois da Fase 6 e do catálogo. Nada aqui está implementado.
Os itens estão separados pela **origem**: o que o dono do projeto pediu e o
que é só sugestão da IA.

Registrado em 29/12/2026. (Agentes: os pontos "a definir" são decisões do
dono do projeto; pergunte antes de implementar. As sugestões da seção 2 só
entram em desenvolvimento se ele as aprovar.)

| # | Feature | Origem | Situação |
|---|---|---|---|
| 1.1 | Mudar o nome do aplicativo | dono do projeto | falta escolher o nome |
| 1.2 | Sincronizar com mais frequência, conforme as ações do usuário | dono do projeto | cenário definido; falta aprovar a solução |
| 2.1 | Lista de compras | sugestão da IA (Claude) | não avaliada |
| 2.2 | Navegar pelo catálogo | sugestão da IA (Claude) | não avaliada |
| 2.3 | Busca e filtros | sugestão da IA (Claude) | não avaliada |
| 2.4 | Ajuste de porções | sugestão da IA (Claude) | não avaliada |
| 2.5 | Aviso de vencimento ao abrir o app | sugestão da IA (Claude) | não avaliada |

As decisões técnicas em aberto (Supabase, domínio etc.) continuam em
[`fase-6.md`](fase-6.md#decisões-pendentes).

---

## 1. Pedidas pelo dono do projeto

### 1.1 Mudar o nome do aplicativo

**Definido pelo dono do projeto (29/12/2026):** mudar **só o que aparece
para o usuário**, como o link e o nome do app no celular. Nomes internos
ficam como estão.

**A definir:** o nome novo.

**Muda (o usuário vê):**

| O quê | Onde |
|---|---|
| Nome do app no celular | `name` e `short_name` (hoje "Tringo") em `vite.config.ts` |
| Título da aba do navegador | `<title>` em `index.html` |
| Título no topo do app | `src/App.tsx` |
| Nome do arquivo de backup e mensagem de erro | `src/domain/backup.ts` |
| Remetente e texto do e-mail com o código | Brevo e modelos de e-mail do Supabase (painel) |
| Link | endereço do projeto no Vercel (painel) |

Os testes que conferem esses textos mudam junto.

**Não muda (interno):** nome do repositório, `package.json`, projetos do
Supabase e, principalmente, estes dois:

- `new Dexie('boteco-tringo')`, em `src/db/db.ts`: é o nome do banco no
  aparelho. Com outro nome, o app abriria um banco **vazio**.
- `APP_DO_BACKUP`, em `src/domain/backup.ts`: é o que reconhece um backup.
  Com outro valor, os backups antigos seriam recusados.

**Cuidado com o link.** O navegador guarda o IndexedDB **por origem** (o
endereço do site). No link novo, o app começa com o banco vazio, mesmo sem
mudar nada no código; os dados continuam guardados no link antigo. Analogia:
o mesmo programa rodando em outro chip, com outra memória. Antes da troca:

1. no link antigo, entrar na conta e sincronizar, ou exportar um backup;
2. abrir o link novo, entrar na conta ou importar o backup, e instalar o app
   de novo no celular;
3. manter o link antigo no ar até todos terem migrado.

**A verificar:** como um PWA já instalado recebe o nome novo, se o link não
mudar. Depende do navegador e do sistema.

Docs: <https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/name>
      <https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria>

### 1.2 Sincronizar com mais frequência, conforme as ações do usuário

**Cenário que preocupa o dono do projeto (29/12/2026):** adicionar
ingredientes, sair do app logo em seguida, e a mudança não chegar à nuvem.
É uma preocupação preventiva: o problema não foi observado.

**O que já existe** (`src/db/sincronizador.ts`), com alguém logado:

| Gatilho | Quando |
|---|---|
| Entrar na conta, ou abrir o app já logado | na hora |
| Mudar os dados (geladeira, receitas, importar backup) | 2 s depois da última mudança |
| A internet voltar | na hora |
| O app voltar para a frente da tela | na hora |
| Botão "Sincronizar agora" | na hora |

**O cenário pode acontecer.** A mudança espera 2 s antes de ser enviada. Se o
app for fechado ou suspenso nesse intervalo (ou no meio do envio), ela não
sai naquele momento.

**Mas nada se perde.** Ela já está gravada no aparelho, e cada rodada compara
o aparelho inteiro com a nuvem; então ela sobe na próxima vez que o app abrir
**naquele aparelho**, com internet. O efeito real é **atraso**: até lá, os
outros aparelhos não veem a mudança.

**Proposta da IA (Claude), a aprovar:** sincronizar também quando o app **sai
da frente da tela**, se houver mudança esperando os 2 s. O evento é o mesmo
`visibilitychange` já usado na volta, agora com o estado `hidden`. Analogia:
um *flush* do buffer de escrita antes de desligar o clock.

- Só dispara com mudança pendente, então quase não aumenta o consumo.
- **Não é garantia.** Uma rodada baixa, compara e envia, e o celular pode
  suspender o app no meio. Aí vale o de sempre: sobe na próxima abertura.
- Complemento possível: reduzir os 2 s, ao custo de mais rodadas.

**A definir:**

- [ ] Aprovar a proposta?
- [ ] Incluir outras ações? Ex.: sincronizar ao trocar de tela, ou de tempos
      em tempos com o app aberto. Isso resolve outro problema: **receber**
      mais cedo o que mudou em outro aparelho.

Docs: <https://developer.mozilla.org/pt-BR/docs/Web/API/Document/visibilitychange_event>

---

## 2. Sugestões da IA (Claude)

**Estas ideias não foram pedidas pelo dono do projeto.** São sugestões do
Claude, feitas em 29/12/2026 depois de ler o estado do projeto. Podem ser
aprovadas, mudadas ou descartadas.

### 2.1 Lista de compras

Juntar numa lista os ingredientes que faltam nas receitas de "Falta pouco".
O algoritmo de sugestão já calcula o que falta (`faltando`). Completa o
ciclo "o que tenho → o que cozinho → o que compro".

É a que o Claude recomenda fazer primeiro, entre as sugestões.

### 2.2 Navegar pelo catálogo

Uma forma de ver todas as receitas do catálogo. Hoje uma receita dele só
aparece nas sugestões se usar algo da geladeira.

### 2.3 Busca e filtros

Procurar receitas pelo nome e filtrar por tempo, categoria ou tag. Fica mais
útil junto com a 2.2.

### 2.4 Ajuste de porções

Recalcular as quantidades para outro número de porções. Cuidados: a
quantidade é opcional, e parte do catálogo não informa o rendimento.

### 2.5 Aviso de vencimento ao abrir o app

Um resumo no topo, como "3 itens vencem em breve". Em parte já existe: cada
item da geladeira tem um selo de validade, e as sugestões priorizam o que
está para vencer. A novidade seria só o resumo.
