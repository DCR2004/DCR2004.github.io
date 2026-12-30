# Formulário de contacto do RegaDR

O site envia o pedido para uma função. Ela guarda-o na base de dados e avisa por e-mail. A mesma base de dados e a mesma função servem no Supabase e num servidor próprio.

- `base_dados.sql`: cria a tabela `regadr.contactos`.
- `index.ts`: a função (Deno).
- `orcamento.ts`: os dados da instalação num pedido de orçamento. Valida-os e calcula as saídas, as entradas, os autómatos e as fontes por local. O equipamento usado está no início do ficheiro, em `EQUIPAMENTO`.
- `regadr/contacto.config.js`: o endereço da função. O formulário só aparece no site quando a base de dados responde e o e-mail está configurado.

As senhas ficam sempre nas variáveis da função. Nunca as ponha neste repositório, que é público.

## Variáveis

Com uma conta do Gmail bastam as duas primeiras.

| Nome | Para quê | Se faltar |
|---|---|---|
| `SMTP_UTILIZADOR` | conta que envia os avisos | o formulário não aparece no site |
| `SMTP_SENHA` | no Gmail, uma [palavra-passe de aplicação](https://support.google.com/accounts/answer/185833) | o formulário não aparece no site |
| `REGADR_EMAIL_PARA` | quem recebe os pedidos | a conta que envia |
| `SMTP_SERVIDOR` | servidor de envio | `smtp.gmail.com`, se a conta for do Gmail |
| `SMTP_PORTA` | porta de envio. O Supabase não deixa usar a 25 nem a 587 | `465` |
| `REGADR_SAL` | texto longo inventado, para baralhar os endereços de rede | a ligação à base de dados, que é secreta |
| `REGADR_ORIGENS` | sites autorizados, separados por vírgulas | `https://dcr2004.github.io` |
| `REGADR_MESES` | meses até apagar um pedido | `24` |

## Agora: no Supabase

Projeto `regadr` (`cpicxujftpuyyvmazuno`), na Irlanda, separado do AgroDR. Criado em 27/12/2026, com a tabela e a função `regadr-contacto` já publicadas. A verificação do JWT está desligada, porque o formulário é público e a função faz as suas próprias verificações.

- **Pôr ou mudar o e-mail:** Edge Functions, Secrets, `SMTP_UTILIZADOR` e `SMTP_SENHA`.
- **Ver os pedidos:** Table Editor, esquema `regadr`, tabela `contactos`. Se um e-mail falhar, o pedido fica guardado, o motivo aparece em `aviso_erro` e o aviso é repetido quando chegar o pedido seguinte.
- **Mudar a função:** pôr o `index.ts` e o `orcamento.ts` novos em Edge Functions, `regadr-contacto`, e publicar.
- **Pausa:** no plano gratuito, o Supabase pausa um projeto com pouca atividade durante 7 dias e avisa antes por e-mail. As visitas ao site geram alguma atividade, porque cada uma pergunta se o formulário está a funcionar. Em pausa, o formulário fica escondido e os dados mantêm-se. Para retomar: abrir o projeto e carregar em "Resume project".

## A conta dos autómatos (só no e-mail do responsável)

- **Saídas:** uma por válvula de setor, válvula mestre, bomba, limpeza de filtro, agitador e bomba de ácido, e duas por depósito de adubo.
- **Entradas digitais:** contactor, seletor e relé de nível de cada bomba, um relé de nível por depósito de água, duas por depósito de adubo (vazio e cheio), boia do ácido, agitador e pressóstatos.
- **Relés de nível:** sempre um por bomba de água e um por depósito de água, mesmo que o cliente peça outro número ou não queira sensores; nesse caso, o e-mail avisa. O da bomba fica junto dela e o do depósito no local principal.
- **Depósitos de adubo:** uma boia por depósito, com contacto de duas posições: uma dá o sinal de vazio e a outra o de cheio. São duas entradas.
- **Sensores RS485:** caudal, pressão, consumo elétrico das bombas, pH e condutividade. Ligam ao cabo de comunicação e não ocupam entradas, porque o autómato não tem entradas analógicas.
- **Autómato:** só o Waveshare ESP32-S3-ETH-8DI-8RO, com 8 saídas e 8 entradas. Em cada local contam-se os que chegam para as saídas e para as entradas.
- **Fontes:** em cada local, uma Mean Well EDR-150-24 (24 V DC) para os autómatos e, se houver válvulas de 24 V, uma Mauser 035-2478 (24 V AC, 2 A). Uma de 2 A aguenta cerca de 7 válvulas abertas ao mesmo tempo, com os consumos de `EQUIPAMENTO.bobina`; acima de 7 válvulas no local, o e-mail avisa.
- **Local principal:** o primeiro, a casa de rega. Leva a fertirrega, os filtros, os sensores e tudo o que o cliente não pôs noutro local.
- Quem pede conselho sobre sensores recebe a sugestão de 1 de caudal, 2 de pressão por filtro, 1 medidor por bomba e, com fertirrega, pH e condutividade.
- Os pedidos ficam na coluna `instalacao` da tabela.

## Preços do material

O custo do material só aparece no e-mail do responsável. Os produtos e os preços estão na tabela `material` do esquema `regadr`, e **não neste repositório, que é público**. Sem linhas na tabela, o e-mail segue sem o custo.

- **Mudar um preço:** Table Editor, esquema `regadr`, tabela `material`, coluna `preco` (com IVA). Atualize também `visto_em`. Não é preciso publicar nada.
- **Juntar um produto:** uma linha nova. `por` diz quando conta: `instalacao`, `local`, `automato`, `fonte_dc`, `fonte_ac`, `bomba`, `valvula`, `caudal`, `pressao`, `consumo` (qualquer bomba), `consumo_mono`, `consumo_tri`, `ph`, `ce`, `pressostato`, `nivel` (o que é igual em todos os relés de nível), `nivel_bomba`, `nivel_deposito`, `adubo` (por depósito) ou `acido`. `quantidade` é quantos por cada um.
- **Sem preço:** com `preco` vazio, o produto aparece em "Ainda sem preço". Os sensores pedidos que não estão na tabela também.

## Mais tarde: num servidor próprio

É preciso PostgreSQL 13 ou mais recente, Deno 2 e um domínio com HTTPS.

1. Copiar os dados do Supabase e pô-los na base nova:
   ```
   pg_dump --schema=regadr --no-owner --no-privileges "<ligação do Supabase>" > contactos.sql
   psql "<ligação nova>" -f contactos.sql
   psql "<ligação nova>" -f base_dados.sql
   ```
2. Correr a função com as variáveis da tabela e mais estas: `REGADR_BD=postgres://utilizador:senha@localhost/regadr` e `PORTA=8097`.
   ```
   deno run --allow-net --allow-env --allow-read --allow-sys index.ts
   ```
3. No servidor web, encaminhar o endereço para a função. No Caddy:
   ```
   o-seu-dominio.pt {
     reverse_proxy /regadr-contacto 127.0.0.1:8097
   }
   ```
4. Mudar o endereço em `regadr/contacto.config.js` e, em `regadr/privacidade.html`, onde os dados ficam guardados.

O utilizador da base de dados tem de ser o dono das tabelas, porque elas estão fechadas a todos os outros. A cópia leva também a tabela `material`, com os preços.
