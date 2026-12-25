# Arquitetura

## Peças
- **Next.js 16 (App Router):** site público, painel, CRM, admin, webhook e cron.
- **Supabase:** Postgres com Row Level Security, login e fotos.
- **Evolution API:** uma instância por vendedor.
- **Worker (`scripts/worker.mjs`):** chama `/api/cron` a cada 20 s.

## Princípios
- Regra importante fica no banco (políticas, gatilhos e funções), não só na tela.
- Tudo nasce negado: cada permissão é concedida coluna a coluna.
- O CRM é isolado por vendedor. O admin não lê clientes.
- Fotos só entram pelo servidor, reprocessadas (sem GPS/EXIF).
- O nome da instância do WhatsApp deriva do vendedor logado.

## Dados
- Contas: `usuarios`, `vendedores`, `lojas`, `vendedores_autonomos`, `membros_vendedor`, `documentos_banidos`
- Marketplace: `anuncios`, `fotos_anuncio`, `referencias_preco`, `favoritos`, `leads`, `avaliacoes`
- Moderação: `denuncias`, `moderacao`
- CRM: `clientes_crm`, `funil_etapas`, `historico_etapas`, `interacoes`, `tarefas_lembretes`, `etiquetas`, `cliente_etiquetas`, `cliente_anuncios`, `notificacoes`, `opt_outs`
- WhatsApp: `whatsapp_instancias`, `whatsapp_templates`, `whatsapp_regras`, `whatsapp_envios`, `whatsapp_recebidas`, `webhook_fila`
- Auditoria: `auditoria_envios`, `auditoria_acessos`
- Futuro (só estrutura): `planos`, `assinaturas`, `anuncios.destaque`

## Decisões tomadas sem o protótipo e o plano de negócio
Os arquivos `plano.md` e `prototipo.html` não estavam disponíveis. Revisar:
- Só vendedor **aprovado** publica (a aprovação confirma o telefone).
- Autônomo: 3 anúncios ativos ou pausados (`configuracoes`).
- Mínimo de 3 fotos.
- Telefone digitado no formulário público só entra em regra automática depois que o número responder.
- Envio sem confirmação (tempo esgotado) não é repetido, para não duplicar.
- Acima de 30% abaixo da referência cadastrada pelo admin, o anúncio vai para revisão. Não há tabela FIPE integrada.

## LGPD e retenção
- Consentimento: data, origem e texto em `clientes_crm`. Opt-out guarda só o hash do telefone.
- Exportar e apagar: na ficha do cliente, com registro em `auditoria_acessos`.
- Retenção proposta (**ainda não automatizada**): dados do cliente até a exclusão; auditorias por 2 anos.

## Limitações conhecidas
- Telas de funil carregam até 1.000 clientes por vendedor.
- Não há tela para o lojista editar o perfil nem convidar funcionários.
- Confirmação de telefone é manual (SMS teria custo).
- Sem Content-Security-Policy ainda.
- O limite de abuso por IP depende de o proxy de produção preencher `x-real-ip`.
