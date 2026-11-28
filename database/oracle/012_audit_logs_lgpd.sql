-- ============================================================================
-- MIGRATION 012 — AUDITORIA DE ACESSOS (LGPD & CFM) — CLÍNICA FAAZ
-- ============================================================================
-- 100% aditiva e idempotente para Oracle Autonomous Database (19c / 23ai / 26ai).
-- • Verifica USER_TABLES e USER_TAB_COLUMNS antes de executar qualquer DDL.
-- • Se AUDIT_LOGS ainda não existir, cria a tabela completa com todas as colunas.
-- • Se AUDIT_LOGS já existir (criada na 002_lote2_a_4_demais_tabelas.sql),
--   adiciona exclusivamente as colunas opcionais faltantes preservando 100%
--   dos registros e constraints existentes.
-- • Cria índices compostos para consulta paginada e filtrada por organização.
-- • NUNCA executa DROP, TRUNCATE ou alteração destrutiva.
-- ============================================================================

DECLARE
  v_table_count NUMBER := 0;

  PROCEDURE exec_idempotent(p_sql IN VARCHAR2) IS
  BEGIN
    EXECUTE IMMEDIATE p_sql;
  EXCEPTION
    WHEN OTHERS THEN
      -- ORA-00955: name is already used by an existing object
      -- ORA-01408: such column list already indexed
      -- ORA-01430: column being added already exists in table
      -- ORA-02264: name already used by an existing constraint
      IF SQLCODE NOT IN (-955, -1408, -1430, -2264) THEN
        RAISE;
      END IF;
  END;

  PROCEDURE add_column_if_missing(
    p_table_name IN VARCHAR2,
    p_col_name   IN VARCHAR2,
    p_col_def    IN VARCHAR2
  ) IS
    v_col_count NUMBER := 0;
  BEGIN
    SELECT COUNT(*)
      INTO v_col_count
      FROM USER_TAB_COLUMNS
     WHERE TABLE_NAME = UPPER(p_table_name)
       AND COLUMN_NAME = UPPER(p_col_name);

    IF v_col_count = 0 THEN
      exec_idempotent(
        'ALTER TABLE ' || p_table_name || ' ADD (' || p_col_name || ' ' || p_col_def || ')'
      );
    END IF;
  END;
