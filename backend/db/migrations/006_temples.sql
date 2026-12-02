CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS municipalities (
  code int PRIMARY KEY,
  uf   smallint NOT NULL,
  name text NOT NULL
);
CREATE INDEX IF NOT EXISTS municipalities_uf_idx ON municipalities (uf, name);

-- Templos religiosos (IBGE CNEFE 2022 + Receita Federal). Carregada por scripts/temples (load.ts),
-- que preenche uma cópia e troca as tabelas de uma vez.
CREATE TABLE IF NOT EXISTS temples (
  id            int PRIMARY KEY,
  uf            smallint NOT NULL,
  municipality  int NOT NULL,
  religion      smallint NOT NULL,
  name          text NOT NULL,
  address       text NOT NULL,
  district      text,
  cep           int,
  lat           real,
  lng           real,
  geo_precision smallint NOT NULL,
  cnpj          bigint,
  sources       smallint NOT NULL
);

-- Permite salvar um templo em Perfil · Salvos
ALTER TABLE saved_items DROP CONSTRAINT IF EXISTS saved_items_type_check;

ALTER TABLE saved_items ADD CONSTRAINT saved_items_type_check
  CHECK (type IN ('passagem', 'oracao', 'reflexao', 'plano', 'templo'));
