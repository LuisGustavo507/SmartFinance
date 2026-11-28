CREATE TABLE serie_conta_pagar (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    owner_user_id INTEGER NOT NULL REFERENCES usuario (id),
    criada_em TIMESTAMPTZ NOT NULL,
    CONSTRAINT uq_serie_conta_pagar_owner_id UNIQUE (owner_user_id, id)
);

ALTER TABLE conta_pagar
    ADD COLUMN serie_id INTEGER,
    ADD COLUMN numero_ocorrencia INTEGER,
    ADD COLUMN total_ocorrencias INTEGER,
    ADD CONSTRAINT fk_conta_pagar_serie FOREIGN KEY (owner_user_id, serie_id)
        REFERENCES serie_conta_pagar (owner_user_id, id),
    ADD CONSTRAINT ck_conta_pagar_serie CHECK (
        (serie_id IS NULL AND numero_ocorrencia IS NULL AND total_ocorrencias IS NULL)
        OR (serie_id IS NOT NULL AND numero_ocorrencia IS NOT NULL
            AND total_ocorrencias IS NOT NULL
            AND numero_ocorrencia BETWEEN 1 AND total_ocorrencias
            AND total_ocorrencias BETWEEN 1 AND 120)
    ),
    ADD CONSTRAINT uq_conta_pagar_serie_numero UNIQUE (serie_id, numero_ocorrencia);

CREATE INDEX idx_conta_pagar_serie ON conta_pagar (owner_user_id, serie_id, numero_ocorrencia);
