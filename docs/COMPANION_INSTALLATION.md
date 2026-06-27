# Instalação e atualização do MarkPin Companion

## Para usuários finais

A versão beta é distribuída como uma extensão **não listada** na Chrome Web Store. Ela não aparece na busca pública, mas pode ser instalada por qualquer pessoa que possua o link direto.

O link aparece no MarkPin quando `VITE_COMPANION_URL` estiver configurada durante o build.

```env
VITE_COMPANION_URL=https://chromewebstore.google.com/detail/markpin-companion/ID_DA_EXTENSAO
```

Fluxo:

1. Abra o MarkPin.
2. Clique em **Instalar Companion** no topo, na Caixa da IA ou nas Configurações.
3. Na Chrome Web Store, clique em **Adicionar ao Chrome**.
4. Confirme em **Adicionar extensão**.
5. Volte ao MarkPin e abra o painel lateral do Companion.

## Para desenvolvimento

```bash
npm run install:safe
npm run build:extension
```

Carregue `dist/extension` em `chrome://extensions` usando **Carregar sem compactação**.

## Atualizações

- Instalação pela loja: atualização automática após a nova versão ser aprovada.
- Instalação local: execute novamente `npm run build:extension` e clique em **Recarregar** em `chrome://extensions`.

Consulte também [`apps/extension/README.md`](../apps/extension/README.md) e [`CHROME_WEB_STORE.md`](CHROME_WEB_STORE.md).
