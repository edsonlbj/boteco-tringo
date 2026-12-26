/**
 * dadosDoCatalogo.ts — Carrega os arquivos do catálogo
 * =====================================================
 * O Vite embute os JSONs no app durante o build, então o catálogo funciona
 * offline, como o resto. Fica separado da tela para que os testes possam
 * passar um catálogo pequeno e previsível no lugar deste.
 * Docs: https://vite.dev/guide/features.html#json
 */
import fontes from '../../../Receitas/fontes.json'
import receitas from '../../../Receitas/receitas.json'
import type { FonteDoArquivo, ReceitaDoArquivo } from '../../domain/catalogo'

export type DadosDoCatalogo = { receitas: ReceitaDoArquivo[]; fontes: FonteDoArquivo[] }

export const CATALOGO: DadosDoCatalogo = { receitas, fontes }
