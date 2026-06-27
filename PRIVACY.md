# Privacidade

O MarkPin não possui backend, conta de usuário, analytics ou telemetria no MVP.

## Aplicação web

Notas, histórico e configurações são armazenados no navegador por IndexedDB e OPFS. O usuário pode exportar ou apagar esses dados usando o próprio aplicativo ou limpando os dados do site.

## PWA

O Service Worker armazena somente os arquivos estáticos necessários para uso offline. Ele não envia notas para servidores.

## Extensão

O MarkPin Companion guarda localmente:

- endereço do MarkPin;
- integrações habilitadas;
- ações pendentes.

A extensão só solicita acesso ao ChatGPT quando o usuário ativa essa integração. Ela não lê cookies, histórico, senhas, câmera, microfone ou localização.

Notas sensíveis não podem ser enviadas para a extensão por design.
