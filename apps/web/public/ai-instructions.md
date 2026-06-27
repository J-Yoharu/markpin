# MarkPin Action Protocol

Return actions inside a fenced code block labeled `markpin-action`. Use valid JSON and do not add executable JavaScript.

## Create note

```markpin-action
{
  "protocol": "markpin-action/v1",
  "id": "action-UUID",
  "createdAt": "2026-06-27T12:00:00.000Z",
  "operation": "notes.create",
  "actor": {
    "type": "ai",
    "client": "chat-name",
    "claimedModel": "optional-model"
  },
  "reason": "Why the note was created",
  "input": {
    "title": "Title",
    "content": "# Markdown content",
    "tags": ["tag"],
    "folder": "optional/folder"
  }
}
```

Updates must target an explicit note ID. Replacement requires the current `baseRevision`. Sensitive notes are never shared and cannot be targeted by AI actions.
