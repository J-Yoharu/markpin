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


## notes.upsertExternal

Mantém uma única nota vinculada a uma fonte externa. É usado por sincronização de conversas, pesquisas, caixa diária e sessões de navegador.

```json
{
  "protocol": "markpin-action/v1",
  "id": "upsert-chatgpt-conversation-123",
  "operation": "notes.upsertExternal",
  "execution": "auto",
  "actor": {
    "type": "extension",
    "client": "chatgpt-web",
    "conversationId": "conversation-123"
  },
  "input": {
    "source": {
      "type": "chatgpt-conversation",
      "id": "conversation-123",
      "url": "https://chatgpt.com/c/conversation-123"
    },
    "title": "Planejamento do MarkPin",
    "content": "# Planejamento do MarkPin\n\n...",
    "tags": ["chatgpt", "conversa"],
    "folder": "Conversas/ChatGPT",
    "mode": "replace"
  }
}
```

A aplicação procura uma nota com a mesma combinação `source.type + source.id`. Se encontrar, cria snapshot e atualiza; caso contrário, cria a nota. Notas sensíveis ou bloqueadas para IA rejeitam a operação.
