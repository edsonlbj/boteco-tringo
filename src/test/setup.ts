/**
 * setup.ts — roda antes de cada arquivo de teste.
 *
 * 1) Importamos os "matchers" extras do jest-dom, que permitem escrever
 *    asserções legíveis sobre o DOM, como:
 *        expect(botao).toBeInTheDocument()
 *        expect(titulo).toHaveTextContent('Boteco')
 *    Analogia: incluir uma biblioteca de assertions (SVA) no testbench.
 *    Docs: https://github.com/testing-library/jest-dom
 *
 * 2) Registramos uma limpeza (cleanup) após cada teste, que remove da tela
 *    simulada tudo o que o teste renderizou. Sem isso, um teste "enxerga"
 *    o que sobrou do anterior — como não dar reset no DUT entre testes.
 *    (A Testing Library só faz isso sozinha quando o Vitest roda com
 *    `globals: true`; nós preferimos importar describe/it explicitamente.)
 *    Docs: https://testing-library.com/docs/react-testing-library/api#cleanup
 *
 * 3) Instalamos um IndexedDB FALSO (em memória). O jsdom simula a tela, mas
 *    não implementa o IndexedDB, que o Dexie (nosso banco) precisa. O pacote
 *    fake-indexeddb implementa a mesma API em memória, dentro do Node.
 *    Analogia: um modelo comportamental de memória no lugar da SRAM real,
 *    para o testbench rodar sem o hardware.
 *    Cada arquivo de teste roda isolado, então cada um começa com um banco
 *    vazio. Dentro de um arquivo, quem usa o banco deve limpá-lo entre testes.
 *    Docs: https://github.com/dumbmatter/fakeIndexedDB
 */
import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
})
