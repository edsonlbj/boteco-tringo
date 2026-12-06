/**
 * FormularioReceita.tsx — Formulário para criar ou editar uma receita
 * ====================================================================
 * Conceitos novos nesta fase:
 *
 * LISTA DINÂMICA DE CAMPOS: o número de ingredientes não é fixo. Guardamos
 * no estado uma LISTA de linhas, e o JSX desenha um grupo de campos para
 * cada uma (`linhas.map(...)`). Adicionar/remover ingrediente = criar uma
 * lista nova com uma linha a mais/a menos.
 *
 * IMUTABILIDADE: no React, nunca alteramos o estado "no lugar"
 * (`linhas[0].nome = 'x'` NÃO redesenha a tela). Criamos sempre uma cópia
 * modificada e a entregamos ao `set...`. O React compara a referência antiga
 * com a nova para saber que algo mudou.
 * Analogia: em vez de mexer num bit de um registrador por um caminho lateral,
 * calculamos o próximo valor inteiro e o registramos na borda do clock.
 *   Docs: https://react.dev/learn/updating-arrays-in-state
 *
 * VALIDAÇÃO NO DOMÍNIO: o formulário não sabe as regras ("porções ≥ 1").
 * Ele entrega os textos para `validarReceita` (domain/receitas.ts) e só
 * mostra o resultado: ou chama `onSalvar`, ou exibe a lista de erros.
 */
import { useId, useState, type FormEvent } from 'react'
import type { ReceitaCompleta } from '../../db/receitas'
import {
  formatarNumero,
  validarReceita,
  type CamposIngrediente,
  type RascunhoReceita,
} from '../../domain/receitas'

/**
 * Uma linha de ingrediente no formulário: os campos + uma `chave` única.
 *
 * Por que a `chave`? Ao desenhar listas, o React usa a prop `key` para saber
 * qual elemento é qual entre um redesenho e outro. Se usássemos a POSIÇÃO
 * (0, 1, 2) como key e o usuário removesse a 1ª linha, o React acharia que a
 * linha 0 continua lá e que a última sumiu, e o texto digitado poderia
 * "pular" de uma linha para outra. A key precisa identificar a LINHA, não o
 * lugar onde ela está.
 * Docs: https://react.dev/learn/rendering-lists#why-does-react-need-keys
 */
type Linha = CamposIngrediente & { chave: number }

/**
 * Contador para gerar chaves únicas. Fica FORA do componente (no módulo),
 * então é um só para o app inteiro e nunca repete enquanto a página estiver
 * aberta. As chaves só precisam ser únicas dentro da lista; não vão para o banco.
 *
 * (Poderíamos usar `crypto.randomUUID()`, mas ele só existe em "contextos
 * seguros" (https ou localhost). Abrindo o app pelo IP da rede local, para
 * testar no celular, ele não existiria e o formulário quebraria.)
 */
let ultimaChave = 0

function novaLinha(campos: Partial<CamposIngrediente> = {}): Linha {
  ultimaChave += 1
  return { nome: '', quantidade: '', unidade: '', opcional: false, ...campos, chave: ultimaChave }
}

/** Converte os ingredientes de uma receita salva em linhas do formulário. */
function linhasDaReceita(receita: ReceitaCompleta): Linha[] {
  return receita.ingredientes.map(({ ingrediente, uso }) =>
    novaLinha({
      nome: ingrediente.nome,
      quantidade: formatarNumero(uso.quantidade),
      unidade: uso.unidade ?? '',
      opcional: uso.opcional ?? false,
    }),
  )
}

type FormularioReceitaProps = {
  /** Receita a editar. Ausente = cadastro de uma receita nova. */
  inicial?: ReceitaCompleta
  /** Nomes de ingredientes já conhecidos, sugeridos ao digitar. */
  nomesConhecidos: string[]
  /** Chamada com a receita já validada. O pai decide como gravar. */
  onSalvar: (receita: RascunhoReceita) => Promise<void>
  onCancelar: () => void
}

