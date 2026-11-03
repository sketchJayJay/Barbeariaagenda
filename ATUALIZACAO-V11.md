# Atualização 11 — WhatsApp obrigatório

A opção de agendar sem WhatsApp foi removida. O cliente precisa informar nome e WhatsApp com DDD para confirmar um novo agendamento. A validação acontece tanto no formulário quanto no servidor.

O visual da versão 10, as fotos, a escolha de datas e a busca de clientes cadastrados continuam iguais. A atualização não apaga reservas nem cadastros anteriores.

## Como aplicar

1. Substitua os arquivos do código no mesmo repositório da agenda. Inclua `public/index.html`, `public/app.js`, `server.js`, `package.json` e `package-lock.json` deste pacote, mantendo as demais pastas do projeto.
2. Preserve a mesma `DATABASE_URL`, as senhas, as variáveis do WhatsApp e o volume do PostgreSQL.
3. Faça **Redeploy da aplicação da agenda** no Coolify. A porta continua **3000**.
4. Confira a versão **11.0.0** em `/api/health` e recarregue a página de reservas. O novo endereço do script identifica a atualização para o navegador.
