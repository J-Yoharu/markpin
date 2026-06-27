# Validação da entrega

Executado em 27 de junho de 2026 para a versão `0.2.0`.

## Aprovado

- `npm outdated`: nenhuma dependência direta desatualizada.
- `npm ci --ignore-scripts --no-audit --no-fund`: instalação concluída em pasta totalmente limpa.
- Lockfile: 469 artefatos resolvidos exclusivamente por `https://registry.npmjs.org/`; nenhum registry interno.
- `npm run security:scripts`: nenhuma dependência instalada declara `preinstall`, `install` ou `postinstall`.
- `npm audit --audit-level=high`: 0 vulnerabilidades.
- `npm run typecheck`: aprovado com TypeScript 6.
- `npm run test`: 2 testes aprovados.
- `npm run build:web`: aprovado; manifesto, PWA e Service Worker gerados.
- `npm run build:extension`: aprovado; Manifest V3, background, content scripts e side panel gerados.
- `npm run package:extension`: ZIP da extensão gerado.
- Manifesto da extensão validado como JSON, versão `0.2.0`, sem placeholders restantes.
- Busca por `eval`, `new Function` e scripts HTTP remotos no bundle: nenhum resultado.
- Integridade do ZIP da extensão: aprovada por `unzip -t`.
- PWA gerada com `standalone`, `window-controls-overlay`, atalhos e cache offline.

## Funcionalidades validadas por build e tipos

- Menu lateral compacto com preferência persistente.
- Temas claro, escuro e automático.
- Autocomplete de pastas e tags sem dependências adicionais.
- Link do Companion configurável por `VITE_COMPANION_URL`.
- Navegação, busca e criação de notas dentro do PiP.
- Abertura do PiP preservando a ativação do clique do usuário.
- PWA instalável e atualização controlada do Service Worker.

## Observações

- O npm exibe avisos de depreciação para `glob@11.1.0` e `source-map@0.8.0-beta.0`, dependências transitivas do `workbox-build` usado pela versão estável atual do `vite-plugin-pwa`. Nenhuma delas é dependência direta e o `npm audit` informa 0 vulnerabilidades.
- `npm audit signatures` pode depender da disponibilidade do endpoint do registry e permanece configurado para validação no CI.
- A execução visual automatizada pelo Chromium do container não conclui por limitações de D-Bus/network namespace. O teste visual final deve ser feito em Chrome desktop.
- O build web informa um chunk principal próximo de 981 kB antes de gzip. Code splitting do editor/preview permanece como otimização posterior e não impede o funcionamento.
