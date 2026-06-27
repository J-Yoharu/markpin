# Privacidade

O MarkPin não possui backend próprio, conta de usuário, analytics ou telemetria.

## Aplicação web/PWA

Notas, histórico e configurações são armazenados no navegador por IndexedDB e OPFS. O Service Worker armazena somente os arquivos estáticos necessários para uso offline. O usuário pode exportar ou apagar os dados usando o aplicativo ou limpando os dados do site.

## MarkPin Companion

A extensão guarda localmente:

- endereço do MarkPin;
- preferências visuais e de captura;
- ações pendentes;
- índice de notas não sensíveis, sem o conteúdo completo;
- configurações de sincronização das conversas;
- sessões de pesquisa;
- workspaces de abas;
- receitas personalizadas;
- itens temporários da caixa diária.

### Acesso ao ChatGPT

A permissão para `chatgpt.com` é opcional e solicitada somente quando o usuário ativa a integração. Quando uma conversa é sincronizada, o texto visível das mensagens selecionadas pelo usuário é convertido para Markdown e enviado localmente ao MarkPin. Não existe servidor intermediário do projeto.

### Captura de páginas

A extensão acessa a página atual somente após uma ação explícita, como clicar em **Capturar página**, usar um atalho ou um item do menu de contexto. Ela pode ler título, URL, seleção e conteúdo principal para gerar Markdown.

### Workspaces e notificações

- A permissão `tabs` é solicitada somente ao salvar ou restaurar um workspace de abas.
- A permissão `notifications` é solicitada somente ao ativar notificações.

A extensão não lê cookies, senhas, histórico completo, câmera, microfone ou localização.

## Notas sensíveis

Notas sensíveis não são enviadas à extensão. Elas não aparecem no índice, na busca do painel, no Omnibox nem nas notas relacionadas à página.
