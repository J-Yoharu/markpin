# MarkPin Companion — BETA

A extensão faz parte do mesmo repositório do MarkPin e funciona como uma ponte local entre chats de IA e a aplicação web/PWA.

## Código-fonte

```text
apps/extension/
├── manifest.template.json
├── public/icons/
├── src/background/
├── src/content/
└── src/sidepanel/
```

O build compartilha o protocolo localizado em `packages/protocol` e gera todos os arquivos executáveis dentro de `dist/extension`. Nenhum JavaScript remoto é baixado ou executado.

## Instalação pela Chrome Web Store

Quando a extensão não listada estiver publicada, configure no build do site:

```env
VITE_COMPANION_URL=https://chromewebstore.google.com/detail/markpin-companion/ID_DA_EXTENSAO
```

No GitHub Pages, crie a variável de repositório `VITE_COMPANION_URL` em:

```text
Settings → Secrets and variables → Actions → Variables
```

O site passa a mostrar o botão **Instalar Companion**, que abre diretamente a página não listada da Chrome Web Store.

## Instalação local para testes

```bash
npm run install:safe
npm run build:extension
```

No Chrome:

1. Abra `chrome://extensions`.
2. Ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação**.
4. Selecione a pasta `dist/extension`.
5. Abra o MarkPin e depois o painel lateral da extensão.

## Atualização local

Após alterar o código:

```bash
npm run build:extension
```

Depois, abra `chrome://extensions` e clique em **Recarregar** no cartão da extensão.

## Atualização pela Chrome Web Store

1. Atualize a versão em `package.json`.
2. Gere o pacote para a URL final do MarkPin:

```bash
MARKPIN_WEB_MATCH="https://SEU_USUARIO.github.io/SEU_REPOSITORIO/*" npm run build:extension
npm run package:extension
```

3. Envie `dist/markpin-companion-beta.zip` como nova versão no painel da Chrome Web Store.
4. Depois da aprovação, o Chrome atualiza automaticamente as instalações existentes.

## Segurança

- Manifest V3.
- Sem `eval`, `new Function` ou código remoto.
- Permissão do ChatGPT solicitada apenas quando o usuário ativa a integração.
- O site é o único dono das notas.
- A extensão mantém somente configurações e ações pendentes.
- Notas sensíveis são bloqueadas no repositório local da aplicação.
