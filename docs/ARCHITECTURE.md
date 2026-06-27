# Arquitetura

## Princípios

1. O site é a fonte de verdade.
2. A extensão não mantém uma cópia permanente das notas.
3. Dados sensíveis nunca atravessam a ponte da extensão.
4. Toda entrada externa é tratada como dado não confiável.
5. O produto deve continuar útil sem extensão e sem instalação PWA.

## Camadas

### Interface web

React coordena biblioteca, editor, preview, histórico, configurações, AI Inbox e PiP. CodeMirror mantém o texto sem depender do DOM do preview.

### Persistência

- `notes`: metadados no IndexedDB.
- `notes/{id}.md`: conteúdo no OPFS.
- `history/{noteId}/{historyId}.md`: snapshots no OPFS.
- fallback de conteúdo no IndexedDB quando OPFS não está disponível.

As gravações críticas usam Web Locks quando suportado. Broadcast Channel informa outras abas sobre alterações.

### Busca

A thread principal prepara documentos e envia a consulta para `search.worker.ts`. O próximo estágio será manter um índice incremental persistido.

### Preview

`marked` transforma Markdown em HTML. `DOMPurify` remove scripts, iframes, eventos inline e outros elementos perigosos.

### PiP

A janela Document Picture-in-Picture compartilha o processo da página principal. O conteúdo é salvo pelo mesmo repositório. Quando indisponível, uma popup é usada como fallback.

### Extensão

O service worker mantém apenas:

- URL conhecida do MarkPin;
- permissões habilitadas;
- fila de ações pendentes.

O content script do ChatGPT captura respostas e gera ações. O bridge no site troca mensagens com a página somente quando encontra `<meta name="markpin-app">`.
