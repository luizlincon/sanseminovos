# Publicação (só com aprovação do dono)

Destino aprovado pelo dono: VPS srv2306349, domínio sanseminovos.tech, Supabase na organização San Seminovos.

## Instalar ou atualizar (um comando, como root na VPS)

    bash -c "$(curl -fsSL https://raw.githubusercontent.com/luizlincon/sanseminovos/main/infra/instalar.sh)"

Ele pede a chave secreta do Supabase e a senha do banco, que ficam só no servidor.

## Custos previstos (confira os preços atuais)
- Supabase (região São Paulo): o plano pago é recomendado, por ter backup diário e não pausar.
- VPS própria para o site e a Evolution, separada dos outros projetos.
- Domínio e um serviço de e-mail (SMTP) para confirmação e recuperação de senha.

## Passos
1. Criar o projeto no Supabase e aplicar: `npx supabase link` e `npx supabase db push`. **Não rode o seed.**
2. No Supabase: ligar confirmação de e-mail, configurar SMTP, `Site URL` e `Redirect URLs` com o domínio.
3. Na VPS, criar `.env.production` a partir de `.env.example`, com segredos novos (`openssl rand -hex 24`).
4. Subir: `docker compose --env-file .env.production -f infra/docker-compose.evolution.yml -f infra/docker-compose.app.yml up -d --build`
5. Proxy com HTTPS na frente da porta 3000, **sobrescrevendo** `X-Real-IP`. A Evolution (8089) não fica exposta na internet.
6. Criar sua conta pelo site e rodar `npm run admin -- seu@email`.

## Backup e restauração
- Supabase: ativar backup diário e **testar uma restauração** antes de abrir ao público.
- As fotos ficam no Storage e não entram no backup do banco: copiar à parte.
- Volumes da Evolution guardam as sessões do WhatsApp; perdê-los exige novo QR Code.

## Voltar atrás
Publique por commit: `git checkout <commit anterior>` e repita o passo 4. Migrations não são desfeitas sozinhas.
