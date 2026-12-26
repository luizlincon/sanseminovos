#!/usr/bin/env bash
# Instala ou atualiza o San Seminovos numa VPS Ubuntu (rodar como root). Não cria dados de demonstração.
set -euo pipefail
DIR=/opt/sanseminovos
REPO=https://github.com/luizlincon/sanseminovos.git
DOMINIO=sanseminovos.tech
REF=dizaoghyudypeixpebis
POOLER=aws-2-us-east-1.pooler.supabase.com
PUBLICA=sb_publishable_3nOKW0wD3rBF8OuvpSzMiA_2u8EwaqM # chave pública: vai para o navegador de qualquer visitante

[ "$(id -u)" = 0 ] || { echo "Rode como root."; exit 1; }
# Antes de mudar qualquer coisa: nada que já roda no servidor pode ser atropelado.
if [ ! -d "$DIR/.git" ]; then
  ocupadas=$(ss -ltnpH | awk '$4 ~ /:(80|443|3000|8089)$/ {print $4, $NF}')
  if [ -n "$ocupadas" ]; then echo "Parei sem alterar nada. Portas já em uso:"; echo "$ocupadas"; exit 1; fi
  if command -v docker >/dev/null && [ -n "$(docker ps -q)" ]; then
    echo "Parei sem alterar nada. Já há contêineres rodando aqui:"; docker ps --format '  {{.Names}} ({{.Image}})'; exit 1
  fi
fi
command -v git >/dev/null || { apt-get update -qq && apt-get install -y -qq git; }
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh
if [ -z "$(swapon --noheadings)" ]; then # a compilação precisa de folga de memória
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
if [ -d "$DIR/.git" ]; then git -C "$DIR" pull -q --ff-only; else git clone -q "$REPO" "$DIR"; fi
cd "$DIR"

ENVF=.env.production
if [ ! -f "$ENVF" ]; then
  echo "Supabase > Project Settings > API Keys > Secret keys (não aparece enquanto você cola)"
  read -rsp "Chave secreta (sb_secret_...): " SECRETA </dev/tty; echo
  case "$SECRETA" in sb_secret_*|eyJ*) ;; *) echo "Isso não parece a chave secreta."; exit 1 ;; esac
  (umask 077; cat > "$ENVF" <<EOF
NEXT_PUBLIC_SUPABASE_URL=https://$REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=$PUBLICA
SUPABASE_SERVICE_ROLE_KEY=$SECRETA
NEXT_PUBLIC_SITE_URL=https://$DOMINIO
EVOLUTION_API_KEY=$(openssl rand -hex 24)
EVOLUTION_DB_PASSWORD=$(openssl rand -hex 24)
EVOLUTION_WEBHOOK_SECRET=$(openssl rand -hex 24)
CRON_SECRET=$(openssl rand -hex 24)
EOF
  )
fi

read -rsp "Senha do banco do Supabase (Enter para não mexer no banco): " SENHA </dev/tty; echo
if [ -n "$SENHA" ]; then
  export SENHA REF POOLER
  docker run --rm -e SENHA -e REF -e POOLER -v "$DIR":/app -w /app node:22 sh -ec '
    URL="postgresql://postgres.$REF:$(node -p "encodeURIComponent(process.env.SENHA)")@$POOLER:5432/postgres"
    npx -y "supabase@$(node -p "require(\"./package.json\").devDependencies.supabase")" db push --db-url "$URL" --yes'
  unset SENHA
fi

compor() { docker compose --env-file "$ENVF" -f infra/docker-compose.evolution.yml -f infra/docker-compose.app.yml -f infra/docker-compose.https.yml "$@"; }
compor up -d --build
for _ in $(seq 1 40); do curl -fsS -o /dev/null http://127.0.0.1:3000 && break; sleep 3; done
curl -fsS -o /dev/null http://127.0.0.1:3000 && echo "Site no ar: https://$DOMINIO" || { compor logs --tail 40 app; exit 1; }
echo "Depois de criar sua conta pelo site, libere o admin:"
echo "  cd $DIR && docker compose --env-file $ENVF -f infra/docker-compose.evolution.yml -f infra/docker-compose.app.yml exec app node scripts/admin.mjs SEU@EMAIL"
