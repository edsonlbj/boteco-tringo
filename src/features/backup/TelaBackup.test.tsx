/**
 * Testes da tela de Backup: tela + banco (IndexedDB falso).
 *
 * A validação do arquivo já é testada a fundo em domain/backup.test.ts, e a
 * gravação em db/backup.test.ts. Aqui conferimos o caminho do USUÁRIO:
 * baixar, escolher um arquivo, confirmar ou cancelar, ver os avisos.
 *
 * DUBLÊS (mocks): o jsdom não baixa arquivos de verdade e nem tem
 * `URL.createObjectURL`. Então trocamos essas peças por "dublês" que só
 * registram como foram chamados (`vi.fn`, `vi.spyOn`). Analogia: no lugar de
 * um periférico real, um BFM/monitor que captura as transações para o teste
 * conferir.
 * Docs: https://vitest.dev/api/vi.html#vi-fn
 *       https://vitest.dev/api/vi.html#vi-spyon
 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { exportarDados } from '../../db/backup'
import { db } from '../../db/db'
import { adicionarNaDespensa, listarDespensa } from '../../db/despensa'
import { listarReceitas, salvarReceita } from '../../db/receitas'
import { montarBackup } from '../../domain/backup'
import { TelaBackup } from './TelaBackup'

beforeEach(async () => {
  await Promise.all(db.tables.map((tabela) => tabela.clear()))
})

// Os métodos originais de URL (no jsdom, `createObjectURL` nem existe:
// ficam `undefined`). Guardamos para restaurar depois de cada teste.
const { createObjectURL, revokeObjectURL } = URL

afterEach(() => {
  // Desfaz os dublês, para não vazarem para outros testes (reset do DUT).
  vi.restoreAllMocks()
  URL.createObjectURL = createObjectURL
  URL.revokeObjectURL = revokeObjectURL
})

/** Um File (como o que o usuário escolheria) com este conteúdo. */
function arquivoJSON(conteudo: string, nome = 'backup.json') {
  return new File([conteudo], nome, { type: 'application/json' })
}

/** Um backup válido, com uma receita e um item na geladeira. */
async function backupDeExemplo(): Promise<string> {
  await adicionarNaDespensa('Ovo')
  await salvarReceita({
    nome: 'Omelete',
    porcoes: 1,
    tags: [],
    modoPreparo: '',
    ingredientes: [{ nome: 'Ovo', opcional: false }],
  })
  const texto = JSON.stringify(montarBackup(await exportarDados(), new Date()))
  await Promise.all(db.tables.map((tabela) => tabela.clear()))
  return texto
}

describe('TelaBackup', () => {
  it('baixa um arquivo JSON com os dados do app', async () => {
    const usuario = userEvent.setup()
    await adicionarNaDespensa('Leite')

    // Dublês: capturamos o Blob criado e impedimos a "navegação" do clique.
    const criarURL = vi.fn((_blob: Blob) => 'blob:falso')
    URL.createObjectURL = criarURL
    URL.revokeObjectURL = vi.fn()
    const clique = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    render(<TelaBackup />)
    await usuario.click(screen.getByRole('button', { name: 'Baixar backup' }))

    expect(await screen.findByText(/Backup baixado: 0 receitas e 1 item/)).toBeInTheDocument()
    expect(clique).toHaveBeenCalledOnce()
    // O link clicado tinha o nome de arquivo certo (padrão com a data).
    const link = clique.mock.contexts[0] as HTMLAnchorElement
    expect(link.download).toMatch(/^boteco-tringo-backup-\d{4}-\d{2}-\d{2}\.json$/)
    // E o conteúdo é um backup com o Leite.
    const conteudo = JSON.parse(await criarURL.mock.calls[0][0].text())
    expect(conteudo.app).toBe('boteco-tringo')
    expect(conteudo.dados.ingredientes[0].nome).toBe('Leite')
  })

  it('restaura um backup depois de confirmar, substituindo os dados', async () => {
    const usuario = userEvent.setup()
    const texto = await backupDeExemplo()
    await adicionarNaDespensa('Abacaxi') // dado "atual", que vai sumir

    render(<TelaBackup />)
    // `upload` simula o usuário escolhendo um arquivo no <input type="file">.
    // Docs: https://testing-library.com/docs/user-event/utility#upload
    await usuario.upload(screen.getByLabelText('Arquivo de backup'), arquivoJSON(texto))

    const confirmacao = await screen.findByRole('group', { name: 'Confirmar restauração' })
    expect(confirmacao).toHaveTextContent('1 receita e 1 item na geladeira')
    await usuario.click(within(confirmacao).getByRole('button', { name: 'Restaurar' }))

    expect(
      await screen.findByText('Backup restaurado: 1 receita e 1 item na geladeira.'),
    ).toBeInTheDocument()
    expect((await listarDespensa()).map(({ ingrediente }) => ingrediente.nome)).toEqual(['Ovo'])
    expect((await listarReceitas()).map(({ receita }) => receita.nome)).toEqual(['Omelete'])
  })

  it('cancelar não mexe em nada', async () => {
    const usuario = userEvent.setup()
    const texto = await backupDeExemplo()
    await adicionarNaDespensa('Abacaxi')

    render(<TelaBackup />)
    await usuario.upload(screen.getByLabelText('Arquivo de backup'), arquivoJSON(texto))
    await usuario.click(await screen.findByRole('button', { name: 'Cancelar' }))

    expect(screen.queryByRole('group', { name: 'Confirmar restauração' })).not.toBeInTheDocument()
    expect((await listarDespensa()).map(({ ingrediente }) => ingrediente.nome)).toEqual(['Abacaxi'])
  })

  it('arquivo inválido: mostra o erro e não pede confirmação', async () => {
    const usuario = userEvent.setup()
    // `applyAccept: false`: o user-event, por padrão, respeita o `accept` do
    // input e ignoraria um .txt. Queremos testar a NOSSA validação.
    const usuarioSemFiltro = userEvent.setup({ applyAccept: false })

    render(<TelaBackup />)
    await usuario.upload(
      screen.getByLabelText('Arquivo de backup'),
      arquivoJSON('{"app": "outro"}'),
    )

    expect(
      await screen.findByText('Este arquivo não é um backup do Boteco Tringo.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Confirmar restauração' })).not.toBeInTheDocument()

    await usuarioSemFiltro.upload(
      screen.getByLabelText('Arquivo de backup'),
      new File(['oi'], 'notas.txt', { type: 'text/plain' }),
    )
    expect(await screen.findByText('O arquivo não é um JSON válido.')).toBeInTheDocument()
  })
})
