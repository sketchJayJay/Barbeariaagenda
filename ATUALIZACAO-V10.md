# Atualização 10 — visual preto, grafite e dourado

## O novo visual

- O verde foi retirado da interface. O fundo usa preto e grafite, com detalhes em dourado e tons claros na reserva.
- A entrada da agenda tem foto de referência, nova composição, títulos maiores e um botão direto para reservar.
- Os cartões de serviço têm fundo claro, preços com mais contraste e marcação visível da opção selecionada.
- Hoje, Amanhã, Outra data, horários livres e identificação do cliente seguem o novo visual.
- A área do barbeiro, o financeiro, o caixa independente e os dois acessos também foram atualizados.
- A fonte Manrope e sua licença estão dentro do projeto; não é necessário carregar fontes de um site externo.

## Aplicar na instalação atual

1. Envie o conteúdo da pasta `Barbeariaagenda-main` deste ZIP para a raiz do **mesmo repositório** usado na aplicação da agenda.
2. Inclua toda a pasta `public`, principalmente o novo `visual.css`, a pasta `assets/fonts`, as fotos e os arquivos HTML. Os estilos recebem a identificação `v=10` para o navegador buscar a atualização.
3. Mantenha `server.js`, `package.json`, `package-lock.json`, `Dockerfile` e a pasta `lib` do pacote. A porta permanece **3000**.
4. Preserve a `DATABASE_URL`, as senhas, as variáveis da integração do WhatsApp e o volume do PostgreSQL. Não é necessário recriar o banco nem o serviço Evolution.
5. Faça **Redeploy da aplicação da agenda** no Coolify. Confira `version: "10.0.0"` em `/api/health` e abra novamente a página de reservas.

## Funcionamento

Esta atualização altera a apresentação. Continuam disponíveis os agendamentos para hoje em horários futuros, os cadastros existentes, a busca pelo WhatsApp, o comprovante, as fotos dos serviços, a agenda do barbeiro e o financeiro. Os serviços, valores, durações e configurações de conexão continuam iguais.

As fotos permanecem identificadas como referências ilustrativas. A licença da fonte está em `public/assets/fonts/MANROPE-LICENSE.txt`.
