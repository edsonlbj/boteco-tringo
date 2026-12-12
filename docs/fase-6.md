# Fase 6: Sincronização na nuvem (guia de estudo)

A Fase 6 leva os dados do usuário para a nuvem (Supabase), mantendo o app
funcionando offline. O planejamento e as opções avaliadas estão em
[`sync-nuvem.md`](sync-nuvem.md). A fase é dividida em PRs pequenas:

| PR | Conteúdo | Status |
|---|---|---|
| **6.1** | Ids em UUID + `atualizadoEm` (banco local, sem nuvem) | ✅ este guia |
| 6.2 | Schema SQL + Row Level Security no Supabase | a fazer |
| 6.3 | Login opcional | a fazer |
| 6.4 | `db/sync.ts`: enviar e receber dados | a fazer |
| 6.5 | GitHub Actions aplicando as migrations na produção | a fazer |

---

## PR 6.1: ids UUID e `atualizadoEm`

Esta PR não muda nada que o usuário veja. Ela prepara o banco local para a
sincronização. Na analogia de hardware, muda o "barramento de endereços" de
todo o app.

### 1. Arquivos

```
src/
  domain/
    ids.ts                 # NOVO: novoId() (UUID), agoraISO(), ehUuid()
    migracaoUuid.ts        # NOVO: converterDadosV1(), conversão número → UUID
    migracaoUuid.test.ts
    tipos.ts               # Id = string; tipo Registro { id, atualizadoEm }
    backup.ts              # formato versão 2; aceita e converte arquivos versão 1
    ingredientes.ts        # novoIngrediente() sem id/atualizadoEm
    receitas.ts            # RascunhoReceita sem id/atualizadoEm
  db/
    db.ts                  # versões 2 e 3 do schema (a migração)
    migracao.test.ts       # NOVO: simula o banco da Fase 5 sendo atualizado
    ingredientes.ts, despensa.ts, receitas.ts   # geram id e atualizadoEm ao gravar
```

### 2. Por que UUID?

Até a Fase 5, o banco dava os ids contando: 1, 2, 3... (`++id` no schema do
Dexie). Com sincronização, cada aparelho tem o seu banco, e todos criam
registros ao mesmo tempo, às vezes offline. Se o celular e o computador
contarem sozinhos, os dois criam um "ingrediente 5" diferente, e as duas
cópias colidem quando se encontram.

Um **UUID** é um número aleatório de 122 bits, escrito como texto
(`3f2b8c1e-9a4d-4f6e-8b1a-2c3d4e5f6a7b`). A chance de dois aparelhos
sortearem o mesmo valor é desprezível. Cada aparelho gera os seus ids
sozinho, sem combinar com ninguém: `crypto.randomUUID()`.

Analogia: é como trocar um contador de transações local (único só dentro de
um mestre) por um ID global `{mestre, número}`, para que transações de vários
mestres no mesmo barramento nunca se confundam.

### 3. `atualizadoEm`: o carimbo de tempo

