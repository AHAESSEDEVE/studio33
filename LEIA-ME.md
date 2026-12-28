# Como iniciar no Antigravity

1. Descompacte o ZIP. Abra a pasta **EstudioVideo** no Antigravity. Os arquivos deste kit precisam estar na raiz do projeto aberto. A pasta oculta .agents inclui uma skill local opcional.
2. No chat do agente, envie a instrução abaixo. Mantenha disponíveis o terminal e a edição dos arquivos do projeto. As proteções de permissões do seu ambiente continuam valendo.

> Leia PROMPT_ANTIGRAVITY.md inteiro e execute agora a implementação neste workspace. Aproveite os JSON em config/ e exemplos/. Comece pelo piloto offline loja-001, valide os MP4 com FFmpeg e continue até os testes do painel e do publicador. Não pare no planejamento. Registre o progresso em ESTADO.md. Mantenha gastos externos em zero e publicações em simulação durante o desenvolvimento.

3. Se a sessão for interrompida, envie a frase a seguir.

> Releia PROMPT_ANTIGRAVITY.md e ESTADO.md, confira os arquivos e testes já existentes e retome a primeira etapa incompleta. Preserve o que funciona. Continue até concluir a lista de entrega ou identificar uma dependência externa específica.

## O que já está nesta pasta

- PROMPT_ANTIGRAVITY.md contém a especificação completa. Ele também pode ser usado sozinho.
- config/perfis.json reúne oito perfis e 24 ideias de episódio.
- config/canais.json contém 16 referências editoriais. Nenhuma delas é um destino para upload.
- config/padrao.json define o início local em português com custos externos bloqueados.
- exemplos/loja-001.json traz um roteiro original, sete cenas e as contas do exemplo.
- tools/conferir-kit.mjs verifica as configurações com o Node.js sem instalar pacotes nem acessar a rede.
- AGENTS.md e a pasta .agents/skills orientam o trabalho do Antigravity.

## Como conferir o kit

Na raiz extraída, rode `node tools/conferir-kit.mjs` se desejar. O Antigravity também recebe a instrução de fazer essa validação. Esse teste verifica os dados iniciais. Os comandos `./estudio` serão criados pelo agente.

## Como colocar em produção

Depois de verificar o piloto local, configure os provedores que quiser usar e os respectivos limites de custo. Conecte seu canal pelo fluxo oficial do YouTube e confirme o ID. Autorize no painel a versão final de cada vídeo ou lote com os horários desejados. O publicador deve então tratar envio e agendamento sozinho. Para recriar seu próprio vídeo, forneça o arquivo original com as permissões de uso, inclusive da trilha e da voz.

O kit não contém a aplicação construída, chaves, imagens de terceiros, modelos de voz, cópias de repositórios nem credenciais. A primeira instalação de componentes e modelos pode precisar de internet. As integrações externas dependem de acesso e configuração. A geração de um filme autoral por um computador sem serviços pagos depende dos recursos instalados e da pauta escolhida.
