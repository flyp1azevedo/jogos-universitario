import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';

export interface Evento {
  id: string; nome: string; edicao?: string; descricao?: string; data_inicio?: string; data_fim?: string; cidades?: string; organizacao?: string;
  logo_url?: string; banner_url?: string; cor_primaria: string; cor_secundaria: string; cor_destaque: string;
  cor_texto: string; cor_titulo: string; fonte_titulo: string; fonte_texto: string;
  textos: Record<string, string>; publico: Record<string, boolean>;
  inscricoes_inicio?: string; inscricoes_fim?: string; documentos_prazo?: string; correcoes_prazo?: string; substituicoes_prazo?: string;
  tamanho_max_arquivo_mb: number; pontos_colocacao: Record<string, number>; pontos_medalha: { ouro: number; prata: number; bronze: number };
  ativo: boolean; finalizado: boolean;
}

/** Fontes que o admin principal pode escolher (Google Fonts, licença livre). */
export const FONTES = ['Barlow Condensed', 'Oswald', 'Bebas Neue', 'Anton', 'Archivo', 'Montserrat', 'Poppins', 'Inter', 'Roboto', 'Open Sans', 'Lato', 'Nunito', 'Raleway', 'Rubik', 'Fira Sans', 'Work Sans'];

const hexParaRgb = (h: string) => {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(h || '');
  return m ? `${parseInt(m[1], 16)} ${parseInt(m[2], 16)} ${parseInt(m[3], 16)}` : '0 71 171';
};

interface Ctx { evento: Evento | null; recarregar: () => Promise<void>; visivel: (k: string) => boolean }
const EvCtx = createContext<Ctx>({ evento: null, recarregar: async () => {}, visivel: () => true });

export function EventoProvider({ children }: { children: ReactNode }) {
  const [evento, setEvento] = useState<Evento | null>(null);
  const recarregar = async () => {
    const { data } = await supabase.from('eventos').select('*').eq('ativo', true).maybeSingle();
    setEvento(data as Evento | null);
  };
  useEffect(() => { recarregar(); }, []);
  useEffect(() => {                       // aplica as cores escolhidas no painel em todo o site
    const r = document.documentElement.style;
    r.setProperty('--cor-primaria', hexParaRgb(evento?.cor_primaria ?? '#0047AB'));
    r.setProperty('--cor-destaque', hexParaRgb(evento?.cor_destaque ?? '#1E6BFF'));
    r.setProperty('--cor-fundo-topo', evento?.cor_secundaria ?? '#FFFFFF');
    r.setProperty('--cor-texto', evento?.cor_texto ?? '#0F172A');
    r.setProperty('--cor-titulo', evento?.cor_titulo ?? '#0F172A');
    const ft = evento?.fonte_titulo ?? 'Barlow Condensed', fx = evento?.fonte_texto ?? 'Inter';
    r.setProperty('--fonte-titulo', `"${ft}"`); r.setProperty('--fonte-texto', `"${fx}"`);
    // carrega as fontes escolhidas no painel (só da lista FONTES)
    const fams = [...new Set([ft, fx])].filter(f => FONTES.includes(f));
    let link = document.getElementById('fontes-evento') as HTMLLinkElement | null;
    if (!link) { link = document.createElement('link'); link.id = 'fontes-evento'; link.rel = 'stylesheet'; document.head.appendChild(link); }
    link.href = `https://fonts.googleapis.com/css2?${fams.map(f => `family=${f.replace(/ /g, '+')}:wght@400;600;700;800`).join('&')}&display=swap`;
    if (evento?.nome) document.title = evento.nome;
  }, [evento]);
  const visivel = (k: string) => evento?.publico?.[k] !== false;
  return <EvCtx.Provider value={{ evento, recarregar, visivel }}>{children}</EvCtx.Provider>;
}
export const useEvento = () => useContext(EvCtx);

export const inscricoesAbertas = (e: Evento | null) => {
  if (!e) return false;
  const agora = Date.now();
  return (!e.inscricoes_inicio || agora >= Date.parse(e.inscricoes_inicio)) && (!e.inscricoes_fim || agora <= Date.parse(e.inscricoes_fim));
};