Todo registro principal (ingrediente, item da despensa, receita) ganhou o
campo `atualizadoEm`, com o instante da última gravação em UTC
(`"2026-12-12T18:30:00.000Z"`). Na PR 6.4, quando o mesmo registro tiver sido
alterado em dois aparelhos, este campo decide quem vence ("a última escrita
vence").

Duas decisões de projeto:

- **O campo é obrigatório no tipo** (`Registro = { id; atualizadoEm }`).
  Assim o TypeScript recusa criar um registro sem carimbo. Mas atenção: num
  `update` parcial (`db.despensa.update(id, { validade })`) o compilador não
  tem como exigir o carimbo. Por isso há um teste em `despensa.test.ts`
  conferindo que `definirValidade` renova o `atualizadoEm`.
- **As ligações receita ↔ ingrediente não têm carimbo.** Elas pertencem à
  receita: toda vez que a lista de ingredientes muda, a receita inteira é
  regravada e ganha um `atualizadoEm` novo. Na sincronização, a receita viaja
  junto com a sua lista.

### 4. A lição principal: não dá para trocar a chave primária

A primeira ideia seria trocar `'++id, ...'` por `'id, ...'` no schema e
pronto. O Dexie recusa:

```
UpgradeError: Not yet support for changing primary key
```

A chave primária é a estrutura de endereçamento do armazenamento do
IndexedDB, e o banco não sabe reorganizá-la no lugar. A solução foi uma
migração em **duas versões** (veja `db/db.ts`):

```
versão 1 (Fase 5)         versão 2                         versão 3
┌──────────────┐   lê,    ┌───────────────────┐   recria   ┌──────────────┐
│ ingredientes │ converte │ migracaoUuid      │   tabelas  │ ingredientes │
│ despensa     │ ───────► │ (foto dos dados   │ ─────────► │ despensa     │
│ receitas     │ e apaga  │  já convertidos)  │  com chave │ receitas     │
│ ingr.Receita │          └───────────────────┘  nova e    │ ingr.Receita │
└──────────────┘                                 copia     └──────────────┘
```

Analogia: para trocar o esquema de endereçamento de uma memória, copia-se o
conteúdo para um buffer, reformata-se a memória e restaura-se do buffer.

Por que é seguro:

- As versões 2 e 3 rodam na **mesma transação** de atualização. Se algo
  falhar no meio, o banco continua inteiro na versão 1.
- O Dexie só apaga as tabelas marcadas com `null` **depois** que o `upgrade`
  daquela versão termina, então dá para ler os dados antigos dentro dele.
- Quem instala o app do zero não passa por isso: o Dexie cria direto as
  tabelas da versão 3.

### 5. Uma conversão, dois usos

Dados com ids numéricos podem aparecer em dois lugares: no banco de quem já
usava o app e em arquivos de backup feitos antes desta fase. A conversão é a
mesma, então ela mora em **uma** função pura,
`converterDadosV1(dados, gerarId, agora)`, chamada pelos dois:

- `db/db.ts`, no `upgrade` da versão 2;
- `domain/backup.ts`, ao importar um arquivo com `"versao": 1`.

O formato do backup passou para a **versão 2** (ids UUID + `atualizadoEm`).
Os arquivos antigos continuam sendo aceitos: são validados com as regras da
versão 1 e depois convertidos.

O gerador de ids e o instante entram como **parâmetros** para que os testes
usem valores previsíveis (`"id-1"`, `"id-2"`...), como um seed fixo numa
simulação.

### 6. Armadilha: `crypto.randomUUID()` exige contexto seguro

O navegador só oferece `crypto.randomUUID()` em páginas **HTTPS** ou em
**`localhost`**. Se você rodar `npm run dev -- --host` e abrir no celular
pelo IP da rede (`http://192.168.x.x:5173`), a página não é um contexto
seguro, a função não existe e o app quebra ao gravar qualquer coisa.

Para testar no celular, use o **preview da Vercel** da PR (HTTPS), ou
`npm run preview` no próprio computador.
Docs: <https://developer.mozilla.org/pt-BR/docs/Web/Security/Secure_Contexts>

### 7. Testes

- `domain/migracaoUuid.test.ts`: casos de borda da conversão (banco vazio,
  mesmo número em tabelas diferentes, órfãos descartados).
- `domain/backup.test.ts`: arquivos da versão 2 e conversão de arquivos da
  versão 1; recusa de id que não é UUID e de registro sem `atualizadoEm`.
- `db/migracao.test.ts`: cria um banco **como a Fase 5 o deixava** (schema
  da versão 1, ids 1, 2, 3...), abre o banco do app e confere que os dados
  sobreviveram com UUIDs e referências corretas. É um teste de
  compatibilidade com o "firmware" anterior.

**Injeção de falha.** Quando um teste de migração passa de primeira, vale
desconfiar: ele está mesmo exercitando a migração? Para conferir,
introduzimos de propósito um bug no conversor (o item da despensa passou a
apontar para um ingrediente inexistente) e o teste falhou, como devia. Depois
o bug foi desfeito. É o mesmo princípio de injetar erros no DUT para provar
que o checker os detecta.

### 8. O que ficou para a PR 6.4 (e por quê)

O plano previa também *soft delete* (marcar `apagadoEm` em vez de apagar).
Isso ficou para a PR da sincronização, por dois motivos:

- **Ainda não há o que sincronizar.** Exclusões feitas antes do primeiro
  envio para a nuvem não precisam ser lembradas: a nuvem nunca viu aqueles
  registros.
- **Soft delete esbarra nos índices únicos.** Um item "apagado" que continua
  na tabela ainda ocupa o índice `&ingredienteId`: tirar o tomate da
  geladeira e colocá-lo de volta daria erro. A forma de registrar exclusões
  (campo no registro ou uma tabela separada de "lápides") será decidida junto
  com o desenho do envio e recebimento.

### 9. Antes de atualizar o app no seu celular

A migração foi testada com o IndexedDB falso (fake-indexeddb). Por
precaução, antes de abrir a versão nova do app no aparelho onde estão os seus
dados reais, **faça um backup** (tela 💾 Backup). Se algo der errado, o
backup da versão 1 pode ser importado na versão nova.

### 10. Exercícios

1. Abra o DevTools do navegador (Application → IndexedDB → boteco-tringo) e
   compare as chaves das tabelas antes e depois de atualizar o app.
2. Em `migracao.test.ts`, acrescente um ingrediente "órfão" no banco da
   Fase 5 (um item da despensa com `ingredienteId: 999`) e confira que a
   migração o descarta sem falhar.
3. Por que `converterDadosV1` gera os ids dos ingredientes **antes** de
   converter a despensa? O que aconteceria se a ordem fosse invertida?

### 11. Referências

- `crypto.randomUUID()`: <https://developer.mozilla.org/pt-BR/docs/Web/API/Crypto/randomUUID>
- Contextos seguros: <https://developer.mozilla.org/pt-BR/docs/Web/Security/Secure_Contexts>
- UUID (RFC 9562): <https://www.rfc-editor.org/rfc/rfc9562>
- Dexie, versões e upgrade: <https://dexie.org/docs/Version/Version.upgrade()>
- Dexie, sintaxe do schema: <https://dexie.org/docs/Version/Version.stores()>
- Tipos de interseção (`&`): <https://www.typescriptlang.org/docs/handbook/2/objects.html#intersection-types>
- Tipagem estrutural: <https://www.typescriptlang.org/docs/handbook/type-compatibility.html>
- `Array.prototype.flatMap`: <https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Array/flatMap>
