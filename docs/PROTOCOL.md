# MarkPin Action Protocol v1

O protocolo é deliberadamente pequeno. Ele representa intenção, não código executável.

## Envelope

```json
{
  "protocol": "markpin-action/v1",
  "id": "action-UUID",
  "createdAt": "ISO-8601",
  "operation": "notes.create",
  "actor": {
    "type": "ai",
    "client": "chatgpt-web",
    "claimedModel": "opcional"
  },
  "reason": "opcional"
}
```

O nome do modelo é apenas declarado pelo cliente e não prova identidade.

## Operações

### notes.create

Cria uma nota normal. Sensibilidade não pode ser definida pela ação.

### notes.append

Acrescenta conteúdo a uma nota existente. Pode fornecer `baseRevision`.

### notes.replace

Substitui conteúdo e exige `baseRevision`. O MarkPin retorna conflito se o documento mudou.

### notes.addTags

Adiciona tags sem remover as existentes.

## Operações intencionalmente ausentes

- exclusão;
- esvaziar lixeira;
- remover histórico;
- alterar sensibilidade;
- alterar permissões de IA;
- importar ou substituir biblioteca.

## Limites

- título: 240 caracteres;
- conteúdo de criação/substituição: 10 MB;
- append: 5 MB;
- até 30 tags;
- nenhuma propriedade desconhecida é transformada em execução.
