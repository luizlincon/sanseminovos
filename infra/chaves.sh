#!/usr/bin/env bash
# Pede os dois segredos do Supabase (não aparecem na tela), monta o banco e liga o site.
# Uso, na VPS: bash /opt/sanseminovos/infra/chaves.sh
set -euo pipefail
DIR=/opt/sanseminovos
REF=dizaoghyudypeixpebis
POOLER=aws-2-us-east-1.pooler.supabase.com
ENVF=$DIR/.env.production
cd "$DIR"

echo
echo "1 de 2 - chave SECRETA do Supabase (Project Settings > API Keys > Secret keys, botão copiar)."
while :; do
  read -rsp "Cole e aperte Enter (não aparece na tela): " SECRETA </dev/tty; echo
  SECRETA=$(printf %s "$SECRETA" | sed 's/\x1b\[20[01]~//g' | tr -cd 'A-Za-z0-9._-')
  case "$SECRETA" in
    "") echo "Não chegou nada. Clique com o botão direito dentro do terminal para colar e aperte Enter."; continue ;;
    sb_publishable_*) echo "Essa é a chave PÚBLICA. Copie a de baixo, em Secret keys (começa com sb_secret_)."; continue ;;
    sb_secret_*|eyJ*) ;;
    *) echo "Chegaram ${#SECRETA} caracteres que não são a chave (ela começa com sb_secret_). Copie de novo pelo ícone de copiar."; continue ;;
  esac
  codigo=$(curl -s -o /dev/null -w "%{http_code}" -H @<(printf "apikey: %s\n" "$SECRETA"; case $SECRETA in eyJ*) printf "Authorization: Bearer %s\n" "$SECRETA";; esac) "https://$REF.supabase.co/auth/v1/admin/users?per_page=1")
  [ "$codigo" = 200 ] && break
  echo "O Supabase recusou essa chave (resposta $codigo, ${#SECRETA} caracteres). Copie de novo."
done
echo "Chave conferida."

echo
echo "2 de 2 - senha do BANCO, a que você criou junto com o projeto."
read -rsp "Cole e aperte Enter (não aparece na tela): " SENHA </dev/tty; echo
export SENHA REF POOLER
echo "Criando as tabelas..."
docker run --rm -e SENHA -e REF -e POOLER -v "$DIR":/app:ro -w /tmp node:22 sh -ec '
  cp -r /app/supabase /app/package.json /tmp/
  URL="postgresql://postgres.$REF:$(node -p "encodeURIComponent(process.env.SENHA)")@$POOLER:5432/postgres"
  npx -y "supabase@$(node -p "require(\"./package.json\").devDependencies.supabase")" db push --db-url "$URL" --yes'
unset SENHA

# grava a chave só no servidor, legível apenas pelo root
(umask 077; grep -v '^SUPABASE_SERVICE_ROLE_KEY=' "$ENVF" > "$ENVF.novo"; printf 'SUPABASE_SERVICE_ROLE_KEY=%s\n' "$SECRETA" >> "$ENVF.novo"; mv "$ENVF.novo" "$ENVF")
unset SECRETA

echo "Ligando o site..."
docker compose --env-file "$ENVF" -f infra/docker-compose.evolution.yml -f infra/docker-compose.app.yml -f infra/docker-compose.compartilhada.yml up -d --no-build
for _ in $(seq 1 40); do curl -fsS -o /dev/null http://172.17.0.1:3200 2>/dev/null && break; sleep 3; done
if curl -fsS -o /dev/null http://172.17.0.1:3200; then echo "PRONTO: https://sanseminovos.tech"; else echo "O site não respondeu:"; docker logs --tail 30 san-evolution-app-1; exit 1; fi
