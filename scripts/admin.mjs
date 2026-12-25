// Promove uma conta existente a administrador: npm run admin -- email@dominio
import { createClient } from "@supabase/supabase-js";
const email = process.argv[2];
if (!email) throw new Error("Informe o e-mail");
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data, error } = await sb.auth.admin.listUsers({ perPage: 1000 });
if (error) throw error;
const u = data.users.find((x) => x.email?.toLowerCase() === email.toLowerCase());
if (!u) throw new Error("Conta não encontrada: crie pelo site primeiro");
const r = await sb.from("usuarios").update({ is_admin: true }).eq("id", u.id);
if (r.error) throw r.error;
console.log("Admin liberado.");
