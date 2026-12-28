# Guia de Publicação Segura no YouTube

## Padrões de Segurança Ativos

Por padrão, o sistema inicia com:
- `mode = "dry_run"`
- `privacy = "private"`
- `auto_publish = false`
- `paid_budget_brl = 0`
- `network_media_import = false`
- `allow_external_ai = false`
- Nenhum canal de destino conectado (`routes = {}`).

## Diferença entre os estados de envio

1. **envio / arquivo enviado**: bytes transferidos em sessão retomável; vídeo permanece `private`.
2. **processando**: YouTube processando codecs/SD/HD; acompanhamento por `videos.list`.
3. **privado**: vídeo confirmado remoto como privado.
4. **agendado**: vídeo `private` com `status.publishAt` em UTC futuro (exibido no painel em `America/Sao_Paulo`).
5. **publicado**: visibilidade alterada ou horário agendado atingido com confirmação remota.
6. **pausado_incerto**: timeout após o último bloco; o sistema bloqueia reenvio cego e exige reconciliação da sessão remota.

## Configuração OAuth 2.0 (Aplicativo Instalado)

1. Crie um projeto no Google Cloud Console e habilite **YouTube Data API v3** (e **YouTube Analytics API** se desejar métricas).
2. Configure a tela de consentimento OAuth e crie uma credencial **App para computador (Installed app)**.
3. Preencha apenas localmente (nunca no Git nem no chat): `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` e `YOUTUBE_REDIRECT_URI=http://127.0.0.1:4318/oauth2callback` no cofre seguro.
4. Escopos mínimos incrementais:
   - `youtube.upload` (upload de vídeos)
   - `youtube.readonly` (confirmar ID e nome do canal de destino)
   - `youtube.force-ssl` (somente se enviar legendas)
   - `yt-analytics.readonly` (somente para métricas 48h/7d/28d)
5. O módulo `src/youtube/oauth.ts` usa PKCE (`S256`) em loopback e nunca aceita canais listados em `config/canais.json` (16 referências editoriais).

## Consentimento, Hash e Revogação

- A ação **Autorizar lote** gera um registro vinculado a: `canal_destino_id`, `revisao`, SHA-256 de `master.mp4`, `vertical.mp4`, `capa-1.jpg`, `legendas.srt` e metadados canônicos.
- Alterar qualquer arquivo ou metadado após a aprovação **invalida automaticamente** a autorização.
- Autorizações emitidas pelo próprio gerador de conteúdo são rejeitadas.
- Se `publishAt` já passou no instante do envio, o envio é bloqueado (não publica imediatamente).
- Pausar a fila local **não desfaz** um agendamento já confirmado no YouTube; utilize a ação autorizada de cancelamento de agendamento remoto (mantém o vídeo privado sem apagá-lo).
- O piloto `loja-001` está marcado com `publicavel: false` e serve apenas para demonstração local.
