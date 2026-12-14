import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

export type Papel = 'admin_geral' | 'admin_aux' | 'admin_modalidade' | 'representante' | 'consulta' | 'atleta';
export interface Perfil {
  id: string; nome: string; email: string; papel: Papel; status: string;
  instituicao_id: string | null; modalidades_autorizadas: string[]; instituicoes_autorizadas: string[];
  permissoes: Record<string, boolean>; atleta_id?: string | null; troca_senha?: boolean; documento?: string; telefone?: string; usuario?: string; cargo?: string;
}

export const PAPEIS: Record<Papel, string> = {
  admin_geral: 'Administrador principal',
  admin_aux: 'Administrador auxiliar',
  admin_modalidade: 'Administrador de modalidade',
  representante: 'Responsável de equipe (representante)',
  consulta: 'Usuário de consulta',
  atleta: 'Atleta',
};

/** Login do atleta: CPF vira um e-mail técnico. Igual a DOMINIO_ATLETA da Edge Function. */
export const DOMINIO_ATLETA = 'atleta.jogos';
export const soDigitos = (s: string) => s.replace(/\D/g, '');
export const loginParaEmail = (s: string) => { const d = soDigitos(s); return !s.includes('@') && d.length === 11 ? `${d}@${DOMINIO_ATLETA}` : s.trim(); };

/** Permissões ajustáveis por usuário (o admin geral marca/desmarca no cadastro). */
export const PERMISSOES: Record<string, string> = {
  configurar_evento: 'Configurar o evento (cores, textos, prazos)',
  criar_confrontos: 'Criar e alterar confrontos e chaveamentos',
  lancar_resultados: 'Lançar e corrigir resultados',
  validar_resultados: 'Validar e publicar resultados',
  aprovar_documentos: 'Aprovar ou rejeitar documentos',
  gerenciar_inscricoes: 'Aprovar inscrições de equipes e atletas',
  publicar_documentos: 'Publicar documentos oficiais',
  ver_relatorios: 'Gerar relatórios',
};

interface Ctx { sessao: Session | null; perfil: Perfil | null; carregando: boolean; recarregar: () => Promise<void>; sair: () => Promise<void> }
const AuthCtx = createContext<Ctx>({ sessao: null, perfil: null, carregando: true, recarregar: async () => {}, sair: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Session | null>(null);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [carregando, setCarregando] = useState(true);

  const carregarPerfil = async (s: Session | null) => {
    if (!s) { setPerfil(null); return; }
    const { data } = await supabase.from('perfis').select('*').eq('id', s.user.id).maybeSingle();
    setPerfil(data as Perfil | null);
  };
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => { setSessao(data.session); await carregarPerfil(data.session); setCarregando(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, s) => { setSessao(s); carregarPerfil(s); });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <AuthCtx.Provider value={{ sessao, perfil, carregando, recarregar: () => carregarPerfil(sessao), sair: async () => { await supabase.auth.signOut(); setPerfil(null); } }}>
      {children}
    </AuthCtx.Provider>
  );
}
export const useAuth = () => useContext(AuthCtx);

// ---- regras de permissão no app (o banco reforça tudo isso com RLS) ----
export const ativo = (p: Perfil | null) => !!p && p.status === 'ativo' && !p.troca_senha;
export const eAdminGeral = (p: Perfil | null) => ativo(p) && p!.papel === 'admin_geral';
export const eAdmin = (p: Perfil | null) => ativo(p) && (p!.papel === 'admin_geral' || p!.papel === 'admin_aux');
export const eRepresentante = (p: Perfil | null) => ativo(p) && p!.papel === 'representante';
export const eAdminModalidade = (p: Perfil | null) => ativo(p) && p!.papel === 'admin_modalidade';
export const eAtleta = (p: Perfil | null) => ativo(p) && p!.papel === 'atleta';
export const acessaPainel = (p: Perfil | null) => eAdmin(p) || eAdminModalidade(p) || (ativo(p) && p!.papel === 'consulta');

/** Pode agir sobre a modalidade? Geral/aux sempre; admin de modalidade só nas autorizadas. */
export const podeModalidade = (p: Perfil | null, modalidadeId?: string | null) =>
  eAdmin(p) || (eAdminModalidade(p) && !!modalidadeId && p!.modalidades_autorizadas.includes(modalidadeId));

/** Permissão fina. Admin geral tem todas; admin auxiliar tem as básicas, salvo se desmarcadas. */
export function pode(p: Perfil | null, chave: keyof typeof PERMISSOES | string): boolean {
  if (!ativo(p)) return false;
  if (p!.papel === 'admin_geral') return true;
  if (chave === 'configurar_evento') return false;           // site, cores e fontes: só o admin principal
  if (chave in (p!.permissoes ?? {})) return !!p!.permissoes[chave];
  if (p!.papel === 'admin_aux') return chave !== 'configurar_evento';
  if (p!.papel === 'admin_modalidade') return ['lancar_resultados', 'validar_resultados'].includes(chave);
  return false;
}
