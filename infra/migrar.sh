#!/usr/bin/env bash
# Aplica as migrações novas no banco de produção e só então coloca no ar a imagem já carregada.
# Uso, na VPS: bash /opt/sanseminovos/infra/migrar.sh
# A senha do banco é digitada na hora, não aparece na tela e não é guardada.
set -euo pipefail
cd /opt/sanseminovos
ENVF=.env.production

# senha salva no servidor (infra/guardar-senha.sh); sem ela, pede no terminal
if [ -r /root/.sanseminovos-db ]; then
  SENHA=$(cat /root/.sanseminovos-db)
else
  echo
  echo "Senha do BANCO (a que você criou junto com o projeto no Supabase)."
  read -rsp "Cole e aperte Enter (não aparece na tela): " SENHA </dev/tty; echo
fi
[ -n "$SENHA" ] || { echo "Não chegou nada. Nada mudou."; exit 1; }
export SENHA PGPASSWORD="$SENHA"

export PGURL_SEM_SENHA="postgresql://postgres.dizaoghyudypeixpebis@aws-2-us-east-1.pooler.supabase.com:5432/postgres"
mkdir -p -m 700 /root/copias-sanseminovos
ARQ="antes-$(date +%Y%m%d-%H%M%S).dump"
echo "Fazendo cópia de segurança dos dados..."
docker run --rm -e PGPASSWORD -v /root/copias-sanseminovos:/c postgres:17 pg_dump "$PGURL_SEM_SENHA" -n public -Fc -f "/c/$ARQ" \
  || { echo; echo "Não deu para copiar o banco (confira a senha). Nada mudou."; exit 1; }
chmod 600 "/root/copias-sanseminovos/$ARQ"
echo "Cópia: /root/copias-sanseminovos/$ARQ"

echo "Atualizando o banco..."
# mesma rota já usada em infra/chaves.sh: a CLI na versão fixada no projeto
docker run --rm -e SENHA -v "$PWD":/app:ro -w /tmp node:22 sh -ec '
  cp -r /app/supabase /app/package.json /tmp/
  URL="postgresql://postgres.dizaoghyudypeixpebis:$(node -p "encodeURIComponent(process.env.SENHA)")@aws-2-us-east-1.pooler.supabase.com:5432/postgres"
  npx -y "supabase@$(node -p "require(\"./package.json\").devDependencies.supabase")" db push --db-url "$URL" --yes' \
  || { echo; echo "Não deu para atualizar o banco (confira a senha). O site continua na versão anterior."; exit 1; }
echo "Conferindo RLS e permissões..."
docker run --rm -e PGPASSWORD -v "$PWD/infra":/s:ro postgres:17 psql "$PGURL_SEM_SENHA" -v ON_ERROR_STOP=1 -f /s/conferir.sql
unset SENHA PGPASSWORD

echo "Ligando a versão nova..."
docker compose --env-file "$ENVF" -f infra/docker-compose.evolution.yml -f infra/docker-compose.app.yml -f infra/docker-compose.compartilhada.yml up -d --no-build
for _ in $(seq 1 40); do curl -fsS -o /dev/null http://172.17.0.1:3200 2>/dev/null && break; sleep 3; done
if curl -fsS -o /dev/null http://172.17.0.1:3200; then echo "PRONTO: versão nova no ar em https://sanseminovos.tech"; else echo "O site não respondeu:"; docker logs --tail 30 san-evolution-app-1; exit 1; fi
