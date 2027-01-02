# Convite para entrar na conta (guia de estudo)

O login continua **opcional** (decisão de 02/01/2027, depois de avaliar
torná-lo obrigatório). Mas, sem a tela de backup, quem usa o app sem conta
tem os dados só no aparelho. Por isso o app **convida** a entrar.

## 1. Quando aparece

Todas as condições precisam valer:

| Condição | Por quê |
|---|---|
| Ninguém logado (e a sessão já foi lida) | quem já entrou não precisa do convite |
| 5 ou mais registros (geladeira + receitas) | antes disso, a pessoa só está experimentando |
| Com internet | sem ela, não dá para entrar |
| Nenhum "Agora não" nos últimos 30 dias | insistir demais irrita |
| Fora da tela Conta | lá o formulário já está à vista |

Os dois números são constantes em `src/domain/conviteLogin.ts`.

## 2. Arquivos

```
src/
  domain/conviteLogin.ts             # a regra (pura)
  db/conviteLogin.ts                 # lê o banco e grava o "Agora não"
  features/conta/ConviteLogin.tsx    # o desenho
  App.tsx                            # monta o convite para quem está sem conta
```

O "Agora não" fica na tabela `metadados`, que já existia: nenhuma versão nova
do schema. Ela não é sincronizada, então a escolha vale só neste aparelho.

## 3. A lição: "ainda não sei" não é "não"

Ao abrir o app, a sessão salva leva um instante para ser lida. Nesse momento,
`sessao` é `null`, igual a quando ninguém entrou. Testar só `sessao === null`
faria o convite **piscar** na tela de quem já está logado.

O hook `useSessao` separa os dois casos com `carregando`. Analogia: um sinal
de dados só vale quando o `valid` está ativo; amostrar antes disso lê lixo.

## 4. Exercícios

1. Em `App.tsx`, tire o `!carregando` da condição. Qual teste reprova?
2. Mude `MINIMO_DE_REGISTROS` para 3. Por que um teste de tela reprova e os da
   regra não?
3. Desafio: o convite não reage quando a internet volta, só na próxima
   mudança do banco ou de tela. Como observar o evento `online`?
   📚 [useSyncExternalStore](https://react.dev/reference/react/useSyncExternalStore)

## 5. Referências

- Renderização condicional: <https://react.dev/learn/conditional-rendering>
- `navigator.onLine`: <https://developer.mozilla.org/pt-BR/docs/Web/API/Navigator/onLine>
- `<aside>`: <https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/aside>
