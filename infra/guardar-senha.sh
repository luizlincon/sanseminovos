#!/usr/bin/env bash
# Guarda a senha do banco só neste servidor (arquivo legível apenas pelo root),
# para as próximas publicações não pedirem digitação. Para apagar: rm /root/.sanseminovos-db
set -euo pipefail
ARQ=/root/.sanseminovos-db

echo
echo "Senha do BANCO do projeto San Seminovos no Supabase."
read -rsp "Cole e aperte Enter (não aparece na tela): " PGPASSWORD </dev/tty; echo
[ -n "$PGPASSWORD" ] || { echo "Não chegou nada. Nada mudou."; exit 1; }
export PGPASSWORD

echo "Conferindo a senha..."
docker run --rm -e PGPASSWORD postgres:17 psql \
  "postgresql://postgres.dizaoghyudypeixpebis@aws-2-us-east-1.pooler.supabase.com:5432/postgres" -tAc "select 1" >/dev/null \
  || { echo "O banco recusou essa senha. Nada foi salvo."; exit 1; }

(umask 077; printf '%s' "$PGPASSWORD" > "$ARQ")
chmod 600 "$ARQ"
echo "PRONTO: senha salva. Não vai mais ser pedida."
