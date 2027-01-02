# Fase 5: Validade, "Cozinhei!" e backup em JSON (guia de estudo)

> **Atualização (02/01/2027): a tela de backup foi removida.** Com a
> sincronização da Fase 6, a cópia dos dados passou a ficar na nuvem. Os
> trechos sobre backup continuam aqui como material de estudo (a lição sobre
> validar na fronteira vale para qualquer entrada externa), mas os arquivos
> `backup.*` e `TelaBackup.*` só existem no histórico do git. O exercício 3
> não funciona mais no app atual.
>
> O que não saiu junto: `converterDadosV1` (em `domain/migracaoUuid.ts`), que
> também atualiza bancos anteriores à Fase 6. Antes de apagar um módulo,
> procure **quem depende dele**: o tipo das tabelas convertidas e o teste
> completo da conversão moravam nos arquivos de backup e foram movidos.

Com o MVP pronto (Fase 4), esta fase fecha o ciclo do dia a dia:

- **⏰ Validade**: cada item da geladeira pode ter uma data de validade, e um
  selo colorido avisa o que vence logo ("vence amanhã") ou já venceu.
- **🍳 Cozinhei!**: nos cartões de "Dá para fazer agora", um botão pergunta
  *o que acabou* e tira esses ingredientes da geladeira.
- **💾 Backup**: uma tela nova para baixar todos os dados num arquivo `.json`
  e restaurá-los depois (ou em outro aparelho).

A seção "Em breve" da tela inicial saiu: tudo o que ela listava chegou.

---

## 1. Arquivos

```
src/
  domain/
    validade.ts            # NOVO: datas ISO + "situação" de uma validade
    validade.test.ts
    backup.ts              # NOVO: formato do arquivo + VALIDAÇÃO
    backup.test.ts
    sugestoes.ts           # Sugestao ganhou `naGeladeira`; datas foram para validade.ts
    receitas.ts            # + juntarNomes() ("ovo, leite e farinha")
  db/
    despensa.ts            # + definirValidade(), removerIngredientesDaDespensa()
    backup.ts              # NOVO: exportarDados(), importarBackup()
    backup.test.ts
  features/
    despensa/TelaGeladeira.tsx     # campo de validade + selo
    sugestoes/CartaoSugestao.tsx   # botão "Cozinhei!" + "O que acabou?"
    sugestoes/TelaSugestoes.tsx    # grava o "Cozinhei!" e avisa
    backup/TelaBackup.tsx          # NOVO: baixar / restaurar
  App.tsx                  # 4ª aba (Backup); sem a seção "Em breve"
```

**O schema do banco não mudou.** O campo `validade` já existia desde a
Fase 1 (até indexado), só não havia tela para preenchê-lo.

---

## 2. Validade (`domain/validade.ts`)

### Uma função, uma tabela de verdade

`estadoDaValidade(validade, hoje)` devolve a situação e uma frase:

| dias até vencer | situação | texto |
|---|---|---|
| sem validade | — (`undefined`) | nada |
| −1 | `vencido` | "venceu ontem" |
| −5 | `vencido` | "venceu há 5 dias" |
| 0 | `vence-em-breve` | "vence hoje" |
| 1 | `vence-em-breve` | "vence amanhã" |
| 2–3 | `vence-em-breve` | "vence em N dias" |
| 4 ou mais | `ok` | "vence em 25/12/2026" |

A tela só escolhe a cor pela situação (um `Record<SituacaoValidade, string>`,
como em `components/Aviso.tsx`).

### Duas implementações da mesma regra: confira uma contra a outra

A faixa "vence em breve" já existia em `venceEmBreve` (usada nas
sugestões). Agora `estadoDaValidade` também a calcula. Para garantir que
elas nunca discordem, um teste **varre** de −10 a +10 dias e compara as
duas. É a ideia de um **scoreboard** com modelo de referência: não testar só
alguns pontos, mas comparar dois modelos numa faixa inteira de entradas.

### Refatoração: mover sem mudar o comportamento

`paraDataISO`, `somarDias` e `venceEmBreve` moravam em `sugestoes.ts`. Como
a geladeira também passou a precisar delas, foram para `validade.ts`, junto
com os seus testes. Os testes vieram **sem alteração** e continuaram
passando: é isso que dá segurança para refatorar.

### `<input type="date">`

O navegador mostra um seletor de data e entrega o valor **no formato ISO**
`"AAAA-MM-DD"`, exatamente o que guardamos. Apagar a data dá `''`, que
convertemos em `undefined` ("sem validade"). No Dexie, `update(id, {
validade: undefined })` **remove** o campo do registro.

