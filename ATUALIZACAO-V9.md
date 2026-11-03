# Atualização 9 — cadastro claro e agendamento para hoje

## O que mudou para o cliente

- A agenda abre em **Hoje** e mostra apenas horários livres que ainda não começaram, pelo horário de Brasília.
- **Hoje**, **Amanhã** e **Outra data** ficam visíveis. Outra data abre o campo de calendário do aparelho; os botões permitem voltar diretamente para hoje ou amanhã.
- A data selecionada aparece por extenso junto dos horários e também no resumo da reserva.
- Quando não há mais vagas hoje, a tela explica a situação e oferece **Ver horários de amanhã**.
- Em **Primeira vez**, o cliente informa nome e WhatsApp. O cadastro é feito junto com a confirmação, sem uma etapa separada.
- Em **Já sou cliente**, ele informa o WhatsApp e toca em **Buscar cadastro**. O sistema preenche nome e aniversário, quando disponíveis.
- Se o número não estiver cadastrado, a tela oferece continuar como novo cliente, preservando o WhatsApp digitado.
- A opção de agendar somente com nome continua disponível, com indicação de que não haverá confirmação pelo WhatsApp.
- Antes de confirmar, o cliente confere serviço, dia, horário e valor, com opção de alterar a escolha.

## Como atualizar o sistema instalado

1. Substitua os arquivos do código no **mesmo repositório e na mesma aplicação** da agenda. Envie o conteúdo da pasta `Barbeariaagenda-main` para a raiz já usada no repositório, sem criar outra pasta dentro dela.
2. Inclua a pasta `lib`, principalmente o novo `lib/booking-time.js`, e toda a pasta `public`, incluindo `agendamento.css`, as fotos e `app.js`. Inclua também `server.js`, `package.json` e `package-lock.json`.
3. Preserve a `DATABASE_URL`, as senhas, as variáveis do WhatsApp e o volume do PostgreSQL. A atualização não exige trocar nem apagar o banco.
4. Faça **Redeploy da aplicação da agenda** no Coolify. A porta continua **3000**. O serviço Evolution já instalado continua o mesmo.
5. Confira `version: "9.0.0"` em `/api/health` e recarregue a página de reservas.

## Regras preservadas

Os serviços, os preços, as durações e o expediente continuam iguais. O serviço precisa terminar dentro do expediente configurado. O bloqueio de reservas simultâneas, a confirmação sem duplicidade e a verificação de reserva ativa do cliente continuam funcionando.

O novo relógio usa São Paulo independentemente do fuso configurado no celular. A conferência do horário também acontece no servidor, após a trava da reserva no banco; alterar o calendário do navegador não libera horários passados.

As fotos dos serviços, o painel, o financeiro e o envio de confirmação ao cliente continuam disponíveis. A autorização real da conta do WhatsApp permanece no painel da agenda.

`npm test` verifica o relógio e os formatos da integração. Os testes de navegação e de reservas desta atualização são executados separadamente em um banco isolado, sem criar agendamentos no sistema em produção nem enviar mensagens reais.
