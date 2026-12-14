import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, eAdmin, eAdminGeral, pode, useAuth } from './lib/auth';
import { EventoProvider } from './lib/evento';
import { ProvedoresUI } from './components/ui';
import { Exige, LayoutAtleta, LayoutPainel, LayoutPublico, LayoutRepresentante } from './components/Layouts';
import { Conta, Entrar, NovaSenha, RecuperarSenha } from './pages/Acesso';
import * as P from './pages/publico/Publico';
import * as G from './pages/admin/Painel';
import * as Pe from './pages/admin/Pessoas';
import * as I from './pages/admin/Inscricoes';
import * as C from './pages/admin/Competicao';
import * as R from './pages/rep/Rep';

/** Enquanto a senha inicial não for trocada, toda rota leva para a troca. */
function TrocaObrigatoria({ children }: { children: JSX.Element }) {
  const { perfil } = useAuth(); const loc = useLocation();
  if (perfil?.troca_senha && !['/nova-senha', '/entrar'].includes(loc.pathname)) return <Navigate to="/nova-senha" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider><EventoProvider><ProvedoresUI><BrowserRouter><TrocaObrigatoria><Routes>
      <Route element={<LayoutPublico />}>
        <Route index element={<P.Inicio />} />
        <Route path="modalidades" element={<P.Modalidades />} /><Route path="modalidades/:id" element={<P.ModalidadeDetalhe />} />
        <Route path="programacao" element={<P.ListaJogos />} /><Route path="resultados" element={<P.ListaJogos resultados />} />
        <Route path="chaveamentos" element={<P.Chaveamentos />} /><Route path="classificacao" element={<P.Classificacao />} />
        <Route path="instituicoes" element={<P.Instituicoes />} /><Route path="instituicoes/:id" element={<P.InstituicaoDetalhe />} />
        <Route path="equipes" element={<P.Equipes />} /><Route path="equipes/:id" element={<P.EquipeDetalhe />} />
        <Route path="atletas" element={<P.Atletas />} /><Route path="documentos" element={<P.Documentos />} />
        <Route path="entrar" element={<Entrar />} /><Route path="recuperar-senha" element={<RecuperarSenha />} /><Route path="nova-senha" element={<NovaSenha />} /><Route path="conta" element={<Conta />} />
      </Route>

      <Route path="painel" element={<LayoutPainel />}>
        <Route index element={<G.Dashboard />} />
        <Route path="evento" element={<Exige regra={eAdminGeral}><G.EventoConfig /></Exige>} />
        <Route path="administradores" element={<Exige regra={eAdminGeral}><Pe.Usuarios tipo="admin" /></Exige>} />
        <Route path="representantes" element={<Exige regra={eAdminGeral}><Pe.Usuarios tipo="rep" /></Exige>} />
        <Route path="acessos" element={<Exige regra={eAdminGeral}><G.AcessosAtletas /></Exige>} />
        <Route path="instituicoes" element={<Exige regra={eAdmin}><Pe.Instituicoes /></Exige>} />
        <Route path="modalidades" element={<I.Modalidades />} />
        <Route path="equipes" element={<I.Equipes />} />
        <Route path="atletas" element={<I.Atletas />} />
        <Route path="documentacao" element={<Exige regra={p => pode(p, 'aprovar_documentos') || pode(p, 'gerenciar_inscricoes')}><I.Documentacao /></Exige>} />
        <Route path="chaveamentos" element={<C.Chaveamentos />} />
        <Route path="programacao" element={<C.Programacao />} />
        <Route path="resultados" element={<Exige regra={p => pode(p, 'lancar_resultados')}><C.Resultados /></Exige>} />
        <Route path="classificacao" element={<C.ClassificacaoAdmin />} />
        <Route path="locais" element={<Exige regra={eAdmin}><G.Locais /></Exige>} />
        <Route path="documentos-oficiais" element={<Exige regra={p => pode(p, 'publicar_documentos')}><G.DocumentosOficiais /></Exige>} />
        <Route path="relatorios" element={<Exige regra={p => pode(p, 'ver_relatorios')}><G.Relatorios /></Exige>} />
        <Route path="historico" element={<Exige regra={eAdmin}><G.Historico /></Exige>} />
      </Route>

      <Route path="representante" element={<LayoutRepresentante />}>
        <Route index element={<R.InicioRep />} />
        <Route path="instituicao" element={<I.MinhaInstituicao />} />
        <Route path="equipes" element={<I.Equipes rep />} />
        <Route path="atletas" element={<I.Atletas rep />} />
        <Route path="documentos" element={<I.DocumentosRep />} />
        <Route path="notificacoes" element={<R.Notificacoes />} />
      </Route>

      <Route path="atleta" element={<LayoutAtleta />}><Route index element={<R.AreaAtleta />} /></Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes></TrocaObrigatoria></BrowserRouter></ProvedoresUI></EventoProvider></AuthProvider>
  );
}
