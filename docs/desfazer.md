# Desfazer uma remoção (guia de estudo)

Ao remover um ingrediente da geladeira, excluir uma receita ou usar o
"Cozinhei!", o aviso ganha um botão **Desfazer**. Ele fica disponível até o
próximo aviso ou até você trocar de tela; não há limite de tempo.

---

## 1. Arquivos

```
src/
  domain/ids.ts             # + carimboDepoisDe()
  db/desfazer.ts            # NOVO: restaurarNaDespensa(), restaurarReceita()
  db/despensa.ts            # remover devolve a foto do que saiu
  db/receitas.ts            # excluir devolve a foto da receita
  components/Aviso.tsx      # um aviso pode ter um botão (`acao`)
  features/*/Tela*.tsx      # mostram o "Desfazer" e chamam a restauração
```

## 2. Como funciona

```
remover ─► apaga + lápide ─► devolve a FOTO ─► aviso com "Desfazer"
                                                     │ clique
                          banco ◄─ restaurar(foto) ◄─┘
```

A foto fica guardada numa **closure**: a função do botão "lembra" da variável
mesmo depois que a função que a criou terminou. Quando o aviso some, a foto
some junto.

**Alternativa descartada:** esperar alguns segundos antes de apagar de
verdade. Se o app fosse fechado nesse intervalo, a exclusão se perderia.
Apagar na hora e saber reverter é mais previsível.

## 3. A armadilha: a lápide

Apagar deixa uma **lápide** (veja a PR 6.4 em [`fase-6.md`](fase-6.md)), que
pode chegar à nuvem antes do "Desfazer". Lá ela não se apaga, e mata todo
registro com carimbo mais antigo **ou igual**. Regravar a foto como estava
faria a receita voltar e sumir de novo na sincronização seguinte.

A solução é o registro voltar com um carimbo **mais novo** que a lápide. A
função `carimboDepoisDe` garante isso até no empate de milissegundo. É a
mesma ideia de um número de sequência num protocolo: a escrita mais recente
precisa de um número estritamente maior.

O teste "desfazer vence a lápide que já foi para a nuvem" (`sync.test.ts`)
cobre esse caminho completo.

## 4. Exercícios

1. Em `db/desfazer.ts`, troque `carimboDepoisDe(...)` por `apagadoEm` e rode
   os testes. Quais reprovam, e por quê? (Injeção de falha.)
2. Com a conta conectada, remova um item, espere a sincronização e desfaça.
   Confira no outro aparelho.
3. Desafio: hoje trocar de tela descarta o "Desfazer". Onde o estado do aviso
   teria de morar para sobreviver à troca?
   📚 [Lifting state up](https://react.dev/learn/sharing-state-between-components)

## 5. Referências

- Closures: <https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Guide/Closures>
- Passar funções como props: <https://react.dev/learn/responding-to-events>
- Transações no Dexie: <https://dexie.org/docs/Dexie/Dexie.transaction()>
- `position: sticky`: <https://developer.mozilla.org/pt-BR/docs/Web/CSS/position>
