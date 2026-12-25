import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const semSessao = { auth: { persistSession: false, autoRefreshToken: false } };

/** Cliente com a sessão do usuário: as regras do banco (RLS) valem. */
export async function banco() {
  const store = await cookies();
  return createServerClient(url, anon, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (lista) => {
        try {
          lista.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // componente de servidor não grava cookie; o proxy renova a sessão
        }
      },
    },
  });
}
/** Visitante anônimo: páginas públicas nunca misturam rascunhos de quem está logado. */
export const publico = () => createClient(url, anon, semSessao);
/** Ignora RLS. Só usar depois de conferir a permissão no código, ou em rotas com segredo. */
export const servico = () => createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, semSessao);
