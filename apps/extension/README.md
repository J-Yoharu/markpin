# MarkPin Companion — BETA

A extensão faz parte do mesmo repositório do MarkPin e funciona como uma ponte local entre navegação, ChatGPT e a aplicação web/PWA.

## Recursos da versão 0.3.0

- Painel lateral com navegação expandida ou somente ícones.
- Interface com tamanhos normal, grande e extra grande.
- Tema claro, escuro ou do sistema.
- Endereço padrão do MarkPin configurável no build e sobrescrevível pelo usuário.
- Sincronização por conversa do ChatGPT em uma única nota.
- Captura de respostas, seleções, páginas, links, imagens e vídeos.
- Caixa de entrada diária opcional.
- Sessões de pesquisa com fontes acumuladas em uma nota.
- Workspaces de abas salvos e restauráveis.
- Busca de notas com a palavra-chave `mp` na barra de endereços.
- Receitas de captura padrão e personalizadas.
- Capturas para desenvolvedores: snippet, erro/log, comando e ADR.
- Atalhos de teclado.
- Fluxo MarkPin → ChatGPT → ação revisável no MarkPin.
- Notificações opcionais apenas para falhas ou itens que exigem atenção.

## Código-fonte

```text
apps/extension/
├── manifest.template.json
├── public/icons/
├── src/background/
├── src/content/
├── src/shared/
└── src/sidepanel/
```

O build compartilha o protocolo localizado em `packages/protocol` e gera todos os arquivos executáveis dentro de `dist/extension`. Nenhum JavaScript remoto é baixado ou executado.

## Configuração do build

```env
MARKPIN_DEFAULT_URL=https://SEU_USUARIO.github.io/SEU_REPOSITORIO/
MARKPIN_WEB_MATCH=https://SEU_USUARIO.github.io/SEU_REPOSITORIO/*
```

- `MARKPIN_DEFAULT_URL`: endereço inicial mostrado no Companion.
- `MARKPIN_WEB_MATCH`: origem autorizada no manifesto e no content script da ponte.

O usuário pode trocar o endereço do MarkPin nas configurações da extensão depois da instalação.

## Instalação local para testes

```bash
npm run install:safe
MARKPIN_DEFAULT_URL="http://localhost:5173/" \
MARKPIN_WEB_MATCH="http://localhost/*" \
npm run build:extension
```

No Chrome:

1. Abra `chrome://extensions`.
2. Ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação**.
4. Selecione `dist/extension`.
5. Abra o MarkPin pelo menos uma vez.
6. Abra o painel lateral da extensão.
7. Em **Conversas**, habilite a permissão do ChatGPT.

## Sincronizar uma conversa

1. Abra uma conversa em `chatgpt.com`.
2. Clique em **Sincronizar com MarkPin**, exibido no canto inferior direito.
3. A extensão cria ou atualiza uma única nota vinculada ao ID da conversa.
4. Novas mensagens substituem a versão sincronizada sem gerar duplicatas.
5. Use o mesmo botão para pausar.

Se o MarkPin estiver fechado, a última versão da conversa fica como ação pendente e é aplicada automaticamente quando o site for aberto.

## Atalhos

- `Ctrl+Shift+M`: abrir o painel do Companion.
- `Ctrl+Shift+N`: abrir nota rápida.
- `Ctrl+Shift+S`: salvar a seleção atual.
- `Ctrl+Shift+A`: capturar a página atual.

Os atalhos podem ser alterados em `chrome://extensions/shortcuts`.

## Barra de endereços

Digite:

```text
mp nome da nota
```

Selecione um resultado para abrir a nota diretamente no MarkPin.

## Atualização local

Após alterar o código:

```bash
npm run build:extension
```

Depois, abra `chrome://extensions` e clique em **Recarregar** no cartão da extensão.

## Publicação não listada

```bash
MARKPIN_DEFAULT_URL="https://SEU_USUARIO.github.io/SEU_REPOSITORIO/" \
MARKPIN_WEB_MATCH="https://SEU_USUARIO.github.io/SEU_REPOSITORIO/*" \
npm run build:extension
npm run package:extension
```

Envie `dist/markpin-companion-beta.zip` para o item existente na Chrome Web Store e selecione visibilidade **Unlisted**.

Depois da publicação, configure no build do site:

```env
VITE_COMPANION_URL=https://chromewebstore.google.com/detail/markpin-companion/ID_DA_EXTENSAO
```

## Permissões

Permanentes:

- `storage`: configurações, índice seguro, filas e workspaces.
- `contextMenus`: capturas pelo botão direito.
- `sidePanel`: interface lateral.
- `scripting` e `activeTab`: capturas solicitadas pelo usuário.

Opcionais:

- `https://chatgpt.com/*`: somente após ativar a integração.
- `tabs`: somente ao salvar/restaurar workspaces.
- `notifications`: somente após ativar notificações.

## Segurança

- Manifest V3.
- Sem `eval`, `new Function` ou código remoto.
- O site é o único dono do conteúdo completo das notas.
- A extensão recebe apenas o índice de notas não sensíveis.
- Notas sensíveis não aparecem na busca, no Omnibox nem no painel.
- Ações destrutivas não fazem parte do protocolo.
- Atualizações completas exigem revisão-base.
