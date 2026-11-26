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
 */
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
})
