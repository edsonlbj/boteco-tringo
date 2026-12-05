/**
 * normalizacao.ts — Transforma nomes digitados em uma forma "canônica"
 * =====================================================================
 * O usuário pode digitar "Tomates", "tomate", " TOMATE " ou "tômate". Para o
 * app, tudo isso deve virar a mesma coisa: "tomate". Esta etapa se chama
 * NORMALIZAÇÃO.
 *
 * Analogia com hardware: é como um sincronizador/condicionador de sinal na
 * entrada do chip. Entradas "sujas" (variações de escrita) viram um formato
 * padronizado antes de chegar na lógica principal (a comparação).
 *
 * Tudo aqui são FUNÇÕES PURAS: a mesma entrada sempre dá a mesma saída, sem
 * efeitos colaterais (não lêem banco, não mudam variáveis globais). Por isso
 * são triviais de testar: basta comparar entrada → saída esperada.
 *
 * Etapas de `normalizarNome()`:
 *   1. minúsculas            "Pães de Queijo" → "pães de queijo"
 *   2. sem acentos           "pães de queijo" → "paes de queijo"
 *   3. só letras/números     "couve-flor"     → "couve flor"
 *   4. espaços colapsados    "  ovo   cozido " → "ovo cozido"
 *   5. cada palavra no singular  "paes de queijo" → "pao de queijo"
 *
 * Sinônimos ("aipim" = "mandioca") NÃO são tratados aqui: isso é
 * conhecimento sobre ingredientes, e fica em `ingredientes.ts`.
 */

/**
 * Remove acentos e cedilha: "maçã" → "maca", "pão" → "pao".
 *
 * Como funciona: `normalize('NFD')` DECOMPÕE cada letra acentuada em
 * "letra base + marca combinante" ("ã" vira "a" + "~"). Depois apagamos as
 * marcas com uma expressão regular. `\p{M}` significa "qualquer caractere da
 * categoria Unicode Mark" (acentos, til, cedilha...); a flag `u` habilita
 * esse tipo de classe e a `g` troca todas as ocorrências, não só a primeira.
 *
 * Docs:
 *   normalize():          https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/String/normalize
 *   Classes Unicode \p{}: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Unicode_character_class_escape
 */
export function removerAcentos(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '')
}

/**
 * Palavras que terminam em "s" mas já estão no singular (ou são invariáveis).
 * Sem esta lista, "brócolis" viraria "brocoli". Ficam sem acento porque a
 * singularização roda depois de `removerAcentos()`.
 *
 * `Set` é uma coleção sem repetição com busca rápida (`.has()`).
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Set
 */
const PALAVRAS_INVARIAVEIS = new Set([
  'brocolis',
  'ananas',
  'anis',
  'lapis',
  'pires',
  'onibus',
  'virus',
  'atlas',
  'tenis',
  'gas',
  'mes',
  // Numerais por extenso ("molho três queijos"): sem eles, "tres" casaria
  // com a regra "res" → "r" e viraria "tr".
  'tres',
  'seis',
])

/**
 * Regras de plural → singular do português, da MAIS específica para a mais
 * genérica. A primeira regra que casar é aplicada, e as outras são ignoradas.
 * (Igual a um `casez` com prioridade, ou a um encoder de prioridade: a ordem
 * importa. Se "s" viesse primeiro, "limoes" viraria "limoe".)
 *
 * Cada regra é um par [terminação do plural, terminação do singular].
 * Separar as regras (dados) do código que as aplica deixa fácil acrescentar
 * uma regra nova sem mexer na lógica.
 */
const REGRAS_SINGULAR: ReadonlyArray<readonly [string, string]> = [
  ['oes', 'ao'], // limões → limão, feijões → feijão
  ['aes', 'ao'], // pães → pão
  ['aos', 'ao'], // grãos → grão
  ['ais', 'al'], // cereais → cereal
  ['eis', 'el'], // pastéis → pastel
  ['ois', 'ol'], // anzóis → anzol
  ['uis', 'ul'], // azuis → azul
  ['res', 'r'], // colheres → colher, açúcares → açúcar
  ['zes', 'z'], // nozes → noz
  ['ns', 'm'], // atuns → atum, vagens → vagem
  ['s', ''], // tomates → tomate, ovos → ovo (regra genérica)
]

/**
 * Coloca UMA palavra (já sem acento e em minúsculas) no singular.
 *
 * É uma heurística, não um dicionário completo: acerta os casos comuns de
 * ingredientes, e erra alguns raros (ex.: "meses" → "mese"). Para um app de
 * receitas isso é aceitável; quando aparecer um erro real, basta acrescentar
 * a palavra em PALAVRAS_INVARIAVEIS ou criar uma regra nova (e um teste!).
 */
export function singularizarPalavra(palavra: string): string {
  // Palavras curtas ("sal", "de", "ovo") ficam como estão. Isso evita
  // estragar preposições e monossílabos.
  if (palavra.length <= 3 || PALAVRAS_INVARIAVEIS.has(palavra)) {
    return palavra
  }

  for (const [plural, singular] of REGRAS_SINGULAR) {
    if (palavra.endsWith(plural)) {
      // slice(0, -n) corta os n últimos caracteres.
      // Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/String/slice
      return palavra.slice(0, -plural.length) + singular
    }
  }
  return palavra
}

/**
 * Normaliza um nome de ingrediente (etapas descritas no topo do arquivo).
 * Exemplo: "  Grãos-de-Bico " → "grao de bico".
 */
export function normalizarNome(nome: string): string {
  const palavras = removerAcentos(nome.toLowerCase())
    // Tudo que não é letra (a-z) nem dígito vira espaço: hífens, vírgulas...
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    // split(' ') quebra o texto em palavras. Como o replace acima já trocou
    // sequências de separadores por UM espaço, não sobram palavras vazias.
    .split(' ')

  return palavras.map(singularizarPalavra).join(' ')
}
