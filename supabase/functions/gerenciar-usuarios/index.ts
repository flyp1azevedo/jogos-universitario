// Edge Function: cria, atualiza, bloqueia e redefine acesso de usuários.
// Usa a service role (nunca exposta ao navegador). Só o ADMINISTRADOR GERAL (principal)
// cria, altera, bloqueia ou exclui acessos — de administradores, responsáveis e atletas.
// Deploy: supabase functions deploy gerenciar-usuarios
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

// domínio técnico usado só para o login por CPF (não recebe e-mail). Igual ao do app (src/lib/auth.tsx).
const DOMINIO_ATLETA = Deno.env.get("DOMINIO_ATLETA") ?? "atleta.jogos";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const service = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: who } = await service.auth.getUser(jwt);
    if (!who?.user) return json({ erro: "Não autenticado." }, 401);
    const { data: eu } = await service.from("perfis").select("*").eq("id", who.user.id).single();
    if (!eu || eu.status !== "ativo" || eu.troca_senha || eu.papel !== "admin_geral")
      return json({ erro: "Somente o administrador principal gerencia acessos." }, 403);

    const body = await req.json();
    const { acao } = body as { acao: string };
    if (body.perfil?.papel === "atleta") return json({ erro: "Use a ação criar_atleta." }, 400);

    if (acao === "criar_atleta") {                 // login = CPF; senha inicial = CPF; troca obrigatória
      const { atleta_id } = body;
      const { data: at } = await service.from("atletas").select("id, nome, documento").eq("id", atleta_id).single();
      const cpf = String(at?.documento ?? "").replace(/\D/g, "");
      if (!at || cpf.length !== 11) return json({ erro: "Cadastre um CPF válido (11 dígitos) no atleta antes de criar o acesso." }, 400);
      const email = `${cpf}@${DOMINIO_ATLETA}`;
      const { data: ja } = await service.from("perfis").select("id").eq("atleta_id", atleta_id).maybeSingle();
      if (ja) return json({ erro: "Este atleta já tem acesso. Use Redefinir senha (volta para o CPF)." }, 400);
      const { data, error } = await service.auth.admin.createUser({ email, password: cpf, email_confirm: true });
      if (error) return json({ erro: error.message }, 400);
      const { error: e2 } = await service.from("perfis").insert({ id: data.user.id, nome: at.nome, email, papel: "atleta", status: "ativo", atleta_id, troca_senha: true });
      if (e2) { await service.auth.admin.deleteUser(data.user.id); return json({ erro: e2.message }, 400); }
      await service.from("historico").insert({ tabela: "perfis", operacao: "CRIAR_ACESSO_ATLETA", registro_id: data.user.id, usuario_id: eu.id, usuario_nome: eu.nome, depois: { atleta_id } });
      return json({ ok: true });
    }

    if (acao === "criar") {
      const { email, senha, perfil, convidar, redirectTo } = body;
      let userId: string;
      if (convidar) {
        const { data, error } = await service.auth.admin.inviteUserByEmail(email, { redirectTo });
        if (error) return json({ erro: error.message }, 400);
        userId = data.user.id;
      } else {
        if (!senha || senha.length < 10) return json({ erro: "Senha inicial precisa de 10+ caracteres." }, 400);
        const { data, error } = await service.auth.admin.createUser({ email, password: senha, email_confirm: true });
        if (error) return json({ erro: error.message }, 400);
        userId = data.user.id;
      }
      const { error: e2 } = await service.from("perfis").insert({ ...perfil, id: userId, email, troca_senha: !convidar });
      if (e2) { await service.auth.admin.deleteUser(userId); return json({ erro: e2.message }, 400); }
      await service.from("historico").insert({ tabela: "perfis", operacao: "CRIAR_USUARIO", registro_id: userId, usuario_id: eu.id, usuario_nome: eu.nome, depois: perfil });
      return json({ ok: true, id: userId });
    }

    const { id } = body;
    const { data: alvo } = await service.from("perfis").select("*").eq("id", id).single();
    if (!alvo) return json({ erro: "Usuário não encontrado." }, 404);
    if (id === eu.id && acao !== "redefinir_senha") return json({ erro: "Você não pode alterar o próprio acesso por aqui." }, 400);

    if (acao === "atualizar") {
      const { perfil } = body;
      const { error } = await service.from("perfis").update(perfil).eq("id", id);
      if (error) return json({ erro: error.message }, 400);
      if (perfil.email && perfil.email !== alvo.email) await service.auth.admin.updateUserById(id, { email: perfil.email });
      await service.from("historico").insert({ tabela: "perfis", operacao: "ATUALIZAR_USUARIO", registro_id: id, usuario_id: eu.id, usuario_nome: eu.nome, antes: alvo, depois: perfil });
      return json({ ok: true });
    }
    if (acao === "status") {                     // ativo | bloqueado | desativado
      const { status } = body;
      await service.from("perfis").update({ status }).eq("id", id);
      await service.auth.admin.updateUserById(id, { ban_duration: status === "ativo" ? "none" : "876000h" });
      await service.from("historico").insert({ tabela: "perfis", operacao: "STATUS_" + status, registro_id: id, usuario_id: eu.id, usuario_nome: eu.nome });
      return json({ ok: true });
    }
    if (acao === "redefinir_senha" && alvo.papel === "atleta") {   // atleta: senha volta a ser o CPF
      const cpf = alvo.email.split("@")[0];
      await service.auth.admin.updateUserById(id, { password: cpf });
      await service.from("perfis").update({ troca_senha: true }).eq("id", id);
      await service.from("historico").insert({ tabela: "perfis", operacao: "REDEFINIR_SENHA_ATLETA", registro_id: id, usuario_id: eu.id, usuario_nome: eu.nome });
      return json({ ok: true });
    }
    if (acao === "redefinir_senha") {            // envia e-mail de recuperação (SMTP do Supabase)
      const anon = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!);
      const { error } = await anon.auth.resetPasswordForEmail(alvo.email, { redirectTo: body.redirectTo });
      if (error) return json({ erro: error.message }, 400);
      return json({ ok: true });
    }
    if (acao === "excluir") {
      await service.auth.admin.deleteUser(id);   // perfis cai em cascata; histórico permanece
      await service.from("historico").insert({ tabela: "perfis", operacao: "EXCLUIR_USUARIO", registro_id: id, usuario_id: eu.id, usuario_nome: eu.nome, antes: alvo });
      return json({ ok: true });
    }
    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    return json({ erro: String(e) }, 500);
  }
});
