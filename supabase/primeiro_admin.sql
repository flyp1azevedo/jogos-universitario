-- =====================================================================
-- Cria o ADMINISTRADOR PRINCIPAL (rodar uma única vez, depois da migração)
-- 1. No Supabase: Authentication > Users > Add user > Create new user
--    (marque "Auto Confirm User") com o seu e-mail e uma senha forte.
-- 2. Troque o e-mail abaixo pelo mesmo e rode este script no SQL Editor.
-- =====================================================================
insert into public.perfis (id, nome, email, papel, status)
select id, 'Administrador principal', email, 'admin_geral', 'ativo'
from auth.users
where email = 'SEU-EMAIL@exemplo.com'
on conflict (id) do update set papel = 'admin_geral', status = 'ativo', troca_senha = false;

-- Conferência: deve aparecer 1 linha
select id, nome, email, papel, status from public.perfis where papel = 'admin_geral';
