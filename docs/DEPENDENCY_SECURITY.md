# Segurança de dependências

## Política

- versões exatas no `package.json`;
- lockfile versionado e validado para usar somente `registry.npmjs.org`;
- instalação com `npm ci --ignore-scripts`;
- `.npmrc` com `ignore-scripts=true`;
- bloqueio de dependências que declarem `preinstall`, `install` ou `postinstall`;
- `npm audit --audit-level=high` no CI;
- `npm audit signatures` no CI;
- Dependabot semanal;
- nenhum pacote carregado por CDN.

## Verificação local

```bash
rm -rf node_modules
npm ci --ignore-scripts
npm run security:scripts
npm audit --audit-level=high
npm audit signatures
npm run typecheck
npm run test
npm run build
```

## Atualização de pacote

1. Consultar a versão estável.
2. Verificar mantenedor, repositório, licença, scripts e histórico recente.
3. Atualizar com versão exata.
4. Inspecionar o lockfile e rejeitar URLs de registries internos ou inesperados.
5. Repetir todas as verificações.
6. Comparar o tamanho e o conteúdo dos bundles.
