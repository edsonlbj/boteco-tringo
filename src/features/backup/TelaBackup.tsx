/**
 * TelaBackup.tsx — Guardar e restaurar os dados num arquivo JSON
 * ===============================================================
 * Como o app é local-first, os dados só existem neste aparelho. Esta tela
 * permite:
 *   - BAIXAR um backup: um arquivo .json com tudo (receitas, geladeira...);
 *   - RESTAURAR um backup: escolher um arquivo e substituir os dados atuais.
 *
 * Divisão de trabalho (a mesma das outras telas):
 *   domain/backup.ts  formato do arquivo e validação (puro, bem testado)
 *   db/backup.ts      ler/gravar todas as tabelas numa transação
 *   esta tela         botões, arquivo, confirmação e avisos
 *
 * Duas APIs do navegador aparecem aqui pela primeira vez:
 *   - Blob + URL.createObjectURL: criam um "arquivo" na memória e um
 *     endereço temporário para ele, que um link <a download> baixa.
 *     Docs: https://developer.mozilla.org/pt-BR/docs/Web/API/Blob
 *           https://developer.mozilla.org/pt-BR/docs/Web/API/URL/createObjectURL_static
 *   - <input type="file"> + File.text(): o usuário escolhe um arquivo e
 *     lemos o conteúdo como texto. Nada é enviado para servidor nenhum.
 *     Docs: https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/input/file
 *           https://developer.mozilla.org/pt-BR/docs/Web/API/Blob/text
 */
import { useId, useState, type ChangeEvent } from 'react'
import { AreaDeAviso, type Aviso } from '../../components/Aviso'
import { exportarDados, importarBackup } from '../../db/backup'
import {
  ErroDeBackup,
  montarBackup,
  nomeDoArquivo,
  resumirBackup,
  validarBackup,
  type Backup,
} from '../../domain/backup'
import { paraDataISO } from '../../domain/validade'

/**
 * Faz o navegador baixar um texto como arquivo.
 *
 * Truque clássico: cria um link <a> invisível apontando para o Blob, com o
 * atributo `download` (que diz "baixe, não abra"), clica nele por código e
 * depois libera a memória com `revokeObjectURL`.
 * Docs: https://developer.mozilla.org/pt-BR/docs/Web/HTML/Element/a#download
 */
function baixarArquivo(nome: string, conteudo: string) {
  const blob = new Blob([conteudo], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = nome
  link.click()
  URL.revokeObjectURL(url)
}

export function TelaBackup() {
  const [aviso, setAviso] = useState<Aviso | null>(null)
  /**
   * Um backup já lido e VALIDADO, esperando o usuário confirmar. Restaurar
   * apaga os dados atuais, então nunca fazemos isso sem perguntar.
   */
  const [pendente, setPendente] = useState<Backup | null>(null)
  const [restaurando, setRestaurando] = useState(false)
  const idArquivo = useId()

  async function baixar() {
    const agora = new Date()
    const backup = montarBackup(await exportarDados(), agora)
    // `JSON.stringify(valor, null, 2)`: o 2 indenta o texto com 2 espaços,
    // para o arquivo ficar legível se alguém abrir num editor.
    // Docs: https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/JSON/stringify
    baixarArquivo(nomeDoArquivo(paraDataISO(agora)), JSON.stringify(backup, null, 2))
    setAviso({ tipo: 'sucesso', texto: `Backup baixado: ${resumirBackup(backup)}.` })
  }

  async function escolherArquivo(evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0]
    // Limpa o campo: assim, escolher o MESMO arquivo de novo também dispara
    // o `onChange` (senão o navegador acha que "nada mudou").
    evento.target.value = ''
    setPendente(null)
    if (!arquivo) return

    try {
      setPendente(validarBackup(await arquivo.text()))
      setAviso(null)
    } catch (erro) {
      // Só os erros de validação têm mensagem para o usuário. Qualquer outro
      // é inesperado: mostramos uma mensagem genérica.
      const texto = erro instanceof ErroDeBackup ? erro.message : 'Não foi possível ler o arquivo.'
      setAviso({ tipo: 'erro', texto })
    }
  }

  async function restaurar() {
    if (!pendente) return
    setRestaurando(true)
    try {
      await importarBackup(pendente)
      setAviso({ tipo: 'sucesso', texto: `Backup restaurado: ${resumirBackup(pendente)}.` })
      setPendente(null)
    } catch {
      // A transação foi desfeita: os dados antigos continuam intactos.
      setAviso({
        tipo: 'erro',
        texto: 'Não foi possível restaurar. Seus dados não foram alterados.',
      })
    } finally {
      setRestaurando(false)
    }
  }

  return (
    <section aria-labelledby="titulo-backup" className="space-y-6">
      <div>
        <h2 id="titulo-backup" className="text-xl font-bold text-stone-900">
          💾 Backup
        </h2>
        <p className="text-sm text-stone-600">
          Seus dados ficam só neste aparelho. Guarde uma cópia num arquivo para não perdê-los ou
          para levá-los a outro aparelho.
        </p>
      </div>

      <AreaDeAviso aviso={aviso} />

      <div className="space-y-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-orange-100">
        <h3 className="font-semibold text-stone-800">Guardar</h3>
        <p className="text-sm text-stone-600">Baixa um arquivo .json com tudo o que está no app.</p>
        <button
          type="button"
          onClick={baixar}
          className="rounded-xl bg-orange-700 px-4 py-2 font-semibold text-white hover:bg-orange-800"
        >
          Baixar backup
        </button>
      </div>

      <div className="space-y-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-orange-100">
        <h3 className="font-semibold text-stone-800">Restaurar</h3>
        <label htmlFor={idArquivo} className="block text-sm text-stone-600">
          Arquivo de backup
        </label>
        <input
          id={idArquivo}
          type="file"
          // `accept` filtra a janela de escolha (é só uma sugestão: a
          // validação de verdade é a do domain).
          accept="application/json,.json"
          onChange={escolherArquivo}
          className="block w-full text-sm text-stone-700 file:mr-3 file:rounded-xl file:border-0 file:bg-orange-100 file:px-3 file:py-2 file:font-semibold file:text-orange-900 hover:file:bg-orange-200"
        />

        {pendente && (
          // Um grupo com nome: o leitor de tela anuncia "Confirmar
          // restauração" ao chegar nos botões.
          <div
            role="group"
            aria-label="Confirmar restauração"
            className="space-y-2 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200"
          >
            <p className="text-sm text-amber-900">
              Este backup tem {resumirBackup(pendente)}. Restaurar vai{' '}
              <strong>substituir todos os dados atuais</strong> do app.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={restaurar}
                disabled={restaurando}
                className="rounded-xl bg-red-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50"
              >
                Restaurar
              </button>
              <button
                type="button"
                onClick={() => setPendente(null)}
                className="rounded-xl px-3 py-1.5 text-sm text-stone-700 hover:bg-white"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
