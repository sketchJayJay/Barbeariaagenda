# Barbearia Suprema — v13.1

Agenda online com visual em preto, grafite e dourado, área de reservas clara e painel responsivo.

**[ATUALIZACAO-V13.md](ATUALIZACAO-V13.md)** explica a escolha entre Peterson Portes e David Damasceno, a nova tabela de preços, os valores editáveis no administrador e o agendamento de nevou pelo WhatsApp.

**[LEIA-PRIMEIRO.md](LEIA-PRIMEIRO.md)** explica a atualização no Coolify e a conservação do banco existente. Porta da agenda: **3000**.

**[WHATSAPP-CLIENTES.md](WHATSAPP-CLIENTES.md)** explica o fluxo **WhatsApp da barbearia → confirmação ao cliente**, a autorização por QR Code e a alternativa com API oficial.

- Escolha do barbeiro: Peterson Portes ou David Damasceno.
- David: quarta a sábado, das 17h às 21h; expediente individual ajustável no administrador.
- Nova tabela de preços, editável em Administrador → Preços.
- Agenda administrativa com filtro por profissional.
- Link para agendar nevou pelo WhatsApp abaixo dos serviços.
- Reservas, comprovante e agenda do celular.
- Nome e WhatsApp com DDD obrigatórios para confirmar novos agendamentos.
- Novo visual na página de reservas, painel do barbeiro, caixa e telas de acesso, com fonte incluída no projeto.
- Escolha direta entre Hoje, Amanhã e Outra data; horários passados ficam indisponíveis.
- Primeira vez e Já sou cliente visíveis, com busca pelo WhatsApp e resumo antes de confirmar.
- Fotos de referência dos serviços em cartões adaptados para celular.
- Agenda, financeiro, clientes e histórico de confirmações no painel.
- Fila persistente e verificação do número conectado na opção Evolution.
- As credenciais e a autorização real da conta ainda precisam ser configuradas.

`npm ci` · `npm test` · `npm start`

Mantenha a mesma `DATABASE_URL` e os volumes do PostgreSQL ao atualizar.
