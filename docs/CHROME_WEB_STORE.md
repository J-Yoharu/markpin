# Publicação não listada na Chrome Web Store

## Preparação

1. Publique o site e confirme a URL final do GitHub Pages.
2. Gere a extensão com o match exato:

```bash
MARKPIN_WEB_MATCH="https://USUARIO.github.io/REPOSITORIO/*" npm run build:extension
npm run package:extension
```

3. Depois de obter a URL não listada, configure o site com `VITE_COMPANION_URL` e publique novamente:

```env
VITE_COMPANION_URL=https://chromewebstore.google.com/detail/markpin-companion/ID_DA_EXTENSAO
```

No GitHub Pages, use uma variável de Actions com o mesmo nome.

4. Teste o ZIP em um perfil limpo do Chrome.
5. Confirme que `manifest.json` não contém curingas além do necessário.
6. Revise `PRIVACY.md` e a justificativa das permissões.

## Configuração da loja

- Nome: `MarkPin Companion — BETA`.
- Visibilidade: `Unlisted`.
- Categoria: produtividade.
- Idioma principal: português do Brasil.
- Site oficial: URL do GitHub Pages.
- Página de suporte: Issues do repositório.

## Justificativas

- `storage`: configurações e fila de ações pendentes.
- `contextMenus`: salvar seleção e página.
- `sidePanel`: interface do Companion.
- `scripting`: registrar o adaptador somente depois da permissão do usuário.
- `activeTab`: ações explícitas na aba atual.
- host do MarkPin: comunicação com a aplicação oficial.
- `chatgpt.com` opcional: adicionar o botão de captura às respostas.

## Revisão

Inclua um roteiro curto para o revisor:

1. Instalar a extensão.
2. Abrir o MarkPin.
3. Abrir o side panel.
4. Habilitar ChatGPT.
5. Abrir uma conversa e clicar em “Salvar no MarkPin”.
6. Voltar ao MarkPin e aplicar a ação na AI Inbox.
