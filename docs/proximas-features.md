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
| 1.2 | Sincronizar com mais frequência, conforme as ações do usuário | dono do projeto | falta definir as ações |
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

**A definir:** o nome novo.

O nome aparece em dois tipos de lugar, e a diferença importa. Analogia:
trocar o rótulo de um registrador na documentação é inofensivo; trocar o
**endereço** dele quebra o software que já o usa.

**Texto visível (pode trocar):**

- `index.html` (`<title>`), `vite.config.ts` (manifest do PWA) e o título em
  `src/App.tsx`;
- a mensagem de erro e o nome do arquivo de backup em `src/domain/backup.ts`;
- os testes que conferem esses textos;
- `README.md`, `AGENTS.md` e os guias em `docs/`;
- fora do código: o remetente (Brevo) e os modelos de e-mail do Supabase, em
  dev e prod, e o endereço no Vercel, se for mudar também.

**Identificador interno (não trocar sem cuidado):**

- `new Dexie('boteco-tringo')`, em `src/db/db.ts`: é o nome do banco no
  aparelho. Com outro nome, o app abriria um banco **vazio**, e os dados do
  usuário pareceriam ter sumido.
- `APP_DO_BACKUP`, em `src/domain/backup.ts`: é o que reconhece um backup.
  Com outro valor, os backups antigos seriam recusados.

O mais simples é manter os dois identificadores como estão: o usuário não os
vê na interface.

**A verificar:** como um PWA já instalado recebe o nome novo. Depende do
navegador e do sistema; pode ser preciso reinstalar o ícone.
Docs: <https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/name>

### 1.2 Sincronizar com mais frequência, conforme as ações do usuário

**A definir:** quais ações devem disparar uma sincronização.

**O que já existe** (`src/db/sincronizador.ts`), com alguém logado:

| Gatilho | Quando |
|---|---|
| Entrar na conta, ou abrir o app já logado | na hora |
| Mudar os dados (geladeira, receitas, importar backup) | 2 s depois da última mudança |
| A internet voltar | na hora |
| O app voltar para a frente da tela | na hora |
| Botão "Sincronizar agora" | na hora |

Ou seja, o que o usuário **grava** já é enviado logo em seguida. A lacuna é
**receber**: com o app aberto e parado na frente, uma mudança feita em outro
aparelho só chega no próximo gatilho.

**Candidatas, para começar a conversa** (levantadas pela IA; nenhuma foi
decidida):

- trocar de tela dentro do app, ou só ao abrir "Sugestões";
- de tempos em tempos, enquanto o app está visível;
- ao sair do app, sem esperar os 2 s.

**Perguntas a responder:**

- [ ] Que situação motivou o pedido? Ex.: a geladeira do celular demorou a
      aparecer no computador.
- [ ] Quais ações entram na lista?
- [ ] Qual o intervalo mínimo entre rodadas? Cada uma consulta a nuvem e
      gasta bateria, dados e a cota do plano gratuito.
- [ ] Mais rodadas tornam mais provável dois aparelhos sincronizarem juntos.
      Rever a [decisão G](fase-6.md#g-corrida-entre-dois-aparelhos-sincronizando-juntos)?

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
