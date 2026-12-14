import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { supabase, msgErro } from '../lib/supabase';
import { useAuth, PAPEIS, eRepresentante, acessaPainel, eAtleta, loginParaEmail, soDigitos } from '../lib/auth';
import { Botao, Campo, Cartao, Entrada, useToast } from '../components/ui';

function Caixa({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <div className="max-w-md mx-auto px-4 py-12"><Cartao><h1 className="font-titulo text-4xl font-bold mb-5">{titulo}</h1>{children}</Cartao></div>;
}

export function Entrar() {
  const { perfil, carregando } = useAuth(); const nav = useNavigate(); const toast = useToast();
  const [email, setEmail] = useState(''), [senha, setSenha] = useState(''), [env, setEnv] = useState(false);
  if (!carregando && perfil) return <Navigate to={destinoDe(perfil)} replace />;
  return (
    <Caixa titulo="Entrar">
      <form className="grid gap-4" onSubmit={async e => {
        e.preventDefault(); setEnv(true);
        const { error } = await supabase.auth.signInWithPassword({ email: loginParaEmail(email), password: senha });
        setEnv(false); if (error) return toast(msgErro(error), 'erro'); nav('/entrar');
      }}>
        <Campo rotulo="E-mail ou CPF" ajuda="Atletas entram com o CPF. No primeiro acesso a senha é o próprio CPF."><Entrada autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></Campo>
        <Campo rotulo="Senha"><Entrada type="password" autoComplete="current-password" required value={senha} onChange={e => setSenha(e.target.value)} /></Campo>
        <Botao disabled={env}>{env ? 'Entrando…' : 'Entrar'}</Botao>
        <Link to="/recuperar-senha" className="text-sm text-marca font-semibold">Esqueci minha senha</Link>
        <p className="text-xs text-slate-500">Os acessos são criados somente pelo administrador principal da organização.</p>
      </form>
    </Caixa>
  );
}

export function destinoDe(p: any) {
  if (p?.troca_senha) return '/nova-senha';
  return eRepresentante(p) ? '/representante' : eAtleta(p) ? '/atleta' : acessaPainel(p) ? '/painel' : '/conta';
}

export function RecuperarSenha() {
  const toast = useToast(); const [email, setEmail] = useState(''), [ok, setOk] = useState(false);
  return (
    <Caixa titulo="Recuperar senha">
      {ok ? <p>Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha.</p> : (
        <form className="grid gap-4" onSubmit={async e => {
          e.preventDefault();
          const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/nova-senha` });
          if (error) return toast(msgErro(error), 'erro'); setOk(true);
        }}>
          <Campo rotulo="E-mail"><Entrada type="email" required value={email} onChange={e => setEmail(e.target.value)} /></Campo>
          <Botao>Enviar link</Botao>
          <p className="text-xs text-slate-500">Atletas: peçam ao administrador para redefinir. A senha volta a ser o CPF e você cria uma nova no próximo acesso.</p>
        </form>)}
    </Caixa>
  );
}

const senhaForte = (s: string) => s.length >= 10 && /[a-z]/i.test(s) && /\d/.test(s);

export function NovaSenha() {
  const toast = useToast(); const nav = useNavigate(); const { perfil, sessao, recarregar } = useAuth(); const [s1, setS1] = useState(''), [s2, setS2] = useState('');
  if (!sessao) return <Caixa titulo="Nova senha"><p>Abra o link enviado por e-mail ou <Link to="/entrar" className="text-marca font-semibold">entre</Link> para trocar a senha.</p></Caixa>;
  return (
    <Caixa titulo={perfil?.troca_senha ? 'Crie sua senha' : 'Nova senha'}>
      {perfil?.troca_senha && <p className="mb-4 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm">Primeiro acesso: crie uma senha pessoal para continuar. Até lá, sua conta não acessa nenhum dado.</p>}
      <form className="grid gap-4" onSubmit={async e => {
        e.preventDefault();
        if (!senhaForte(s1)) return toast('Use 10+ caracteres com letras e números.', 'erro');
        if (s1 !== s2) return toast('As senhas não conferem.', 'erro');
        if (soDigitos(s1) === soDigitos(perfil?.email?.split('@')[0] ?? '') && soDigitos(s1).length === 11) return toast('A nova senha não pode ser o CPF.', 'erro');
        const { error } = await supabase.auth.updateUser({ password: s1 });
        if (error) return toast(msgErro(error), 'erro');
        toast('Senha alterada'); await recarregar(); nav('/entrar');
      }}>
        <Campo rotulo="Nova senha" ajuda="Mínimo de 10 caracteres, com letras e números."><Entrada type="password" autoComplete="new-password" value={s1} onChange={e => setS1(e.target.value)} /></Campo>
        <Campo rotulo="Repita a senha"><Entrada type="password" autoComplete="new-password" value={s2} onChange={e => setS2(e.target.value)} /></Campo>
        <Botao>Salvar senha</Botao>
      </form>
    </Caixa>
  );
}

export function Conta() {
  const { perfil, sair, recarregar } = useAuth(); const toast = useToast();
  const [tel, setTel] = useState(perfil?.telefone ?? '');
  if (!perfil) return <Navigate to="/entrar" replace />;
  return (
    <Caixa titulo="Minha conta">
      <dl className="grid grid-cols-[120px_1fr] gap-2 text-sm mb-6">
        <dt className="font-semibold">Nome</dt><dd>{perfil.nome}</dd><dt className="font-semibold">E-mail</dt><dd>{perfil.email}</dd>
        <dt className="font-semibold">Perfil</dt><dd>{PAPEIS[perfil.papel]}</dd><dt className="font-semibold">Situação</dt><dd>{perfil.status}</dd>
      </dl>
      <form className="grid gap-3 mb-6" onSubmit={async e => { e.preventDefault(); const { error } = await supabase.from('perfis').update({ telefone: tel }).eq('id', perfil.id); if (error) return toast(msgErro(error), 'erro'); toast('Dados salvos'); recarregar(); }}>
        <Campo rotulo="Telefone"><Entrada value={tel} onChange={e => setTel(e.target.value)} /></Campo>
        <Botao variante="secundario">Salvar telefone</Botao>
      </form>
      <div className="flex gap-3 flex-wrap"><Link to="/nova-senha"><Botao variante="secundario">Trocar senha</Botao></Link><Botao variante="perigo" onClick={sair}>Sair</Botao></div>
    </Caixa>
  );
}
