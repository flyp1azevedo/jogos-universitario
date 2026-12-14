import { supabase } from './supabase';

export const fData = (d?: string | null) => { if (!d) return ''; const [y, m, dd] = d.slice(0, 10).split('-'); return `${dd}/${m}/${y}`; };
export const fHora = (h?: string | null) => (h ? h.slice(0, 5) : '');
export const fDataHora = (d?: string | null) => (d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '');
export const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export const NAIPES: Record<string, string> = { masculino: 'Masculino', feminino: 'Feminino', misto: 'Misto' };
/** Naipe é texto livre: masculino, feminino, misto ou outro escrito pelo admin. */
export const normNaipe = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 40) : v) || null;
export const rotNaipe = (v?: string | null) => (v ? NAIPES[v] ?? v.charAt(0).toUpperCase() + v.slice(1) : '');
export const STATUS_INSCRICAO: Record<string, string> = { rascunho: 'Rascunho', enviada: 'Enviada', em_analise: 'Em análise', aprovada: 'Aprovada', rejeitada: 'Rejeitada', necessita_correcao: 'Necessita correção' };
export const STATUS_DOC: Record<string, string> = { pendente_envio: 'Pendente de envio', enviado: 'Enviado', em_analise: 'Em análise', aprovado: 'Aprovado', rejeitado: 'Rejeitado', necessita_correcao: 'Necessita correção' };
export const STATUS_PARTIDA: Record<string, string> = { agendada: 'Agendada', em_andamento: 'Em andamento', finalizada: 'Finalizada', validada: 'Validada', adiada: 'Adiada', cancelada: 'Cancelada', wo: 'W.O.' };
export const STATUS_CONTA: Record<string, string> = { pendente: 'Pendente', ativo: 'Ativo', bloqueado: 'Bloqueado', desativado: 'Desativado' };

export const TIPOS_ACEITOS = ['application/pdf', 'image/jpeg', 'image/png'];

/** Valida tipo e tamanho e envia para o Storage. Retorna o caminho salvo. */
export async function enviarArquivo(bucket: 'fotos' | 'documentos' | 'oficiais', pasta: string, arquivo: File | Blob, nome: string, maxMb: number, tipos = TIPOS_ACEITOS) {
  if (!tipos.includes(arquivo.type)) throw new Error('Formato não permitido. Use PDF, JPG ou PNG.');
  if (arquivo.size > maxMb * 1024 * 1024) throw new Error(`Arquivo acima do limite de ${maxMb} MB.`);
  const ext = arquivo.type === 'application/pdf' ? 'pdf' : arquivo.type === 'image/png' ? 'png' : 'jpg';
  const seguro = nome.normalize('NFD').replace(/[^\w.-]+/g, '_').slice(0, 60);
  const caminho = `${pasta}/${Date.now()}_${seguro}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
  if (error) throw error;
  return caminho;
}
export const urlPublica = (bucket: 'fotos' | 'oficiais', caminho: string) => supabase.storage.from(bucket).getPublicUrl(caminho).data.publicUrl;
export async function urlAssinada(caminho: string) {
  const { data, error } = await supabase.storage.from('documentos').createSignedUrl(caminho, 300);
  if (error) throw error; return data.signedUrl;
}
export async function removerArquivo(bucket: string, urlOuCaminho?: string | null) {
  if (!urlOuCaminho) return;
  const caminho = urlOuCaminho.includes(`/object/public/${bucket}/`) ? urlOuCaminho.split(`/object/public/${bucket}/`)[1] : urlOuCaminho;
  await supabase.storage.from(bucket).remove([caminho]);
}

export const nomeEquipe = (e?: { nome?: string; instituicoes?: { sigla?: string } } | null) => e?.nome ?? 'A definir';
export const iniciais = (s?: string) => (s ?? '?').split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase();
