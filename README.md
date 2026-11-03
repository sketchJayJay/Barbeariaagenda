# Barbearia Suprema — v11

Agenda online com visual em preto, grafite e dourado, área de reservas clara e painel responsivo.

**[ATUALIZACAO-V11.md](ATUALIZACAO-V11.md)** explica a atualização que torna o WhatsApp obrigatório para novas reservas.

**[LEIA-PRIMEIRO.md](LEIA-PRIMEIRO.md)** explica a atualização no Coolify e a conservação do banco existente. Porta da agenda: **3000**.

**[WHATSAPP-CLIENTES.md](WHATSAPP-CLIENTES.md)** explica o fluxo **WhatsApp da barbearia → confirmação ao cliente**, a autorização por QR Code e a alternativa com API oficial.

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
