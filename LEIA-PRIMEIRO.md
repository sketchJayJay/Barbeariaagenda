# Suprema — Barbeiros e preços, versão 13

A versão 13 adiciona a escolha entre **Peterson Portes** e **David Damasceno**. David atende inicialmente de quarta a sábado, das **17h às 21h**, e os horários de cada barbeiro podem ser alterados no painel. A nova tabela fica em **Administrador → Preços**, com edição dos valores para reservas futuras. O link de nevou aparece abaixo dos serviços. Leia [ATUALIZACAO-V13.md](ATUALIZACAO-V13.md).

A versão 12 bloqueia novas reservas aos domingos e libera a segunda-feira a partir das 13h. O administrador pode alterar os dias de atendimento, a abertura e o encerramento em **Horários**. As mudanças ficam gravadas no banco e não excluem agendamentos existentes. Leia [ATUALIZACAO-V12.md](ATUALIZACAO-V12.md).

O sistema continua em Node.js + PostgreSQL, pronto para o Coolify, na **porta 3000**.

Na versão 11, a opção de agendar sem WhatsApp foi retirada. Novas reservas exigem nome e WhatsApp com DDD, tanto na tela quanto no servidor. Reservas antigas são mantidas. Leia [ATUALIZACAO-V11.md](ATUALIZACAO-V11.md).

Esta atualização refaz a apresentação da Suprema em preto, grafite e dourado. A página de agendamento ganha uma entrada com foto e botão de reserva, cartões claros para os serviços, seleção de data com contraste maior e uma confirmação mais legível. O painel do barbeiro, o caixa e os acessos seguem o mesmo visual. A fonte Manrope está incluída no projeto, sem depender de um serviço externo de fontes. Leia também [ATUALIZACAO-V10.md](ATUALIZACAO-V10.md).

O fluxo de identificação da versão 9 e o agendamento para hoje continuam disponíveis: Hoje, Amanhã e Outra data; Primeira vez e Já sou cliente; busca pelo WhatsApp e cadastro salvo junto com a reserva.

As seis fotos ilustrativas dos serviços, os preços, as durações, as reservas existentes e a integração do WhatsApp foram preservados. As fotos continuam sendo referências geradas, não um portfólio de atendimentos feitos pela barbearia.

Se o serviço Evolution já está instalado, atualize somente a aplicação da agenda. Preserve as variáveis `WHATSAPP_PROVIDER`, `EVOLUTION_API_URL`, `EVOLUTION_API_KEY` e `EVOLUTION_INSTANCE` já configuradas no Coolify. A autorização do número pelo QR Code continua sendo feita no painel da agenda.

## 1. Atualizar o sistema existente

1. Faça um backup do PostgreSQL pelo painel que você já utiliza.
2. Substitua os arquivos do projeto pelos arquivos deste ZIP. Mantenha `package-lock.json`, `Dockerfile`, `server.js`, a pasta `lib` e a pasta `public`.
3. **Mantenha a mesma `DATABASE_URL`, o mesmo banco e seu armazenamento persistente.** O banco guarda clientes, agendamentos, financeiro, configuração do número e histórico dos avisos. O código não apaga as tabelas ao iniciar.
4. Mantenha `ADMIN_PASSWORD` e `FINANCE_PASSWORD` existentes. Se a senha financeira não estiver definida, ela usa a senha do administrador.
5. Use o Dockerfile fornecido e porta interna `3000`. Faça o redeploy da aplicação, sem recriar ou apagar o banco.
6. Abra `/api/health` para conferir o servidor, depois confira seus registros no painel.

O aplicativo não precisa de um volume de arquivos próprio para gravar a agenda: os dados ficam no PostgreSQL. O **serviço PostgreSQL precisa continuar com seu volume persistente**. Este ZIP contém o código, não os dados de produção.

## 2. WhatsApp: confirmação da barbearia para o cliente

O fluxo foi ajustado: o cliente agenda e a conta conectada da **barbearia** envia a confirmação para o número informado pelo **cliente**. Ele não precisa abrir o WhatsApp nem tocar em Enviar.

Leia **[WHATSAPP-CLIENTES.md](WHATSAPP-CLIENTES.md)** para instalar/configurar a integração e deixar o próprio barbeiro autorizar a conta uma vez. O número da barbearia permanece **+55 32 99819-5165**.

Este ZIP prepara a integração; a conta real ainda precisa ser conectada e o envio precisa ser validado no celular. Sem conexão, a reserva continua sendo salva, mas não há envio automático. Sem telefone do cliente, não há destinatário para a confirmação.

## 3. Telas e regras mantidas

- `/`: reserva em três etapas, resumo, comprovante copiável, botão de WhatsApp e arquivo `.ics` para a agenda do celular.
- `/admin`: agenda por dia, busca, filtros de status, conclusão/cancelamento, financeiro, contatos com autorização e histórico de confirmações do WhatsApp.
- `/finance`: acesso independente ao caixa, consulta diária/semanal/mensal, lançamentos com data própria e exclusão.
- `/admin/login` e `/finance/login`: mantêm as senhas de ambiente.
- Reservas online ficam liberadas **a partir de hoje**. Para hoje, somente horários que ainda não começaram aparecem; o servidor também valida essa regra na confirmação. A referência é o fuso de São Paulo.
- Os serviços e preços do arquivo original foram mantidos. O término do serviço deve caber no expediente salvo para o dia da semana em Administrador → Horários.
- Horários simultâneos são protegidos por transações e travas no banco. Repetir uma confirmação com a mesma chave não cria outra reserva.
- Concluir um atendimento lança a receita uma vez. Clicar de novo não recria uma receita que foi excluída do financeiro. Atendimentos concluídos ficam encerrados; correções de valor são feitas no caixa.
- A consulta “Meus horários” usa o WhatsApp informado. Reservas antigas feitas apenas com nome devem ser consultadas com a barbearia.

## 4. Instalar no celular

Use o endereço HTTPS do sistema. No Android, abra no Chrome e escolha “Adicionar à tela inicial” ou “Instalar aplicativo”. No iPhone, abra no Safari, toque em Compartilhar e em “Adicionar à Tela de Início”. A agenda usa dados atuais do servidor; para consultar e reservar, precisa de internet.

## 5. Desenvolvimento

Use Node.js 22 ou superior (Dockerfile: Node.js 24). Execute `npm ci`, configure as variáveis e execute `npm start`. A validação desta versão usa uma base de testes isolada, sem acessar o banco do cliente. `npm test` executa as verificações do relógio da agenda, dos formatos e da seleção de canal do WhatsApp.

A revisão da versão 11 verifica a remoção da opção, a exigência de WhatsApp na tela e no servidor e as reservas de clientes novos e cadastrados. Os testes locais de relógio e integração continuam disponíveis. O envio real depende da conexão da conta.
