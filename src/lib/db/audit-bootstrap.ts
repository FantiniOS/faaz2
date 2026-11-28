import { getDataSource } from "@/lib/db/data-source";
import { extractOracleErrorInfo } from "@/lib/db/oracle-utils";

const ORACLE_IDEMPOTENT_DDL_CODES = new Set([
  955,  // ORA-00955: name is already used by an existing object
  1408, // ORA-01408: such column list already indexed
  1430, // ORA-01430: column being added already exists in table
  2260, // ORA-02260: table can have only one primary key
  2261, // ORA-02261: such unique or primary key already exists in the table
  2264, // ORA-02264: name already used by an existing constraint
  2275, // ORA-02275: such a referential constraint already exists in the table
]);

const EXTENDED_AUDIT_COLUMNS: ReadonlyArray<{ name: string; def: string }> = [
  { name: "USER_ROLE", def: "VARCHAR2(40 CHAR)" },
  { name: "ACTOR_NAME", def: "VARCHAR2(160 CHAR)" },
  { name: "ACTOR_USERNAME", def: "VARCHAR2(80 CHAR)" },
  { name: "DOMAIN_CATEGORY", def: "VARCHAR2(30 CHAR)" },
  { name: "RESOURCE_TYPE", def: "VARCHAR2(60 CHAR)" },
  { name: "RESOURCE_ID", def: "VARCHAR2(36 CHAR)" },
  { name: "SUMMARY", def: "VARCHAR2(500 CHAR)" },
  { name: "IP_ADDRESS", def: "VARCHAR2(64 CHAR)" },
];

const globalForAudit = globalThis as unknown as {
  __endocAuditLogsBootstrapPromise?: Promise<void>;
};

async function runIdempotentDdl(sql: string): Promise<void> {
  const ds = await getDataSource();
  try {
    await ds.query(sql);
  } catch (err) {
    const info = extractOracleErrorInfo(err);
    if (info.errorNum !== null && ORACLE_IDEMPOTENT_DDL_CODES.has(info.errorNum)) {
      return;
    }
    throw err;
  }
}

/**
 * Bootstrap 100% aditivo e idempotente para a tabela AUDIT_LOGS no Oracle ADB.
 * - Consulta USER_TABLES e USER_TAB_COLUMNS antes de executar qualquer DDL.
 * - Nunca executa DROP, TRUNCATE ou alteração de registros existentes.
 */
export async function executarBootstrapAuditLogs(): Promise<{
  tabelaCriada: boolean;
  colunasAdicionadas: string[];
}> {
  const ds = await getDataSource();

  const tableRows = (await ds.query(`
    SELECT TABLE_NAME
    FROM USER_TABLES
    WHERE TABLE_NAME = 'AUDIT_LOGS'
  `)) as Array<{ TABLE_NAME?: string }>;

  let tabelaCriada = false;
  const colunasAdicionadas: string[] = [];

  if (tableRows.length === 0) {
    await runIdempotentDdl(`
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
        SEVERITY            VARCHAR2(20 CHAR)            DEFAULT 'NORMAL' NOT NULL,
        SUMMARY             VARCHAR2(500 CHAR),
        METADATA_SANITIZED  CLOB                         DEFAULT '{}' NOT NULL,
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
          'CLINICAL_ACCESS', 'MEDICAL_RECORD', 'SECURITY_AND_AUTH', 'SYSTEM')),
        CONSTRAINT CK_AUDIT_SEVERITY CHECK (SEVERITY IN ('NORMAL', 'HIGH', 'CRITICAL')),
        CONSTRAINT CK_AUDIT_METADATA_JSON CHECK (METADATA_SANITIZED IS JSON)
      )
    `);
    tabelaCriada = true;
  } else {
    const colRows = (await ds.query(`
      SELECT COLUMN_NAME
      FROM USER_TAB_COLUMNS
      WHERE TABLE_NAME = 'AUDIT_LOGS'
    `)) as Array<{ COLUMN_NAME?: string }>;

    const existingCols = new Set(
      colRows.map((r) => String(r.COLUMN_NAME || "").toUpperCase()),
    );

    for (const col of EXTENDED_AUDIT_COLUMNS) {
      if (!existingCols.has(col.name)) {
        await runIdempotentDdl(
          `ALTER TABLE AUDIT_LOGS ADD (${col.name} ${col.def})`,
        );
        colunasAdicionadas.push(col.name);
      }
    }
  }

  await runIdempotentDdl(
    `CREATE INDEX IX_AUDIT_ORG_CREATED ON AUDIT_LOGS (ORGANIZATION_ID, CREATED_AT DESC)`,
  );
  await runIdempotentDdl(
    `CREATE INDEX IX_AUDIT_PAT_CREATED ON AUDIT_LOGS (PATIENT_ID, CREATED_AT DESC)`,
  );
  await runIdempotentDdl(
    `CREATE INDEX IX_AUDIT_ORG_DOMCAT_CREATED ON AUDIT_LOGS (ORGANIZATION_ID, DOMAIN_CATEGORY, CREATED_AT DESC)`,
  );
  await runIdempotentDdl(
    `CREATE INDEX IX_AUDIT_ORG_ACTOR_CREATED ON AUDIT_LOGS (ORGANIZATION_ID, ACTOR_USER_ID, CREATED_AT DESC)`,
  );
  await runIdempotentDdl(
    `CREATE INDEX IX_AUDIT_ORG_ACTION_CREATED ON AUDIT_LOGS (ORGANIZATION_ID, ACTION_TYPE, CREATED_AT DESC)`,
  );

  return { tabelaCriada, colunasAdicionadas };
}

/**
 * Garante verificação única por processo (singleton) sem custo adicional nas chamadas seguintes.
 */
export async function ensureAuditLogsSchema(): Promise<void> {
  if (!globalForAudit.__endocAuditLogsBootstrapPromise) {
    globalForAudit.__endocAuditLogsBootstrapPromise =
      executarBootstrapAuditLogs()
        .then(() => undefined)
        .catch((err) => {
          globalForAudit.__endocAuditLogsBootstrapPromise = undefined;
          throw err;
        });
  }
  return globalForAudit.__endocAuditLogsBootstrapPromise;
}
