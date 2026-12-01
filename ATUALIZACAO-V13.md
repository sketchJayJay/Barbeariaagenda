# Atualização 13.2 — Barbeiros e preços

Na revisão 13.1, a seleção mostra apenas o título **Barbeiros** e os nomes **Peterson Portes** e **David Damasceno**. Os cartões usam fundo claro com nomes escuros, e o barbeiro selecionado fica destacado em fundo escuro com texto claro. O expediente continua disponível na etapa de escolha do horário.

Na revisão 13.2, foi corrigida a marcação do filtro **Barbeiro** que escondia a opção **Peterson Portes**. O seletor apresenta **Todos os barbeiros**, **Peterson Portes** e **David Damasceno**. Escolha Peterson para ver somente os atendimentos dele na data selecionada. As contagens e a previsão do dia acompanham o filtro, que continua aplicado ao trocar a data ou atualizar a agenda.

## Tabela atualizada

| Serviço | Valor |
| --- | ---: |
| Corte | R$ 40,00 |
| Corte + Sobrancelha | R$ 45,00 |
| Corte + Barba | R$ 50,00 |
| Corte + Pigmentação | R$ 60,00 |
| Corte + Barba + Pigmentação | R$ 70,00 |
| Barba | R$ 20,00 |

**Barba** mantém o valor anterior. **Corte + Barba** também mantém o valor anterior, pois não houve solicitação de reajuste para esse serviço. As durações continuam iguais.

O barbeiro pode alterar qualquer valor em **Administrador → Preços → Salvar preços**. A tabela é a mesma para os dois profissionais. Os valores ficam gravados no PostgreSQL, inclusive valores com centavos, e não são substituídos após reiniciar ou atualizar a aplicação.

Abaixo dos serviços, o cliente encontra **“Agende seu nevou pelo Whatsapp!☃️”**, com um link para o WhatsApp da barbearia. O link acompanha o número configurado no painel de WhatsApp.

## Escolha do barbeiro

O cliente escolhe o profissional e o serviço antes de consultar os horários:

- **Peterson Portes**, barbeiro. Mantém os dias e os horários que já estavam configurados na versão anterior. Na configuração inicial, domingo fechado e segunda a partir das 13h.
- **David Damasceno**, disponível inicialmente de **quarta a sábado, das 17h às 21h**.

As agendas são independentes. Peterson e David podem atender pessoas diferentes no mesmo horário; o sistema impede sobreposição de atendimentos para o mesmo barbeiro. O serviço inteiro precisa terminar dentro do expediente do profissional escolhido.

O nome do profissional aparece na reserva, no comprovante, em **Meus horários**, na agenda do administrador e nas mensagens de confirmação. Na API oficial do WhatsApp, o profissional acompanha o texto do serviço no modelo existente; a quantidade de campos do modelo continua a mesma.

## Administrador

- **Preços:** editar e salvar a tabela de serviços.
- **Horários:** escolher o barbeiro e alterar os dias, a abertura e o encerramento dele.
- **Agenda → Barbeiro:** ver todos os atendimentos ou filtrar por profissional.

## Agendamentos e dados anteriores

As reservas anteriores passam a identificar **Peterson Portes** como profissional. O preço combinado nessas reservas e os lançamentos financeiros anteriores são preservados. As configurações de expediente já salvas para o Peterson também são mantidas.

Os novos preços são aplicados a novas reservas. Se um cliente estiver com a página aberta e o preço mudar, o sistema mostra o novo valor e solicita que ele confirme novamente antes de criar a reserva. Uma tentativa repetida de confirmar uma reserva já criada retorna o mesmo agendamento, com o valor original.

Os padrões de preços e a agenda do David são gravados uma única vez. Depois, prevalece o que o administrador salvar. A atualização adiciona configurações e o vínculo do profissional às reservas, sem apagar tabelas, clientes, agendamentos ou financeiro.

## Atualização no Coolify

1. Envie os arquivos deste pacote para o mesmo repositório da agenda. Inclua as pastas completas `lib`, `public` e `tests`, além de `server.js`, `package.json`, `package-lock.json` e `Dockerfile`.
2. Mantenha a mesma `DATABASE_URL`, o volume do PostgreSQL, as senhas e as variáveis do WhatsApp. Não é necessário cadastrar novas variáveis.
3. Faça **Redeploy** da aplicação da agenda. A porta continua **3000**.
4. Confira a versão **13.2.0** em `/api/health` e recarregue as telas da agenda e do administrador.
5. Confira os preços e o expediente em **Preços** e **Horários**.

Este pacote contém o código da aplicação, sem os dados do banco de produção. Os testes de migração, reserva e persistência foram executados em uma base isolada.

## Validação

`npm test` verifica a tabela, centavos e valores inválidos, os profissionais, o expediente do David, os horários do Peterson, o relógio de São Paulo e as mensagens de confirmação.
