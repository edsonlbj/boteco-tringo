# Menu principal (☰)

A Conta deixou de ser uma aba e passou para um menu no canto superior
esquerdo. As abas ficam para o que se usa o tempo todo; o login é opcional e
se abre de vez em quando.

## Arquivos

| Arquivo | Papel |
|---|---|
| `src/components/MenuPrincipal.tsx` (+ teste) | o botão ☰ e o painel; não conhece as telas |
| `src/App.tsx` | as listas `ABAS` e `ITENS_DO_MENU`, e qual tela está aberta |

Para pôr outra tela no menu, acrescente uma linha em `ITENS_DO_MENU` e o
componente em `COMPONENTE_DA_TELA`.

## Conceitos

- **Disclosure**: botão que mostra/esconde algo, com `aria-expanded` dizendo
  o estado ao leitor de tela.
  [Padrão da W3C](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/)
- **Eventos no documento**: fechar com um toque fora ou com Esc exige escutar
  a página toda. O `useEffect` liga a escuta ao abrir e a desliga ao fechar.
  [useEffect](https://react.dev/reference/react/useEffect)
- **Foco**: o item clicado some com o menu, então o foco volta ao botão ☰,
  para quem navega por teclado não perder o lugar.
- **Genéricos**: `MenuPrincipal<Id>` aceita qualquer lista de ids e ainda
  checa os tipos, como um módulo com `parameter type`.
  [Generics](https://www.typescriptlang.org/docs/handbook/2/generics.html)

## Exercício

Hoje, com o menu aberto, a tecla Tab pode sair dele sem fechá-lo. Faça-o
fechar nesse caso. Dica: `onBlur` no `<nav>` e
[`relatedTarget`](https://developer.mozilla.org/en-US/docs/Web/API/FocusEvent/relatedTarget).
Escreva o teste antes.
