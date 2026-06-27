# Validação da entrega

Executado em 27 de junho de 2026 para a versão `0.3.0`.

## Aprovado

- `npm outdated`: nenhuma dependência direta desatualizada.
- `npm run security:scripts`: nenhuma dependência instalada declara `preinstall`, `install` ou `postinstall`.
- `npm audit --audit-level=high`: 0 vulnerabilidades.
- Instalação limpa com `npm ci --ignore-scripts --no-audit --no-fund`: 417 pacotes instalados em aproximadamente 4 segundos.
- `npm run typecheck`: aprovado com TypeScript 6.
- `npm run test`: 3 testes aprovados.
- `npm run build:web`: aprovado; manifesto, PWA e Service Worker gerados.
- `npm run build:extension`: aprovado; Manifest V3, background, adaptador ChatGPT, ponte e side panel gerados.
- `npm run package:extension`: ZIP da extensão gerado.
- Manifesto da extensão validado como JSON, versão `0.3.0`, sem placeholders restantes.
- Busca por `eval`, `new Function`, `importScripts(https)` e scripts HTTP remotos: nenhum resultado.
- Integridade do ZIP da extensão aprovada por `unzip -t`.
- Empacotamento de validação com `chromium --pack-extension` concluído com exit code 0 e sem erro de manifesto; a chave temporária gerada foi removida.
- Somente `.github/workflows/pages.yml` permanece habilitado.

## Funcionalidades validadas por build e tipos

- Menu do Companion expandido ou compacto com preferência persistente.
- Interface normal, grande ou extra grande e temas claro/escuro/sistema.
- URL padrão da extensão configurável por `MARKPIN_DEFAULT_URL`, lida de `.env`, `.env.local` ou do ambiente do processo.
- Sincronização incremental de uma conversa em uma única nota por fonte externa.
- Web Clipper, caixa diária, pesquisas, workspaces de abas e receitas.
- Omnibox `mp` e atalhos de teclado.
- Índice seguro de notas não sensíveis.
- Fluxo MarkPin → ChatGPT → ação `notes.replace` revisável.
- Capturas especializadas para snippets, erros, comandos e ADRs.
- PWA instalável, PiP e atualização controlada do Service Worker.

## Observações

- `npm audit signatures` não concluiu neste ambiente porque `tuf-repo-cdn.sigstore.dev` retornou erro DNS `EAI_AGAIN`; nenhuma assinatura foi marcada como inválida.
- O npm exibe avisos de depreciação para dependências transitivas do Workbox. Elas não são dependências diretas e o `npm audit` informa 0 vulnerabilidades.
- O build web informa um chunk principal próximo de 984 kB antes de gzip. Code splitting permanece como otimização posterior.
- O teste funcional final da extensão deve ser feito em Chrome desktop, pois o container não oferece uma sessão gráfica Chrome confiável.
