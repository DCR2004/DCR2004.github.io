# Formulário de contacto do RegaDR

O site envia o pedido para uma função. Ela guarda-o na base de dados e avisa por e-mail. A mesma base de dados e a mesma função servem no Supabase e num servidor próprio.

- `base_dados.sql`: cria a tabela `regadr.contactos`, num esquema separado do AgroDR.
- `index.ts`: a função (Deno).
- `regadr/contacto.config.js`: o endereço da função. **Vazio, o formulário não aparece no site.**

As senhas ficam sempre nas variáveis da função. Nunca as ponha neste repositório, que é público.

## Variáveis

| Nome | Para quê | Exemplo |
|---|---|---|
| `REGADR_EMAIL_PARA` | quem recebe os pedidos | o seu e-mail |
| `SMTP_SERVIDOR` | servidor de envio | `smtp.gmail.com` |
| `SMTP_PORTA` | 465. O Supabase não deixa usar a 25 nem a 587 | `465` |
| `SMTP_UTILIZADOR` | conta que envia | o seu e-mail |
| `SMTP_SENHA` | no Gmail, uma "palavra-passe de aplicação" | |
| `REGADR_SAL` | texto longo inventado, para baralhar os endereços de rede | |
| `REGADR_ORIGENS` | sites autorizados, separados por vírgulas | `https://dcr2004.github.io` (omissão) |
| `REGADR_MESES` | meses até apagar um pedido | `24` (omissão) |

## Agora: no Supabase

1. **SQL Editor:** colar `base_dados.sql` e correr.
2. **Edge Functions, criar uma função:** nome `regadr-contacto`, colar `index.ts` e publicar.
3. Nas definições dessa função, **desligar a verificação do JWT**. O formulário é público e a função faz as suas próprias verificações.
4. **Edge Functions, Secrets:** pôr as variáveis da tabela. A ligação à base de dados (`SUPABASE_DB_URL`) já lá está.
5. Em `regadr/contacto.config.js`, pôr `https://<projeto>.supabase.co/functions/v1/regadr-contacto`.
6. Enviar um pedido de teste pelo site.

Os pedidos veem-se em **Table Editor**, esquema `regadr`, tabela `contactos`. Se um e-mail falhar, o pedido fica guardado, o motivo aparece em `aviso_erro` e o aviso é repetido quando chegar o pedido seguinte.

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

O utilizador da base de dados tem de ser o dono da tabela, porque ela está fechada a todos os outros.
