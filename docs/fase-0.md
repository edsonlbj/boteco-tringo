# Fase 0: Setup do projeto (guia de estudo)

Este guia explica **o que foi criado, por quê e onde estudar mais**. As
analogias com verificação de hardware são aproximadas, mas ajudam a
fazer a ponte.

---

## 1. O panorama: como uma página web funciona

O navegador só entende três linguagens:

| Linguagem | Papel | Analogia |
|---|---|---|
| **HTML** | Estrutura/conteúdo (títulos, botões, listas) | O netlist: o que existe |
| **CSS** | Aparência (cores, tamanhos, layout) | O floorplan/layout |
| **JavaScript** | Comportamento (reage a cliques, muda a tela) | A lógica/FSM |

Nós **não** escrevemos JavaScript puro. Escrevemos **TypeScript + React**, e
uma ferramenta (o **Vite**) traduz tudo para JavaScript que o navegador entende.
Isso lembra escrever em SystemVerilog e deixar a ferramenta elaborar o resto.

📚 Base indispensável: [MDN: Aprendendo desenvolvimento web](https://developer.mozilla.org/pt-BR/docs/Learn)

---

## 2. As ferramentas

### Node.js e npm
- **Node.js** roda JavaScript *fora* do navegador. Usamos Node para executar as
  ferramentas de desenvolvimento (Vite, testes etc.), **não** para o app em si.
- **npm** é o gerenciador de pacotes: baixa bibliotecas de terceiros para
  `node_modules/`. Esta pasta é enorme e **nunca** vai para o git
  (veja `.gitignore`), pois qualquer pessoa a recria com `npm install`.
- Instalamos o Node com o **nvm** (Node Version Manager), que fica na sua pasta
  de usuário e permite trocar de versão. O arquivo `.nvmrc` diz qual versão o
  projeto usa: rode `nvm use` dentro da pasta.

📚 [Introdução ao npm](https://docs.npmjs.com/about-npm) · [nvm](https://github.com/nvm-sh/nvm)

### package.json: a "ficha" do projeto
Arquivo JSON (que não aceita comentários, por isso a explicação está aqui):
- `scripts`: atalhos de comandos. `npm run dev` executa o que está em `"dev"`.
- `dependencies`: bibliotecas que vão **para o app** (React, Tailwind).
- `devDependencies`: só usadas **para desenvolver** (TypeScript, Vitest, Vite).
- Os números de versão seguem [SemVer](https://semver.org/lang/pt-BR/):
  `^19.3.1` significa "aceito 19.x.x, desde que seja ≥ 19.3.1".
- O `package-lock.json` grava as versões *exatas* instaladas, para que todos
  tenham o mesmo ambiente (reprodutibilidade, como travar a versão do simulador).

### Vite
Servidor de desenvolvimento + empacotador. Configurado em `vite.config.ts`.
📚 [Por que Vite](https://vite.dev/guide/why.html)

### TypeScript
JavaScript + **tipos**. Pega erros antes de rodar, como um lint/elaboração
que avisa que você ligou um sinal de 8 bits numa porta de 4.
Os arquivos `tsconfig*.json` configuram o compilador:
- `tsconfig.app.json`: regras para o código do app (`src/`)
- `tsconfig.node.json`: regras para arquivos de configuração (`vite.config.ts`)

📚 [TypeScript para programadores](https://www.typescriptlang.org/docs/handbook/typescript-from-scratch.html)

### React
Biblioteca para montar interfaces com **componentes** (funções que devolvem
JSX). Você descreve *como a tela deve ficar* para um dado estado, e o React
cuida de atualizar o DOM quando o estado muda.
📚 [react.dev/learn](https://react.dev/learn) (faça o tutorial do jogo da velha!)

### Tailwind CSS
Em vez de arquivos CSS separados, usamos classes prontas no JSX:
`className="p-4 text-lg font-bold"`.
📚 [Conceitos do Tailwind](https://tailwindcss.com/docs/styling-with-utility-classes)

### Vitest + Testing Library
- **Vitest** é o *runner* de testes (o "simulador" do testbench).
- **jsdom** simula um navegador dentro do Node.
- **Testing Library** renderiza componentes e os consulta *como um usuário faria*.

📚 [Vitest](https://vitest.dev/guide/) · [Testing Library](https://testing-library.com/docs/react-testing-library/intro/)

### oxlint
Um *linter*: analisa o código estaticamente atrás de bugs comuns
(configurado em `.oxlintrc.json`). Análogo ao lint de RTL.
📚 [oxlint](https://oxc.rs/docs/guide/usage/linter.html)

### PWA (Progressive Web App)
Um site que pode ser instalado e funciona offline. Precisa de:
- **manifest**: nome, ícones e cores (gerado pelo `vite-plugin-pwa`)
- **service worker**: script em segundo plano que guarda os arquivos em cache

Só funciona por completo na versão de build (`npm run build && npm run preview`).
📚 [MDN: PWAs](https://developer.mozilla.org/pt-BR/docs/Web/Progressive_web_apps)

---

## 3. Mapa dos arquivos

```
.
├── index.html            # a única página HTML; carrega src/main.tsx
├── public/               # arquivos copiados como estão (ícones)
├── src/
│   ├── main.tsx          # ponto de entrada: monta o <App /> na página
│   ├── App.tsx           # componente principal (tela inicial)
│   ├── App.test.tsx      # testes do App
│   ├── index.css         # estilos globais + Tailwind
│   └── test/setup.ts     # configuração comum dos testes
├── docs/                 # estes guias
├── vite.config.ts        # configuração do Vite, PWA e Vitest
├── tsconfig*.json        # configuração do TypeScript
├── .oxlintrc.json        # configuração do linter
├── .nvmrc                # versão do Node
└── package.json          # dependências e scripts
```

**Fluxo ao abrir o app:** navegador → `index.html` → `src/main.tsx` →
`<App />` → React desenha a tela na `<div id="root">`.

---

## 4. Uma lição já aprendida: isolamento entre testes 🐛

Na primeira execução, o teste "lista as três seções" encontrou **6** itens em
vez de 3. O teste anterior tinha renderizado o App e ninguém limpou a tela, então
o segundo teste via as duas cópias. A correção (`cleanup()` após cada teste, em
`src/test/setup.ts`) equivale a dar *reset* no DUT entre testes: **cada teste
deve começar de um estado conhecido**.

---

## 5. Exercícios sugeridos

1. Rode `npm run dev`, abra http://localhost:5173 e altere um texto em
   `src/App.tsx`. Veja a página atualizar sozinha ao salvar (HMR).
2. Adicione uma quarta seção à lista `secoes` em `App.tsx`. Rode
   `npm run test:run` e veja o teste falhar (esperava 3). Depois atualize o teste.
3. Troque `bg-orange-50` por `bg-sky-50` e veja a cor mudar.
4. Em `App.tsx`, passe `fase: "dois"` (texto em vez de número) em uma seção
   e rode `npm run typecheck`. Leia o erro: é o TypeScript te protegendo.
5. Abra as DevTools do navegador (F12) → aba *Elements* e encontre o
   `<div id="root">` com o conteúdo gerado pelo React.
