# Recursos do MarkPin Companion 0.3.0

## Sincronização de conversas

- Ativada individualmente por conversa.
- Mantém uma única nota por `conversationId`.
- Substitui a versão sincronizada mais antiga e cria histórico no MarkPin.
- Permite incluir mensagens do usuário, do ChatGPT ou ambas.
- Continua após recarregar a página.
- Quando o MarkPin está fechado, mantém somente a ação mais recente da conversa.

## Web Clipper

A captura pode ser iniciada pelo painel, menu de contexto ou atalho.

- Página completa em Markdown.
- Texto selecionado.
- Link.
- Imagem ou vídeo.
- Citação com URL e horário.
- Captura especializada para snippet, erro/log, comando ou ADR.

## Caixa diária

Quando habilitada, capturas rápidas são agrupadas em uma nota por dia:

```text
Caixa de entrada — AAAA-MM-DD
```

A nota é atualizada por `notes.upsertExternal`, evitando duplicações.

## Pesquisa

- Inicia uma sessão nomeada.
- Adiciona seleção ou página atual como fonte.
- Mantém URL, título, trecho e horário.
- Sincroniza todas as fontes em uma única nota.

## Workspaces de abas

- Salva as abas HTTP/HTTPS da janela atual.
- Cria uma nota Markdown com os links.
- Permite restaurar as abas posteriormente.
- A permissão `tabs` é solicitada somente ao usar o recurso.

## Receitas

Receitas padrão:

- Registrar decisão.
- Registrar bug.
- Criar ADR.
- Criar tarefa.

O usuário também pode criar receitas com nome, pasta e tags próprios.

## Busca de notas

O MarkPin envia à extensão apenas o índice das notas permitidas:

- ID.
- Título.
- Pasta.
- Tags.
- Trecho inicial.
- Fonte externa opcional.

O conteúdo completo não é armazenado pela extensão. Digite `mp` na barra de endereços do Chrome para pesquisar.

## Fluxo com IA

No MarkPin, o botão **Trabalhar com IA** envia a nota não sensível para o campo do ChatGPT, sem enviar automaticamente a mensagem. O prompt solicita uma ação `notes.replace` com revisão-base. A resposta pode ser revisada e aplicada pela AI Inbox.

## Atalhos

- `Ctrl+Shift+M`: painel lateral.
- `Ctrl+Shift+N`: nota rápida.
- `Ctrl+Shift+S`: seleção atual.
- `Ctrl+Shift+A`: página atual.

O usuário pode remapear em `chrome://extensions/shortcuts`.
