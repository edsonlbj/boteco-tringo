/**
 * TelaSugestoes.tsx — A tela "Sugestões"
 * =======================================
 * Junta as duas metades do app: a geladeira (o que TEM) e as receitas (o que
 * SABE fazer), e mostra o que dá para cozinhar.
 *
 * Repare como esta tela é "fina": quem decide o que sugerir é a função pura
 * `sugerirReceitas`, do domain. A tela só:
 *   1. lê os dados do banco (`useLiveQuery`);
 *   2. chama o algoritmo;
 *   3. desenha o resultado.
 * Analogia: um top-level que só instancia e conecta blocos já verificados
 * individualmente.
 *
 * UMA consulta para as duas tabelas: em vez de dois `useLiveQuery` (um para a
 * despensa, outro para as receitas), fazemos um só, que devolve as duas
 * listas juntas. Assim nunca desenhamos um estado intermediário em que só uma
 * delas carregou (o que mostraria sugestões erradas por um instante). E,
 * como o `useLiveQuery` observa todas as tabelas que a consulta leu, a tela
 * se atualiza sozinha quando o usuário mexe na geladeira OU nas receitas.
 * Docs: https://dexie.org/docs/dexie-react-hooks/useLiveQuery()
 *
 * Fase 5: os cartões de "Dá para fazer agora" ganharam o botão "Cozinhei!".
 * Quem grava no banco é esta tela (`cozinhar`); o cartão só pergunta o que
 * acabou. Depois de tirar os ingredientes, o useLiveQuery recalcula as
 * sugestões sozinho, e a receita pode até mudar de grupo. Por isso o aviso
 * ("Bom apetite!") fica AQUI, na tela, e não dentro do cartão: o cartão pode
 * sumir da lista, mas a tela continua.
 *
 * Catálogo: além das receitas do usuário, entram as que vêm com o app
 * (domain/catalogo.ts), marcadas com a etiqueta "Catálogo". O algoritmo é o
 * mesmo para as duas. "Salvar nas minhas receitas" grava uma cópia no banco.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { AreaDeAviso, type Aviso } from '../../components/Aviso'
import { restaurarNaDespensa, type DespensaRemovida } from '../../db/desfazer'
import { listarDespensa, removerIngredientesDaDespensa } from '../../db/despensa'
import { listarIngredientes } from '../../db/ingredientes'
import { listarReceitas, salvarReceita } from '../../db/receitas'
import { ligarCatalogo, rascunhoDoCatalogo, type ReceitaDoCatalogo } from '../../domain/catalogo'
import { juntarNomes } from '../../domain/receitas'
import { MAXIMO_FALTANDO, sugerirReceitas, type Sugestao } from '../../domain/sugestoes'
import type { Ingrediente } from '../../domain/tipos'
import { paraDataISO } from '../../domain/validade'
import { CartaoSugestao } from './CartaoSugestao'
import { CATALOGO, type DadosDoCatalogo } from './dadosDoCatalogo'

/**
 * Lê o banco e calcula as sugestões. É a função que o `useLiveQuery` roda
 * (de novo a cada mudança nas tabelas que ela leu).
 *
 * Por que a data de hoje é lida AQUI, e não no corpo do componente? Porque
 * o corpo de um componente deve ser PURO: as mesmas props e o mesmo estado
 * devem desenhar sempre a mesma tela. `new Date()` dá um valor diferente a
 * cada chamada, e o React pode renderizar um componente mais de uma vez (de
 * propósito, no modo de desenvolvimento, para achar esse tipo de bug). O
 * lint (regra `react/purity`) acusou isso na primeira versão desta tela.
 * Dentro da consulta, a leitura do relógio acontece num momento bem
 * definido: quando os dados são (re)carregados.
 * Analogia: amostrar uma entrada assíncrona num ponto controlado (um
 * registrador), em vez de usá-la direto na lógica combinacional.
 * Docs: https://react.dev/reference/rules/components-and-hooks-must-be-pure
 *
 * E a função `sugerirReceitas` continua pura: recebe `hoje` como parâmetro.
 */
async function carregarSugestoes(catalogo: DadosDoCatalogo) {
  const [despensa, receitas, ingredientes] = await Promise.all([
    listarDespensa(),
    listarReceitas(),
    listarIngredientes(),
  ])
  const doCatalogo = ligarCatalogo(catalogo.receitas, catalogo.fontes, {
    ingredientes,
    idsNaDespensa: new Set(despensa.map(({ item }) => item.ingredienteId)),
    nomesDasReceitas: receitas.map(({ receita }) => receita.nome),
  })
  const hoje = paraDataISO(new Date())
  return {
    geladeiraVazia: despensa.length === 0,
    // A despensa vem "juntada" com os ingredientes (para a tela da
    // geladeira); o algoritmo só precisa dos itens em si.
    sugestoes: sugerirReceitas(
      despensa.map(({ item }) => item),
      [...receitas, ...doCatalogo],
      hoje,
    ),
  }
}

type GrupoProps = {
  id: string
  titulo: string
  descricao: string
  sugestoes: Sugestao[]
  /** Se vier, os cartões do grupo mostram o botão "Cozinhei!". */
  onCozinhar?: (acabou: Ingrediente[]) => Promise<void>
  /** Copia uma receita do catálogo para as do usuário. */
  onSalvar: (receita: ReceitaDoCatalogo) => Promise<void>
}

