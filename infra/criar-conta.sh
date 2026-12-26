#!/usr/bin/env bash
# Cria a conta do dono já confirmada e como administrador (ou troca a senha, se já existir).
# Uso, na VPS: bash /opt/sanseminovos/infra/criar-conta.sh email@dominio
set -euo pipefail
export EMAIL="${1:?Informe o e-mail}"
echo "Conta: $EMAIL (administrador do San Seminovos)"
echo "Escolha uma senha NOVA, com 8 caracteres ou mais, letras e números. Ela não aparece na tela."
while :; do
  read -rsp "Senha: " SENHA </dev/tty; echo
  read -rsp "Repita a senha: " OUTRA </dev/tty; echo
  if [ "$SENHA" != "$OUTRA" ]; then echo "As senhas não são iguais. Tente de novo."; continue; fi
  if [ ${#SENHA} -ge 8 ] && [ ${#SENHA} -le 72 ] && [[ $SENHA =~ [A-Za-z] ]] && [[ $SENHA =~ [0-9] ]]; then break; fi
  echo "Precisa de 8 caracteres ou mais, com letras e números."
done
export SENHA; unset OUTRA
docker exec -i -e EMAIL -e SENHA -w /app san-evolution-app-1 node --input-type=module <<'JS'
import { createClient } from "@supabase/supabase-js";
const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: publica, SUPABASE_SERVICE_ROLE_KEY: secreta, EMAIL: email, SENHA: password } = process.env;
const opts = { auth: { persistSession: false } };
const s = createClient(url, secreta, opts);
const falhar = (m) => { console.error(m); process.exit(1); };
const lista = await s.auth.admin.listUsers({ perPage: 1000 });
if (lista.error) falhar(lista.error.message);
let u = lista.data.users.find((x) => x.email?.toLowerCase() === email.toLowerCase());
const r = u
  ? await s.auth.admin.updateUserById(u.id, { password, email_confirm: true })
  : await s.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { nome: "Lincon" } });
if (r.error) falhar(r.error.message);
u = r.data.user;
const a = await s.from("usuarios").update({ is_admin: true }).eq("id", u.id);
if (a.error) falhar(a.error.message);
const t = await createClient(url, publica, opts).auth.signInWithPassword({ email, password });
if (t.error) falhar("Conta criada, mas o teste de login falhou: " + t.error.message);
console.log("PRONTO: conta criada e login testado. Entre em https://sanseminovos.tech/entrar");
JS
unset SENHA
