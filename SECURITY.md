# Segurança

## Relato responsável

Não publique vulnerabilidades com dados reais em uma issue pública. Utilize um Security Advisory privado no GitHub quando o repositório estiver publicado.

## Modelo de ameaça resumido

- Markdown importado pode ser malicioso: o preview é sanitizado.
- Respostas de IA não são confiáveis: ações passam por schema Zod estrito.
- A extensão nunca executa código contido em respostas ou páginas capturadas.
- Operações destrutivas não fazem parte do protocolo.
- Notas sensíveis são bloqueadas antes de qualquer integração com IA.
- Conflitos de revisão impedem substituições silenciosas.
- Sincronizações externas usam `source.type + source.id` e criam snapshots antes de substituir.
- Scripts remotos, `eval` e `new Function` são proibidos na extensão.
- Permissões de ChatGPT, abas e notificações são opcionais e solicitadas no momento de uso.
- O Companion recebe somente um índice seguro de notas não sensíveis; o conteúdo completo permanece no MarkPin.
- URLs configuradas pelo usuário aceitam somente HTTP/HTTPS.

## Dependências

Consulte `docs/DEPENDENCY_SECURITY.md`.