/** Um grupo de sugestões ("Dá para fazer agora" ou "Falta pouco"). */
function Grupo({ id, titulo, descricao, sugestoes, onCozinhar, onSalvar }: GrupoProps) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div>
        <h3 id={id} className="text-lg font-semibold text-stone-800">
          {titulo} <span className="text-sm font-normal text-stone-500">({sugestoes.length})</span>
        </h3>
        <p className="text-sm text-stone-600">{descricao}</p>
      </div>
      {sugestoes.map((sugestao) => (
        <CartaoSugestao
          key={sugestao.receita.receita.id}
          sugestao={sugestao}
          // Repassa a função para o cartão. `undefined` = cartão sem botão.
          onCozinhar={onCozinhar}
          onSalvar={onSalvar}
        />
      ))}
    </section>
  )
}

/**
 * Caixa de mensagem para os estados "vazios" da tela.
 * `children` é a prop especial com o que vai ENTRE as tags:
 * <Mensagem>este texto</Mensagem>. `ReactNode` = "qualquer coisa que o React
 * sabe desenhar" (texto, elementos, listas...).
 * Docs: https://react.dev/learn/passing-props-to-a-component#passing-jsx-as-children
 */
function Mensagem({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl bg-white p-6 text-center text-stone-600 shadow-sm ring-1 ring-orange-100">
      {children}
    </p>
  )
}

/**
 * `catalogo = CATALOGO`: uma prop com valor padrão. O app usa o catálogo de
 * verdade sem passar nada; os testes passam um pequeno e conhecido.
 */
export function TelaSugestoes({ catalogo = CATALOGO }: { catalogo?: DadosDoCatalogo }) {
  // `undefined` enquanto a primeira consulta não termina.
  const dados = useLiveQuery(() => carregarSugestoes(catalogo), [catalogo])
  const [aviso, setAviso] = useState<Aviso | null>(null)

  /** "Cozinhei!": tira da geladeira o que acabou e avisa. */
  async function cozinhar(acabou: Ingrediente[]) {
    const removida = await removerIngredientesDaDespensa(
      acabou.map((ingrediente) => ingrediente.id),
    )
    const nomes = acabou.map((ingrediente) => ingrediente.nome)
    // (Não dizemos "Omelete feita": "Bolo feita" erraria a concordância, e o
    // app não sabe o gênero do nome da receita.)
    const saiu =
      nomes.length === 0
        ? 'Nada saiu da geladeira.'
        : `${juntarNomes(nomes)} ${nomes.length === 1 ? 'saiu' : 'saíram'} da geladeira.`
    setAviso({
      tipo: 'sucesso',
      texto: `Bom apetite! ${saiu}`,
      // Só há o que desfazer se algo saiu (`undefined` = aviso sem botão).
      acao:
        removida.itens.length > 0
          ? { rotulo: 'Desfazer', executar: () => desfazer(removida) }
          : undefined,
    })
  }

  /** Devolve à geladeira o que o "Cozinhei!" tirou. */
  async function desfazer(removida: DespensaRemovida) {
    try {
      await restaurarNaDespensa(removida)
      setAviso({ tipo: 'sucesso', texto: 'Os ingredientes voltaram para a geladeira.' })
    } catch {
      setAviso({ tipo: 'erro', texto: 'Não foi possível devolver os ingredientes à geladeira.' })
    }
  }

  /** Copia a receita do catálogo para o banco. O useLiveQuery troca o cartão. */
  async function salvar(receita: ReceitaDoCatalogo) {
    await salvarReceita(rascunhoDoCatalogo(receita))
    setAviso({ tipo: 'sucesso', texto: `"${receita.receita.nome}" está nas suas receitas.` })
  }

  return (
    <section aria-labelledby="titulo-sugestoes" className="space-y-6">
      <div>
        <h2 id="titulo-sugestoes" className="text-xl font-bold text-stone-900">
          ✨ Sugestões
        </h2>
        <p className="text-sm text-stone-600">O que dá para cozinhar com o que você tem.</p>
      </div>

      <AreaDeAviso aviso={aviso} />

      {/*
        Uma cadeia de condições (cond ? A : cond2 ? B : C) escolhe o que
        mostrar: carregando, geladeira vazia, sem sugestões ou as sugestões.
      */}
      {dados === undefined ? (
        <p className="text-stone-500">Carregando...</p>
      ) : dados.sugestoes.agora.length === 0 && dados.sugestoes.faltaPouco.length === 0 ? (
        <Mensagem>
          {dados.geladeiraVazia
            ? 'Sua geladeira está vazia. Diga o que você tem na tela "Geladeira" para ver sugestões.'
            : 'Nenhuma receita está perto de dar certo com o que você tem. Adicione mais ingredientes na geladeira.'}
        </Mensagem>
      ) : (
        <>
          {/* Grupos vazios não aparecem: só ocupariam espaço. */}
          {dados.sugestoes.agora.length > 0 && (
            <Grupo
              id="titulo-agora"
              titulo="✅ Dá para fazer agora"
              descricao="Você tem todos os ingredientes."
              sugestoes={dados.sugestoes.agora}
              onCozinhar={cozinhar}
              onSalvar={salvar}
            />
          )}
          {dados.sugestoes.faltaPouco.length > 0 && (
            <Grupo
              id="titulo-falta-pouco"
              titulo="🛒 Falta pouco"
              descricao={`Faltam até ${MAXIMO_FALTANDO} ingredientes.`}
              sugestoes={dados.sugestoes.faltaPouco}
              onSalvar={salvar}
            />
          )}
        </>
      )}
    </section>
  )
}
