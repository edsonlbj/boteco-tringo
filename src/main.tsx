/**
 * main.tsx — Ponto de entrada da aplicação
 * =========================================
 * É o primeiro arquivo do nosso código que o navegador executa
 * (o index.html o carrega com <script type="module" src="/src/main.tsx">).
 *
 * Sua única tarefa: encontrar a <div id="root"> do index.html e mandar o
 * React desenhar o componente <App /> dentro dela. Daí em diante, o React
 * controla tudo o que aparece na tela.
 *
 * Extensão .tsx = TypeScript + JSX (sintaxe parecida com HTML dentro do código).
 * Docs: https://react.dev/learn/writing-markup-with-jsx
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css' // importar o CSS aqui faz o Vite incluí-lo na página
import App from './App.tsx'

// document.getElementById procura um elemento no HTML pelo id.
// O "!" no final diz ao TypeScript: "confie em mim, esse elemento existe"
// (senão ele avisaria que o resultado pode ser null).
const elementoRaiz = document.getElementById('root')!

createRoot(elementoRaiz).render(
  // StrictMode só age em desenvolvimento: executa algumas coisas duas vezes
  // de propósito para revelar bugs cedo. Não afeta a versão final.
  // Docs: https://react.dev/reference/react/StrictMode
  <StrictMode>
    <App />
  </StrictMode>,
)
