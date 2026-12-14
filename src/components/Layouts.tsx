import { useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useEvento } from '../lib/evento';
import { useAuth, eAdmin, eAdminGeral, eRepresentante, eAtleta, acessaPainel, pode } from '../lib/auth';
import { cx } from './ui';
import { fData } from '../lib/util';
import { BarraAcessibilidade, FocoNaTroca, PularConteudo } from './Acessibilidade';

function Marca() {
  const { evento } = useEvento();
  return (
    <Link to="/" className="flex items-center gap-2 mr-auto">
      {evento?.logo_url ? <img src={evento.logo_url} alt="" className="h-10 w-auto" /> : <span className="h-10 w-10 rounded-lg bg-marca text-white grid place-items-center font-titulo text-xl font-bold">{(evento?.nome ?? 'J')[0]}</span>}
      <span className="leading-tight"><span className="block text-[11px] font-bold text-marca">{evento?.edicao}</span><span className="font-titulo text-xl font-bold">{evento?.nome ?? 'Jogos Universitários'}</span></span>
    </Link>
  );
}

const PUBLICO: [string, string, string][] = [
  ['/modalidades', 'Modalidades', ''], ['/programacao', 'Programação', 'programacao'], ['/resultados', 'Resultados', 'resultados'],
  ['/chaveamentos', 'Chaveamentos', 'chaveamentos'], ['/classificacao', 'Classificação', 'classificacao'], ['/instituicoes', 'Instituições', 'instituicoes'],
  ['/equipes', 'Equipes', 'equipes'], ['/atletas', 'Atletas', 'atletas'], ['/documentos', 'Documentos', 'documentos'],
];

export function LayoutPublico() {
  const { evento, visivel } = useEvento(); const { perfil } = useAuth(); const [menu, setMenu] = useState(false);
  const destino = !perfil ? '/entrar' : perfil.troca_senha ? '/nova-senha' : eRepresentante(perfil) ? '/representante' : eAtleta(perfil) ? '/atleta' : acessaPainel(perfil) ? '/painel' : '/conta';
  return (
    <div className="min-h-screen flex flex-col">
      <PularConteudo /><FocoNaTroca />
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <BarraAcessibilidade />
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-3 min-h-[64px]">
          <Marca />
          <button type="button" className="lg:hidden min-h-[42px] px-3 rounded-lg border" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label={menu ? 'Fechar menu' : 'Abrir menu'}>Menu</button>
          <nav aria-label="Menu principal" className={cx('lg:flex gap-1 items-center', menu ? 'absolute top-16 inset-x-0 bg-white border-b p-3 grid' : 'hidden')}>
            {PUBLICO.filter(([, , k]) => !k || visivel(k)).map(([to, r]) => (
              <NavLink key={to} to={to} onClick={() => setMenu(false)} className={({ isActive }) => cx('px-3 py-2 rounded-full text-sm font-semibold', isActive ? 'bg-marca text-white' : 'hover:bg-slate-100')}>{r}</NavLink>))}
            <Link to={destino} className="ml-1 px-4 py-2 rounded-full text-sm font-bold bg-slate-900 text-white">{perfil ? 'Painel' : 'Entrar'}</Link>
          </nav>
        </div>
      </header>
      <main id="conteudo" tabIndex={-1} className="flex-1"><Outlet /></main>
      <footer className="bg-marca text-white mt-12">
        <div className="max-w-7xl mx-auto px-4 py-8 flex flex-wrap gap-4 justify-between text-sm">
          <div><div className="font-titulo text-2xl font-bold">{evento?.nome}</div><div className="opacity-80">{evento?.textos?.rodape ?? evento?.organizacao}</div></div>
          <div className="opacity-80">{evento?.data_inicio && `${fData(evento.data_inicio)} a ${fData(evento.data_fim)}`}{evento?.cidades && ` · ${evento.cidades}`}</div>
        </div>
      </footer>
    </div>
  );
}

// [rota, rótulo, quem vê]
type Regra = (p: any) => boolean;
const ADMIN: [string, string, Regra][] = [
  ['/painel', 'Visão geral', () => true],
  ['/painel/evento', 'Site: textos, cores e fontes', eAdminGeral],
  ['/painel/administradores', 'Administradores', eAdminGeral],
  ['/painel/representantes', 'Responsáveis das equipes', eAdminGeral],
  ['/painel/instituicoes', 'Instituições', eAdmin],
  ['/painel/modalidades', 'Modalidades', () => true],
  ['/painel/equipes', 'Equipes', () => true],
  ['/painel/atletas', 'Atletas', () => true],
  ['/painel/documentacao', 'Documentação e inscrições', p => pode(p, 'aprovar_documentos') || pode(p, 'gerenciar_inscricoes')],
  ['/painel/chaveamentos', 'Chaveamentos e tabelas', () => true],
  ['/painel/programacao', 'Programação', () => true],
  ['/painel/resultados', 'Resultados', p => pode(p, 'lancar_resultados')],
  ['/painel/classificacao', 'Classificação', () => true],
  ['/painel/locais', 'Locais', eAdmin],
  ['/painel/documentos-oficiais', 'Documentos oficiais', p => pode(p, 'publicar_documentos')],
  ['/painel/relatorios', 'Relatórios', p => pode(p, 'ver_relatorios')],
  ['/painel/historico', 'Histórico de alterações', eAdmin],
  ['/painel/acessos', 'Acessos dos atletas', eAdminGeral],
];
const REP: [string, string][] = [
  ['/representante', 'Início e pendências'], ['/representante/instituicao', 'Minha instituição'], ['/representante/equipes', 'Equipes'],
  ['/representante/atletas', 'Atletas'], ['/representante/documentos', 'Documentos'], ['/representante/notificacoes', 'Notificações'],
];