BEGIN
  SELECT COUNT(*)
    INTO v_table_count
    FROM USER_TABLES
   WHERE TABLE_NAME = 'AUDIT_LOGS';

  IF v_table_count = 0 THEN
    exec_idempotent('
      CREATE TABLE AUDIT_LOGS (
        ID                  VARCHAR2(36 CHAR)            NOT NULL,
        ORGANIZATION_ID     VARCHAR2(36 CHAR)            NOT NULL,
        ACTOR_USER_ID       VARCHAR2(36 CHAR),
        ACTOR_ROLE          VARCHAR2(40 CHAR)            NOT NULL,
        USER_ROLE           VARCHAR2(40 CHAR),
        ACTOR_NAME          VARCHAR2(160 CHAR),
        ACTOR_USERNAME      VARCHAR2(80 CHAR),
        ACTION_TYPE         VARCHAR2(60 CHAR)            NOT NULL,
        CATEGORY            VARCHAR2(30 CHAR)            NOT NULL,
        DOMAIN_CATEGORY     VARCHAR2(30 CHAR),
        TARGET_ENTITY       VARCHAR2(60 CHAR)            NOT NULL,
        TARGET_ENTITY_ID    VARCHAR2(36 CHAR),
        RESOURCE_TYPE       VARCHAR2(60 CHAR),
        RESOURCE_ID         VARCHAR2(36 CHAR),
        PATIENT_ID          VARCHAR2(36 CHAR),
        SEVERITY            VARCHAR2(20 CHAR)            DEFAULT ''NORMAL'' NOT NULL,
        SUMMARY             VARCHAR2(500 CHAR),
        METADATA_SANITIZED  CLOB                         DEFAULT ''{}'' NOT NULL,
        IP_ADDRESS          VARCHAR2(64 CHAR),
        IP_HASH             VARCHAR2(64 CHAR),
        USER_AGENT          VARCHAR2(255 CHAR),
        CREATED_AT          TIMESTAMP(6) WITH TIME ZONE  DEFAULT SYSTIMESTAMP NOT NULL,
        UPDATED_AT          TIMESTAMP(6) WITH TIME ZONE  DEFAULT SYSTIMESTAMP NOT NULL,
        DELETED_AT          TIMESTAMP(6) WITH TIME ZONE,
        CREATED_BY          VARCHAR2(36 CHAR),
        UPDATED_BY          VARCHAR2(36 CHAR),

        CONSTRAINT PK_AUDIT_LOGS PRIMARY KEY (ID),
        CONSTRAINT FK_AUDIT_ORG FOREIGN KEY (ORGANIZATION_ID)
          REFERENCES ORGANIZATIONS (ID),
        CONSTRAINT FK_AUDIT_ACTOR FOREIGN KEY (ACTOR_USER_ID)
          REFERENCES USERS (ID) ON DELETE SET NULL,
        CONSTRAINT FK_AUDIT_PATIENT FOREIGN KEY (PATIENT_ID)
          REFERENCES PATIENTS (ID) ON DELETE SET NULL,
        CONSTRAINT CK_AUDIT_CATEGORY CHECK (CATEGORY IN (
          ''CLINICAL_ACCESS'', ''MEDICAL_RECORD'', ''SECURITY_AND_AUTH'', ''SYSTEM'')),
        CONSTRAINT CK_AUDIT_SEVERITY CHECK (SEVERITY IN (''NORMAL'', ''HIGH'', ''CRITICAL'')),
        CONSTRAINT CK_AUDIT_METADATA_JSON CHECK (METADATA_SANITIZED IS JSON)
      )
    ');
  ELSE
    -- Evolução 100% aditiva da tabela AUDIT_LOGS existente
    add_column_if_missing('AUDIT_LOGS', 'USER_ROLE',       'VARCHAR2(40 CHAR)');
    add_column_if_missing('AUDIT_LOGS', 'ACTOR_NAME',      'VARCHAR2(160 CHAR)');
    add_column_if_missing('AUDIT_LOGS', 'ACTOR_USERNAME',  'VARCHAR2(80 CHAR)');
    add_column_if_missing('AUDIT_LOGS', 'DOMAIN_CATEGORY', 'VARCHAR2(30 CHAR)');
    add_column_if_missing('AUDIT_LOGS', 'RESOURCE_TYPE',   'VARCHAR2(60 CHAR)');
    add_column_if_missing('AUDIT_LOGS', 'RESOURCE_ID',     'VARCHAR2(36 CHAR)');
    add_column_if_missing('AUDIT_LOGS', 'SUMMARY',         'VARCHAR2(500 CHAR)');
    add_column_if_missing('AUDIT_LOGS', 'IP_ADDRESS',      'VARCHAR2(64 CHAR)');
  END IF;

  -- Índice composto principal por organização + ordem cronológica decrescente
  exec_idempotent(
    'CREATE INDEX IX_AUDIT_ORG_CREATED ON AUDIT_LOGS (ORGANIZATION_ID, CREATED_AT DESC)'
  );

  -- Índice por paciente + ordem cronológica decrescente
  exec_idempotent(
    'CREATE INDEX IX_AUDIT_PAT_CREATED ON AUDIT_LOGS (PATIENT_ID, CREATED_AT DESC)'
  );

  -- Índices compostos para filtros da aba Auditoria de Acessos (LGPD & CFM)
  exec_idempotent(
    'CREATE INDEX IX_AUDIT_ORG_DOMCAT_CREATED ON AUDIT_LOGS (ORGANIZATION_ID, DOMAIN_CATEGORY, CREATED_AT DESC)'
  );
  exec_idempotent(
    'CREATE INDEX IX_AUDIT_ORG_ACTOR_CREATED ON AUDIT_LOGS (ORGANIZATION_ID, ACTOR_USER_ID, CREATED_AT DESC)'
  );
  exec_idempotent(
    'CREATE INDEX IX_AUDIT_ORG_ACTION_CREATED ON AUDIT_LOGS (ORGANIZATION_ID, ACTION_TYPE, CREATED_AT DESC)'
  );
END;
/
