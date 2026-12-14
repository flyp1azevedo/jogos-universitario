import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
if (!url || !anon) console.error('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env');

export const supabase = createClient(url, anon);

/** Erros do Postgres/Supabase em português claro. */
export function msgErro(e: any): string {
  const m = String(e?.message ?? e ?? 'Erro desconhecido');
  if (/row-level security|permission denied|violates row-level/i.test(m)) return 'Sem permissão para esta ação (ou o prazo de inscrição está encerrado).';
  if (/duplicate key/i.test(m)) return 'Já existe um cadastro com esses dados.';
  if (/violates foreign key/i.test(m)) return 'Este registro está em uso por outros cadastros e não pode ser excluído.';
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/Email not confirmed/i.test(m)) return 'Confirme o e-mail antes de entrar.';
  return m;
}

/** Chama a Edge Function de gestão de usuários. */
export async function gerenciarUsuarios(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('gerenciar-usuarios', { body });
  if (error) {
    let det = '';
    try { det = (await (error as any).context?.json())?.erro ?? ''; } catch { /* sem corpo */ }
    throw new Error(det || error.message);
  }
  if (data?.erro) throw new Error(data.erro);
  return data;
}
