#!/usr/bin/env bash
# Aplica as migrações novas no banco de produção e só então coloca no ar a imagem já carregada.
# Uso, na VPS: bash /opt/sanseminovos/infra/migrar.sh
# A senha do banco é digitada na hora, não aparece na tela e não é guardada.
set -euo pipefail
cd /opt/sanseminovos
ENVF=.env.production

echo
echo "Senha do BANCO (a que você criou junto com o projeto no Supabase)."
read -rsp "Cole e aperte Enter (não aparece na tela): " SENHA </dev/tty; echo
[ -n "$SENHA" ] || { echo "Não chegou nada. Nada mudou."; exit 1; }
export SENHA

echo "Atualizando o banco..."
# mesma rota já usada em infra/chaves.sh: a CLI na versão fixada no projeto
docker run --rm -e SENHA -v "$PWD":/app:ro -w /tmp node:22 sh -ec '
  cp -r /app/supabase /app/package.json /tmp/
  URL="postgresql://postgres.dizaoghyudypeixpebis:$(node -p "encodeURIComponent(process.env.SENHA)")@aws-2-us-east-1.pooler.supabase.com:5432/postgres"
  npx -y "supabase@$(node -p "require(\"./package.json\").devDependencies.supabase")" db push --db-url "$URL" --yes' \
  || { echo; echo "Não deu para atualizar o banco (confira a senha). O site continua na versão anterior."; exit 1; }
unset SENHA

echo "Ligando a versão nova..."
docker compose --env-file "$ENVF" -f infra/docker-compose.evolution.yml -f infra/docker-compose.app.yml -f infra/docker-compose.compartilhada.yml up -d --no-build
for _ in $(seq 1 40); do curl -fsS -o /dev/null http://172.17.0.1:3200 2>/dev/null && break; sleep 3; done
if curl -fsS -o /dev/null http://172.17.0.1:3200; then echo "PRONTO: visitas no ar em https://sanseminovos.tech"; else echo "O site não respondeu:"; docker logs --tail 30 san-evolution-app-1; exit 1; fi
