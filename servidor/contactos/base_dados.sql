-- RegaDR · pedidos de contacto do site.
-- Serve no Supabase (SQL Editor) e em qualquer PostgreSQL 13 ou mais recente (psql -f base_dados.sql).
-- Pode correr-se mais do que uma vez. Fica num esquema próprio.
create schema if not exists regadr;

create table if not exists regadr.contactos (
  id          bigint generated always as identity primary key,
  criado_em   timestamptz not null default now(),
  estado      text not null default 'novo' check (estado in ('novo', 'respondido', 'fechado', 'suspeito')),
  assunto     text not null check (length(assunto) <= 60),
  nome        text not null check (length(nome) between 1 and 120),
  email       text not null check (length(email) between 5 and 200),
  telefone    text not null default '' check (length(telefone) <= 30),
  localidade  text not null default '' check (length(localidade) <= 120),
  setores     text not null default '' check (length(setores) <= 4),
  mensagem    text not null check (length(mensagem) between 1 and 4000),
  origem      text,            -- resumo do endereço de rede, só para travar abusos; apagado ao fim de 1 dia
  avisado_em  timestamptz,     -- quando o aviso por e-mail saiu
  aviso_erro  text
);
-- Dados da instalação, nos pedidos de orçamento (28/12/2026). Com eles, a mensagem é opcional.
alter table regadr.contactos add column if not exists instalacao jsonb;
alter table regadr.contactos drop constraint if exists contactos_mensagem_check;
alter table regadr.contactos add constraint contactos_mensagem_check
  check (length(mensagem) <= 4000 and (length(mensagem) >= 1 or instalacao is not null));
create index if not exists contactos_criado on regadr.contactos (criado_em desc);

-- Material e preços de custo, só para o e-mail do responsável (28/12/2026). Os preços ficam aqui e nunca no repositório, que é público.
create table if not exists regadr.material (
  id          bigint generated always as identity primary key,
  ordem       int not null default 100,
  nome        text not null check (length(nome) between 1 and 120),
  loja        text not null default '' check (length(loja) <= 120),   -- loja e referência
  por         text not null,                                          -- quando conta (lista em baixo)
  quantidade  int not null default 1 check (quantidade between 1 and 1000), -- quantos por cada instalação, local, autómato...
  preco       numeric(10, 2) check (preco >= 0),                      -- euros por unidade, com IVA; vazio = ainda sem preço
  visto_em    date default current_date
);
alter table regadr.material drop constraint if exists material_por_check;
alter table regadr.material add constraint material_por_check
  check (por in ('instalacao', 'local', 'automato', 'fonte_dc', 'fonte_ac', 'bomba', 'valvula', 'caudal', 'pressao', 'consumo', 'consumo_mono', 'consumo_tri',
                 'ph', 'ce', 'pressostato', 'nivel', 'nivel_bomba', 'nivel_deposito', 'adubo', 'acido'));

-- Fechado a quem usa o site: só a função (com a ligação direta à base de dados) lê e escreve.
alter table regadr.contactos enable row level security;
alter table regadr.material enable row level security;
revoke all on schema regadr from public;
revoke all on all tables in schema regadr from public;
do $$ declare p text; begin
  foreach p in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = p) then
      execute format('revoke all on schema regadr from %I', p);
      execute format('revoke all on all tables in schema regadr from %I', p);
    end if;
  end loop;
end $$;
