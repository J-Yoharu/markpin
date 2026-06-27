# Segurança

## Relato responsável

Não publique vulnerabilidades com dados reais em uma issue pública. Utilize um Security Advisory privado no GitHub quando o repositório estiver publicado.

## Modelo de ameaça resumido

- Markdown importado pode ser malicioso: o preview é sanitizado.
- Respostas de IA não são confiáveis: ações passam por schema estrito.
- A extensão não executa código contido em respostas.
- Operações destrutivas não fazem parte do protocolo.
- Notas sensíveis são bloqueadas antes de qualquer operação de IA.
- Conflitos de revisão impedem substituições silenciosas.
- Scripts remotos são proibidos na extensão.

## Dependências

Consulte `docs/DEPENDENCY_SECURITY.md`.
