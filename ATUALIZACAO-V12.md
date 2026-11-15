# Atualização 12 — Horários de atendimento

- Domingo fechado para novas reservas.
- Segunda-feira com atendimento a partir das **13h**.
- Terça a sábado mantêm o expediente anterior: por padrão, **8h às 20h20**.
- Nova opção **Horários** no painel do administrador, disponível em `/admin#horarios`.

## Alterar pelo administrador

1. Entre no painel com a senha de administrador que já utiliza.
2. Abra **Horários**.
3. Marque ou desmarque os dias de atendimento e ajuste **Abertura** e **Encerramento** de cada dia.
4. Toque em **Salvar horários**.

As novas reservas passam a seguir o expediente salvo. As escolhas ficam gravadas no PostgreSQL e continuam após reiniciar ou atualizar a aplicação. Os padrões desta versão são aplicados uma única vez; uma atualização não substitui o que o administrador já salvou.

A página do cliente mostra os dias fechados e o horário de atendimento do dia. A confirmação também confere o expediente atual no servidor, mesmo que o cliente tenha deixado a página aberta antes da alteração. O serviço inteiro precisa caber no horário de atendimento. A mudança de expediente não cancela nem exclui os agendamentos existentes; eles continuam visíveis no painel para o barbeiro organizar com os clientes.

## Aplicar no Coolify

1. Substitua o código do projeto pelos arquivos deste pacote, incluindo `lib/opening-hours.js`, `public/horarios.css`, `server.js`, `public/admin.html`, `public/admin.js`, `public/index.html`, `public/app.js`, `package.json` e `package-lock.json`.
2. Mantenha a mesma `DATABASE_URL`, as senhas, as variáveis de WhatsApp e o volume do PostgreSQL.
3. Faça o **Redeploy** somente da aplicação da agenda. A porta continua **3000**.
4. Confira a versão **12.0.0** em `/api/health` e abra **Administrador → Horários**.

O pacote contém o código da aplicação, sem dados de produção. A atualização adiciona apenas uma configuração de expediente; não limpa as tabelas existentes. `OPEN_TIME` e `CLOSE_TIME` servem de base para os dias de terça a sábado na primeira configuração. Depois, o administrador controla os horários pelo painel.

## Validação

`npm test` verifica domingo fechado, início da segunda às 13h, alteração de dias e horários, duração dos serviços, conflitos, horários passados e configurações inválidas, além dos testes de relógio e WhatsApp já existentes.