📚 [input type="date" (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/input/date) ·
[Table.update (Dexie)](https://dexie.org/docs/Table/Table.update())

### Estreitamento de tipo em vez de `!`

A tela agora lê `{ itens, hoje }` numa consulta só. No JSX, depois do teste
`dados === undefined ? <Carregando/> : ...`, o TypeScript **sabe** que nos
outros ramos `dados` existe (narrowing). Assim evitamos o operador `!`
("confie em mim, não é nulo"), que desliga a checagem em vez de usá-la.

📚 [Narrowing (typescriptlang.org)](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)

---

## 3. "Cozinhei!"

### Por que perguntar "o que acabou?"

A quantidade é **opcional** no app. Uma omelete gasta 2 ovos, não a dúzia.
Então o app não pode tirar tudo sozinho: ele mostra os ingredientes da
receita que estão na geladeira (o novo campo `Sugestao.naGeladeira`, sem os
básicos), **todos marcados**, e o usuário desmarca o que sobrou.

### Quem guarda qual estado

- O **cartão** guarda o estado da interface: o formulário está aberto? O
  que está marcado? Não grava nada.
- A **tela** recebe a lista do que acabou (`onCozinhar`), grava no banco e
  mostra o aviso. O aviso fica na tela porque, depois de tirar os
  ingredientes, o `useLiveQuery` recalcula e o cartão pode **sumir** do
  grupo "agora".

O formulário "O que acabou?" é um componente separado que só existe
enquanto está aberto. Fechar **desmonta** o componente, e o estado das
marcações some junto. Abrir de novo recomeça do zero. Isso é um recurso do
React, não um acidente: "o estado vive enquanto o componente vive".

📚 [Preserving and resetting state (react.dev)](https://react.dev/learn/preserving-and-resetting-state)

### Estado imutável com `Set`

```ts
setMarcados((anterior) => {
  const novo = new Set(anterior) // cópia
  ...
  return novo
})
```

O React decide se redesenha comparando o objeto **antigo** com o **novo**
(`Object.is`). Se alterássemos o mesmo `Set` (`anterior.add(id)`), seria o
mesmo objeto, e a tela não mudaria. Analogia: um registrador que só é
atualizado se o `enable` subir; mexer "por dentro" sem o enable não propaga.

📚 [Updating objects in state (react.dev)](https://react.dev/learn/updating-objects-in-state)

### `anyOf` + `delete`

```ts
db.despensa.where('ingredienteId').anyOf(ids).delete()
```

Usa o índice `ingredienteId` para achar vários itens de uma vez e apaga
todos numa operação. Devolve quantos apagou.

📚 [WhereClause.anyOf (Dexie)](https://dexie.org/docs/WhereClause/WhereClause.anyOf())

---

## 4. Backup

### Fluxo

```
Baixar:    exportarDados() ─► montarBackup(dados, agora) ─► JSON.stringify ─► Blob ─► <a download>
Restaurar: <input type=file> ─► File.text() ─► validarBackup(texto) ─► confirmação ─► importarBackup()
```

O arquivo:

```json
{
  "app": "boteco-tringo",
  "versao": 1,
  "exportadoEm": "2026-12-06T21:30:00.000Z",
  "dados": { "ingredientes": [...], "despensa": [...], "receitas": [...], "ingredientesReceita": [...] }
}
```

- `app` identifica o arquivo como nosso (e não um JSON qualquer).
- `versao` é a versão do **formato**. Se um dia ele mudar, o app consegue
  converter arquivos antigos, ou recusar os de uma versão mais nova.

### A lição principal: valide na fronteira

Os tipos do TypeScript **não existem** quando o código roda. `JSON.parse`
devolve qualquer coisa, e um arquivo pode ser de outro app, estar
corrompido ou ter sido editado à mão. Gravar isso direto no banco faria o
app quebrar depois, longe da causa.

Por isso `validarBackup` confere **tudo** na entrada:

1. É JSON? É um objeto com `app: "boteco-tringo"`? A versão é conhecida?
2. Cada tabela é uma lista? Cada registro tem os campos do tipo certo?
   (Os "esquemas" são **dados**: um objeto `campo → checker`.)
3. As **referências** batem? Todo `ingredienteId` aponta para um
   ingrediente que existe no arquivo? Não há ids repetidos? O IndexedDB não
   tem chave estrangeira, então ninguém mais checaria isso.

O resultado do `JSON.parse` é tipado como `unknown`, e não `any`. Com
`unknown`, o compilador **proíbe** usar o valor antes de provar o que ele é
(`typeof`, `Array.isArray`...). É o compilador nos obrigando a validar.

Analogia: os tipos estáticos são a largura declarada dos sinais; o que vem
de fora (arquivo, rede) passa por um **checker de protocolo** em tempo de
execução. E os testes de `backup.test.ts` são, em sua maioria, **testes
negativos**: injetam cada tipo de erro e conferem que o checker o detecta.

📚 [unknown (typescriptlang.org)](https://www.typescriptlang.org/docs/handbook/2/functions.html#unknown) ·
[JSON.parse (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse) ·
[Erros personalizados (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Error#tipos_de_erro_personalizados)

### Substituir, não juntar

Restaurar **substitui** tudo. Juntar (merge) exigiria decidir o que fazer
com a mesma receita nos dois lados, renumerar ids, reapontar referências.
Substituir é simples e previsível, e a tela pede confirmação antes.

A gravação acontece numa **transação** sobre as quatro tabelas: se falhar no
meio, nada muda, e os dados antigos continuam lá (há um teste que provoca
essa falha de propósito). Os registros são gravados **com os ids do
arquivo**, para as referências continuarem certas; e os próximos registros
novos continuam ganhando ids maiores (também testado).

### Baixar um arquivo sem servidor

```ts
const blob = new Blob([texto], { type: 'application/json' })
const url = URL.createObjectURL(blob)  // endereço temporário "blob:..."
link.href = url; link.download = nome; link.click()
URL.revokeObjectURL(url)               // libera a memória
```

📚 [Blob (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/API/Blob) ·
[URL.createObjectURL (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/API/URL/createObjectURL_static) ·
[a download (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/a#download)

---

## 5. Testes

Total do projeto ao fim da fase: **227 testes**.

- `domain/validade.test.ts`: datas, `diasEntre` como inverso de `somarDias`
  (uma *propriedade* testada em vários pontos) e o scoreboard
  `estadoDaValidade` × `venceEmBreve`.
- `domain/backup.test.ts`: ida e volta e, principalmente, arquivos ruins.
- `db/backup.test.ts`: exportar → apagar → importar → dados iguais; falha no
  meio não estraga nada.
- Telas: validade na geladeira, "Cozinhei!" (marcar, desmarcar, cancelar) e
  backup (baixar, restaurar, cancelar, arquivo inválido).

### Novas ferramentas de teste

- **Relógio falso** (`vi.useFakeTimers({ toFake: ['Date'] })` +
  `vi.setSystemTime`): a geladeira lê `new Date()`, então o teste fixa o
  dia. `toFake: ['Date']` troca **só** o `Date`: se os timers também fossem
  falsos, as esperas do banco e do `findBy` travariam.
  📚 [vi.useFakeTimers](https://vitest.dev/api/vi.html#vi-usefaketimers)
- **Dublês** (`vi.fn`, `vi.spyOn`): o jsdom não baixa arquivos e não tem
  `URL.createObjectURL`. Trocamos essas peças por funções que só registram
  como foram chamadas, e o teste lê o `Blob` capturado. Analogia: um monitor
  no lugar do periférico real. Restaurar os originais no `afterEach` é o
  "reset" que impede o dublê de vazar para outro teste.
  📚 [vi.fn](https://vitest.dev/api/vi.html#vi-fn) ·
  [vi.spyOn](https://vitest.dev/api/vi.html#vi-spyon)
- **`userEvent.upload`**: simula o usuário escolhendo um arquivo. Por padrão
  ele respeita o `accept` do input; com `applyAccept: false`, conseguimos
  mandar um `.txt` e testar a **nossa** validação.
  📚 [upload (user-event)](https://testing-library.com/docs/user-event/utility#upload)
- **`fireEvent.change`** para `<input type="date">`: o jsdom não tem o
  seletor de data de verdade; disparar a mudança de uma vez é o jeito
  confiável.

---

## 6. Lições aprendidas

1. **`<details>` também é um "group".** Um teste procurava o formulário
   "O que acabou?" com `queryByRole('group')` (o `<fieldset>` tem esse
   papel) e falhou: achou o `<details>` ("Ver receita"), que também tem o
   papel `group`. A correção foi buscar **pelo nome**:
   `queryByRole('group', { name: 'Cozinhei Omelete' })`. Moral: consultas
   por papel devem quase sempre incluir o nome acessível; assim o teste
   também confere que o elemento está bem rotulado.
   📚 [ARIA: group role (MDN)](https://developer.mozilla.org/pt-BR/docs/Web/Accessibility/ARIA/Roles/group_role)
2. **Concordância em mensagens geradas.** A primeira versão do aviso dizia
   "Bom apetite! Omelete feita". Com "Bolo", viraria "Bolo feita". O app não
   sabe o gênero do nome de uma receita, então a frase foi reescrita para
   não depender dele.
3. **Não troque um global inteiro num teste.** Para fingir o
   `createObjectURL`, a primeira ideia foi `vi.stubGlobal('URL', {...})`.
   Isso troca a classe `URL` **inteira**, e qualquer biblioteca que fizesse
   `new URL(...)` durante o teste quebraria. Trocamos só os dois métodos
   necessários e os restauramos depois.

---

## 7. Exercícios

1. Coloque leite na geladeira com validade de amanhã e veja o selo. Depois,
   em Sugestões, veja uma receita com leite subir para o topo.
2. Cozinhe algo pelo botão "Cozinhei!", desmarcando um ingrediente. Confira
   na geladeira o que saiu e o que ficou.
3. Baixe um backup, abra o `.json` num editor e mude o nome de uma receita.
   Restaure e veja a mudança no app. Depois troque `"porcoes": 2` por
   `"porcoes": "dois"` e tente restaurar: qual mensagem aparece?
4. Mude `DIAS_PERTO_DO_VENCIMENTO` para 5 em `domain/validade.ts`. Quais
   testes falham? Por que o teste "scoreboard" **continua passando**?
5. Desafio: ordene a geladeira para mostrar primeiro o que vence antes
   (itens sem validade no fim). Escreva a função de comparação em
   `domain/validade.ts`, com testes, antes de mexer na tela.