/**
 * Classes repetidas dos campos de texto, num lugar só.
 *
 * Repare que a LARGURA não está aqui: cada campo acrescenta a sua (`w-full`,
 * `w-20`...). Se estivesse, um campo com "w-full w-20" teria duas classes em
 * conflito, e quem vence NÃO é a última escrita no atributo `className`, e
 * sim a que aparece por último no arquivo CSS gerado pelo Tailwind. Ou seja,
 * o resultado dependeria de um detalhe que não controlamos.
 * Docs: https://tailwindcss.com/docs/styling-with-utility-classes#managing-style-conflicts
 */
const CLASSE_CAMPO =
  'rounded-xl border border-stone-300 bg-white px-3 py-2 text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-200 focus:outline-none'
const CLASSE_ROTULO = 'mb-1 block text-sm font-medium text-stone-700'

export function FormularioReceita({
  inicial,
  nomesConhecidos,
  onSalvar,
  onCancelar,
}: FormularioReceitaProps) {
  // Um estado para cada campo. Os valores iniciais vêm da receita em edição,
  // se houver. `inicial?.receita.nome` (o "?." = optional chaining) dá
  // `undefined` em vez de erro quando `inicial` não existe; o `??` troca
  // esse `undefined` pelo valor padrão.
  // Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Operators/Optional_chaining
  const [nome, setNome] = useState(inicial?.receita.nome ?? '')
  const [porcoes, setPorcoes] = useState(formatarNumero(inicial?.receita.porcoes) || '1')
  const [tempo, setTempo] = useState(formatarNumero(inicial?.receita.tempo))
  const [tags, setTags] = useState(inicial?.receita.tags.join(', ') ?? '')
  const [modoPreparo, setModoPreparo] = useState(inicial?.receita.modoPreparo ?? '')
  // Passar uma FUNÇÃO ao useState ("inicializador preguiçoso") faz o React
  // executá-la só na primeira renderização, e não a cada redesenho. Aqui
  // isso importa: senão `novaLinha()` gastaria chaves a cada tecla digitada.
  // Docs: https://react.dev/reference/react/useState#avoiding-recreating-the-initial-state
  const [linhas, setLinhas] = useState<Linha[]>(() =>
    inicial ? linhasDaReceita(inicial) : [novaLinha()],
  )
  const [erros, setErros] = useState<string[]>([])
  const [enviando, setEnviando] = useState(false)

  // Ids para ligar <label> e <input> (como na Fase 2) e para a <datalist>.
  const id = useId()

  /**
   * Altera UM campo de UMA linha, criando uma lista nova (imutabilidade).
   * `map` copia a lista; só a linha com a chave certa recebe o campo novo.
   * `[campo]: valor` é uma "propriedade computada": o nome da propriedade
   * vem da variável `campo`.
   * `K extends keyof CamposIngrediente` é um "genérico": garante que
   * `campo` é um dos nomes de campo válidos e que `valor` tem o tipo daquele
   * campo (texto para "nome", booleano para "opcional").
   * Docs: https://www.typescriptlang.org/docs/handbook/2/generics.html
   */
  function mudarLinha<K extends keyof CamposIngrediente>(
    chave: number,
    campo: K,
    valor: CamposIngrediente[K],
  ) {
    setLinhas((atuais) =>
      atuais.map((linha) => (linha.chave === chave ? { ...linha, [campo]: valor } : linha)),
    )
  }

  function adicionarLinha() {
    // `set` recebendo uma função: "a partir do valor atual, calcule o
    // próximo". É o jeito seguro quando o novo valor depende do anterior.
    // Docs: https://react.dev/reference/react/useState#updating-state-based-on-the-previous-state
    setLinhas((atuais) => [...atuais, novaLinha()])
  }

  function removerLinha(chave: number) {
    setLinhas((atuais) => atuais.filter((linha) => linha.chave !== chave))
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault() // não recarregar a página (ver Fase 2)
    if (enviando) return

    const resultado = validarReceita({ nome, porcoes, tempo, tags, modoPreparo, ingredientes: linhas })
    if (!resultado.ok) {
      setErros(resultado.erros)
      return
    }

    setErros([])
    setEnviando(true)
    try {
      await onSalvar(resultado.receita)
    } finally {
      setEnviando(false)
    }
  }

  const titulo = inicial ? `Editar "${inicial.receita.nome}"` : 'Nova receita'

  return (
    // `aria-label` dá um nome ao formulário: leitores de tela anunciam
    // "Nova receita, formulário", e os testes o encontram por esse nome.
    <form onSubmit={enviar} aria-label={titulo} className="space-y-4">
      <h3 className="text-lg font-semibold text-stone-800">{titulo}</h3>

      {/*
        Erros de validação. `role="alert"` faz o leitor de tela anunciar a
        lista assim que ela aparece (é mais "urgente" que o role="status").
        Docs: https://developer.mozilla.org/pt-BR/docs/Web/Accessibility/ARIA/Roles/alert_role
      */}
      {erros.length > 0 && (
        <div role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200">
          <p className="font-medium">Corrija antes de salvar:</p>
          <ul className="list-disc pl-5">
            {erros.map((erro) => (
              <li key={erro}>{erro}</li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <label htmlFor={`${id}-nome`} className={CLASSE_ROTULO}>
          Nome da receita
        </label>
        <input
          id={`${id}-nome`}
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Ex.: Bolo de cenoura"
          autoComplete="off"
          className={`${CLASSE_CAMPO} w-full`}
        />
      </div>

      <div className="flex gap-3">
        <div className="flex-1">
          <label htmlFor={`${id}-porcoes`} className={CLASSE_ROTULO}>
            Porções
          </label>
          {/*
            Por que type="text" e não type="number"? O campo numérico do
            navegador tem comportamentos estranhos: em alguns, "1,5" vira
            vazio; a roda do mouse muda o valor sem querer. Preferimos texto
            + validação nossa (`lerNumero`). O `inputMode="numeric"` ainda
            mostra o teclado numérico no celular.
            Docs: https://developer.mozilla.org/pt-BR/docs/Web/HTML/Global_attributes/inputmode
          */}
          <input
            id={`${id}-porcoes`}
            inputMode="numeric"
            value={porcoes}
            onChange={(e) => setPorcoes(e.target.value)}
            className={`${CLASSE_CAMPO} w-full`}
          />
        </div>
        <div className="flex-1">
          <label htmlFor={`${id}-tempo`} className={CLASSE_ROTULO}>
            Tempo (minutos)
          </label>
          <input
            id={`${id}-tempo`}
            inputMode="numeric"
            value={tempo}
            onChange={(e) => setTempo(e.target.value)}
            placeholder="opcional"
            className={`${CLASSE_CAMPO} w-full`}
          />
        </div>
      </div>

      {/*
        <fieldset> agrupa campos relacionados, e a <legend> é o título do
        grupo. Leitores de tela anunciam "Ingredientes, grupo".
        Docs: https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/fieldset
      */}
      <fieldset className="space-y-2">
        <legend className={CLASSE_ROTULO}>Ingredientes</legend>

        {/*
          <datalist>: lista de sugestões nativa do navegador. Qualquer <input>
          com `list="<id da datalist>"` mostra essas opções ao digitar, sem
          biblioteca nenhuma. Sugerir os nomes já conhecidos ajuda o usuário a
          escrever "Ovo" do mesmo jeito em todo lugar.
          Docs: https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/datalist
        */}
        <datalist id={`${id}-sugestoes`}>
          {nomesConhecidos.map((nomeConhecido) => (
            <option key={nomeConhecido} value={nomeConhecido} />
          ))}
        </datalist>

        <ol className="space-y-2">
          {linhas.map((linha, i) => {
            // Rótulos acessíveis com o NÚMERO da linha ("Ingrediente 2"),
            // iguais aos das mensagens de erro da validação.
            const n = i + 1
            return (
              <li key={linha.chave} className="space-y-2 rounded-xl bg-orange-50/60 p-2 ring-1 ring-orange-100">
                <div className="flex gap-2">
                  <input
                    aria-label={`Ingrediente ${n}`}
                    list={`${id}-sugestoes`}
                    value={linha.nome}
                    onChange={(e) => mudarLinha(linha.chave, 'nome', e.target.value)}
                    placeholder="Ex.: ovos"
                    autoComplete="off"
                    className={`${CLASSE_CAMPO} w-full`}
                  />
                  <button
                    type="button"
                    onClick={() => removerLinha(linha.chave)}
                    aria-label={`Remover ingrediente ${n}`}
                    className="rounded-lg px-3 text-red-700 hover:bg-red-50"
                  >
                    {/* `aria-hidden`: o ✕ é decorativo; o nome vem do aria-label. */}
                    <span aria-hidden="true">✕</span>
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    aria-label={`Quantidade do ingrediente ${n}`}
                    inputMode="decimal"
                    value={linha.quantidade}
                    onChange={(e) => mudarLinha(linha.chave, 'quantidade', e.target.value)}
                    placeholder="qtd."
                    className={`${CLASSE_CAMPO} w-20 shrink-0`}
                  />
                  <input
                    aria-label={`Unidade do ingrediente ${n}`}
                    value={linha.unidade}
                    onChange={(e) => mudarLinha(linha.chave, 'unidade', e.target.value)}
                    placeholder="unidade"
                    className={`${CLASSE_CAMPO} w-28 shrink-0`}
                  />
                  {/* Um <label> em volta do checkbox: clicar no texto marca a caixa. */}
                  <label className="flex items-center gap-1 text-sm text-stone-700">
                    <input
                      type="checkbox"
                      aria-label={`Ingrediente ${n} é opcional`}
                      checked={linha.opcional}
                      // Num checkbox o valor está em `checked`, não em `value`.
                      onChange={(e) => mudarLinha(linha.chave, 'opcional', e.target.checked)}
                      className="size-4 accent-orange-700"
                    />
                    opcional
                  </label>
                </div>
              </li>
            )
          })}
        </ol>

        <button
          type="button"
          onClick={adicionarLinha}
          className="rounded-xl px-3 py-1 text-sm font-medium text-orange-800 ring-1 ring-orange-300 hover:bg-orange-100"
        >
          + Adicionar ingrediente
        </button>
      </fieldset>

      <div>
        <label htmlFor={`${id}-tags`} className={CLASSE_ROTULO}>
          Etiquetas
        </label>
        <input
          id={`${id}-tags`}
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="Ex.: doce, rápida (separe por vírgula)"
          autoComplete="off"
          className={`${CLASSE_CAMPO} w-full`}
        />
      </div>

      <div>
        <label htmlFor={`${id}-preparo`} className={CLASSE_ROTULO}>
          Modo de preparo
        </label>
        {/* <textarea>: campo de texto com várias linhas. */}
        <textarea
          id={`${id}-preparo`}
          value={modoPreparo}
          onChange={(e) => setModoPreparo(e.target.value)}
          rows={5}
          className={`${CLASSE_CAMPO} w-full`}
        />
      </div>

      <div className="flex justify-end gap-2">
        {/*
          `type="button"`: dentro de um <form>, um <button> sem tipo é
          "submit" por padrão. Sem isso, "Cancelar" também SALVARIA a receita.
        */}
        <button
          type="button"
          onClick={onCancelar}
          className="rounded-xl px-4 py-2 font-medium text-stone-700 hover:bg-stone-100"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={enviando}
          className="rounded-xl bg-orange-700 px-4 py-2 font-semibold text-white hover:bg-orange-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Salvar receita
        </button>
      </div>
    </form>
  )
}