function LayoutArea({ itens, titulo }: { itens: [string, string][]; titulo: string }) {
  const { perfil, sair } = useAuth(); const [menu, setMenu] = useState(false); const loc = useLocation();
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <PularConteudo /><FocoNaTroca />
      <aside aria-label="Menu da área" className={cx('bg-white border-r border-slate-200 lg:block lg:sticky lg:top-0 lg:h-screen overflow-y-auto', menu ? 'block' : 'hidden')}>
        <div className="p-4 border-b"><Marca /></div>
        <div className="px-4 pt-3 text-xs font-bold text-slate-500">{titulo}</div>
        <nav aria-label={titulo} className="p-2 grid gap-0.5">
          {itens.map(([to, r]) => (
            <NavLink key={to} to={to} end onClick={() => setMenu(false)} className={({ isActive }) => cx('px-3 py-2.5 rounded-lg text-sm font-semibold', isActive ? 'bg-marca text-white' : 'hover:bg-slate-100')}>{r}</NavLink>))}
        </nav>
        <div className="p-4 border-t text-sm">
          <div className="font-semibold">{perfil?.nome}</div><div className="text-slate-500 text-xs mb-2">{perfil?.email}</div>
          <div className="flex gap-3"><Link to="/" className="text-marca font-semibold">Ver site</Link><Link to="/conta" className="text-marca font-semibold">Minha conta</Link><button onClick={sair} className="text-red-700 font-semibold">Sair</button></div>
        </div>
      </aside>
      <div className="min-w-0">
        <BarraAcessibilidade />
        <div className="lg:hidden sticky top-0 z-20 bg-white border-b flex items-center px-3 min-h-[56px]"><button type="button" className="min-h-[42px] px-3 rounded-lg border" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label={menu ? 'Fechar menu' : 'Abrir menu'}>Menu</button><span className="ml-3 font-semibold truncate">{itens.find(i => i[0] === loc.pathname)?.[1]}</span></div>
        <main id="conteudo" tabIndex={-1} className="p-4 md:p-8 max-w-7xl"><Outlet /></main>
      </div>
    </div>
  );
}

export function LayoutPainel() {
  const { perfil, carregando } = useAuth();
  if (carregando) return null;
  if (!perfil) return <Navigate to="/entrar" replace />;
  if (perfil.troca_senha) return <Navigate to="/nova-senha" replace />;
  if (eRepresentante(perfil)) return <Navigate to="/representante" replace />;
  if (eAtleta(perfil)) return <Navigate to="/atleta" replace />;
  if (!acessaPainel(perfil)) return <Navigate to="/conta" replace />;
  return <LayoutArea titulo="ADMINISTRAÇÃO" itens={ADMIN.filter(([, , r]) => r(perfil)).map(([a, b]) => [a, b])} />;
}
export function LayoutRepresentante() {
  const { perfil, carregando } = useAuth();
  if (carregando) return null;
  if (!perfil) return <Navigate to="/entrar" replace />;
  if (perfil.troca_senha) return <Navigate to="/nova-senha" replace />;
  if (!eRepresentante(perfil)) return <Navigate to={acessaPainel(perfil) ? '/painel' : '/conta'} replace />;
  return <LayoutArea titulo="ÁREA DO RESPONSÁVEL" itens={REP} />;
}
export function LayoutAtleta() {
  const { perfil, carregando } = useAuth();
  if (carregando) return null;
  if (!perfil) return <Navigate to="/entrar" replace />;
  if (perfil.troca_senha) return <Navigate to="/nova-senha" replace />;
  if (!eAtleta(perfil)) return <Navigate to="/conta" replace />;
  return <LayoutArea titulo="ÁREA DO ATLETA" itens={[['/atleta', 'Minha ficha']]} />;
}

/** Bloqueia rotas do painel conforme a mesma regra do menu. */
export function Exige({ regra, children }: { regra: (p: any) => boolean; children: JSX.Element }) {
  const { perfil } = useAuth();
  return regra(perfil) ? children : <div className="p-8 text-slate-600">Você não tem permissão para acessar esta área.</div>;
}
export { ADMIN };
