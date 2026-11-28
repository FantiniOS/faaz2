// ============================================================================
// TIPOS E CATÁLOGO COMPARTILHADO — AUDITORIA DE ACESSOS (LGPD & CFM)
// Clínica FAAZ • Client-safe (sem dependências de banco ou Node.js)
// ============================================================================

export type AuditDomainCategory =
  | "AUTENTICACAO"
  | "PRONTUARIO"
  | "EXAMES"
  | "DIETA"
  | "PACIENTE"
  | "EQUIPE"
  | "PORTABILIDADE"
  | "SEGURANCA";

export type AuditDbCategory =
  | "CLINICAL_ACCESS"
  | "MEDICAL_RECORD"
  | "SECURITY_AND_AUTH"
  | "SYSTEM";

export type AuditDbSeverity = "NORMAL" | "HIGH" | "CRITICAL";

export type AuditVisualLevel = "info" | "success" | "warning" | "critical";

export type AuditActionCode =
  // Autenticação
  | "LOGIN_SUCCESS"
  | "LOGIN_FAILED"
  | "LOGOUT"
  | "PASSWORD_CHANGED"
  // Equipe & Permissões
  | "TEAM_MEMBER_CREATED"
  | "TEAM_MEMBER_UPDATED"
  | "TEAM_MEMBER_DEACTIVATED"
  | "TEAM_ROLE_CHANGED"
  // Prontuário & Glicemia
  | "PRONTUARIO_VIEWED"
  | "EVOLUCAO_CREATED"
  | "EVOLUCAO_UPDATED"
  | "EVOLUCAO_DELETED"
  | "GLICEMIA_CREATED"
  | "PROTOCOLO_GLICEMICO_UPDATED"
  // Exames
  | "EXAME_CREATED"
  | "EXAME_UPDATED"
  | "EXAME_DELETED"
  // Dieta
  | "DIETA_CREATED"
  | "DIETA_UPDATED"
  | "DIETA_DELETED"
  // Paciente
  | "PACIENTE_CREATED"
  | "PACIENTE_UPDATED"
  | "PACIENTE_DELETED"
  // Portabilidade & Migração
  | "CLINIC_DATA_EXPORT"
  | "PATIENT_LGPD_EXPORT"
  | "ICLINIC_DATA_IMPORT"
  | "AUDIT_REPORT_EXPORTED"
  // Segurança
  | "ACCESS_DENIED";

export interface AuditActionMeta {
  code: AuditActionCode;
  label: string;
  domainCategory: AuditDomainCategory;
  dbCategory: AuditDbCategory;
  dbSeverity: AuditDbSeverity;
  level: AuditVisualLevel;
}

export const AUDIT_DOMAIN_CATEGORIES: readonly AuditDomainCategory[] = [
  "AUTENTICACAO",
  "PRONTUARIO",
  "EXAMES",
  "DIETA",
  "PACIENTE",
  "EQUIPE",
  "PORTABILIDADE",
  "SEGURANCA",
] as const;

export const AUDIT_CATEGORY_LABELS: Record<AuditDomainCategory, string> = {
  AUTENTICACAO: "Autenticação",
  PRONTUARIO: "Prontuário",
  EXAMES: "Exames",
  DIETA: "Dieta",
  PACIENTE: "Paciente",
  EQUIPE: "Equipe",
  PORTABILIDADE: "Portabilidade LGPD",
  SEGURANCA: "Segurança",
};

export const AUDIT_ACTION_CATALOG: Record<AuditActionCode, AuditActionMeta> = {
  // Autenticação
  LOGIN_SUCCESS: {
    code: "LOGIN_SUCCESS",
    label: "Login realizado",
    domainCategory: "AUTENTICACAO",
    dbCategory: "SECURITY_AND_AUTH",
    dbSeverity: "NORMAL",
    level: "success",
  },
  LOGIN_FAILED: {
    code: "LOGIN_FAILED",
    label: "Falha de login",
    domainCategory: "AUTENTICACAO",
    dbCategory: "SECURITY_AND_AUTH",
    dbSeverity: "HIGH",
    level: "warning",
  },
  LOGOUT: {
    code: "LOGOUT",
    label: "Logout realizado",
    domainCategory: "AUTENTICACAO",
    dbCategory: "SECURITY_AND_AUTH",
    dbSeverity: "NORMAL",
    level: "info",
  },
  PASSWORD_CHANGED: {
    code: "PASSWORD_CHANGED",
    label: "Senha alterada",
    domainCategory: "AUTENTICACAO",
    dbCategory: "SECURITY_AND_AUTH",
    dbSeverity: "HIGH",
    level: "warning",
  },

  // Equipe & Permissões
  TEAM_MEMBER_CREATED: {
    code: "TEAM_MEMBER_CREATED",
    label: "Membro cadastrado",
    domainCategory: "EQUIPE",
    dbCategory: "SECURITY_AND_AUTH",
    dbSeverity: "NORMAL",
    level: "success",
  },
  TEAM_MEMBER_UPDATED: {
    code: "TEAM_MEMBER_UPDATED",
    label: "Membro atualizado",
    domainCategory: "EQUIPE",
    dbCategory: "SECURITY_AND_AUTH",
    dbSeverity: "NORMAL",
    level: "info",
  },
  TEAM_MEMBER_DEACTIVATED: {
    code: "TEAM_MEMBER_DEACTIVATED",
    label: "Acesso revogado",
    domainCategory: "EQUIPE",
    dbCategory: "SECURITY_AND_AUTH",
    dbSeverity: "HIGH",
    level: "warning",
  },
  TEAM_ROLE_CHANGED: {
    code: "TEAM_ROLE_CHANGED",
    label: "Cargo alterado",
    domainCategory: "EQUIPE",
    dbCategory: "SECURITY_AND_AUTH",
    dbSeverity: "HIGH",
    level: "warning",
  },

  // Prontuário & Glicemia
  PRONTUARIO_VIEWED: {
    code: "PRONTUARIO_VIEWED",
    label: "Prontuário acessado",
    domainCategory: "PRONTUARIO",
    dbCategory: "CLINICAL_ACCESS",
    dbSeverity: "NORMAL",
    level: "info",
  },
  EVOLUCAO_CREATED: {
    code: "EVOLUCAO_CREATED",
    label: "Evolução registrada",
    domainCategory: "PRONTUARIO",
    dbCategory: "MEDICAL_RECORD",
    dbSeverity: "NORMAL",
    level: "success",
  },
  EVOLUCAO_UPDATED: {
    code: "EVOLUCAO_UPDATED",
    label: "Evolução atualizada",
    domainCategory: "PRONTUARIO",
    dbCategory: "MEDICAL_RECORD",
    dbSeverity: "NORMAL",
    level: "info",
  },
  EVOLUCAO_DELETED: {
    code: "EVOLUCAO_DELETED",
    label: "Evolução excluída",
    domainCategory: "PRONTUARIO",
    dbCategory: "MEDICAL_RECORD",
    dbSeverity: "HIGH",
    level: "warning",
  },
  GLICEMIA_CREATED: {
    code: "GLICEMIA_CREATED",
    label: "Glicemia registrada",
    domainCategory: "PRONTUARIO",
    dbCategory: "MEDICAL_RECORD",
    dbSeverity: "NORMAL",
    level: "info",
  },
  PROTOCOLO_GLICEMICO_UPDATED: {
    code: "PROTOCOLO_GLICEMICO_UPDATED",
    label: "Protocolo glicêmico alterado",
    domainCategory: "PRONTUARIO",
    dbCategory: "MEDICAL_RECORD",
    dbSeverity: "NORMAL",
    level: "info",
  },

  // Exames
  EXAME_CREATED: {
    code: "EXAME_CREATED",
    label: "Exame registrado",
    domainCategory: "EXAMES",
    dbCategory: "MEDICAL_RECORD",
    dbSeverity: "NORMAL",
    level: "success",
  },
  EXAME_UPDATED: {
    code: "EXAME_UPDATED",
    label: "Exame atualizado",
    domainCategory: "EXAMES",
    dbCategory: "MEDICAL_RECORD",
    dbSeverity: "NORMAL",
    level: "info",
  },
  EXAME_DELETED: {
    code: "EXAME_DELETED",
    label: "Exame excluído",
    domainCategory: "EXAMES",
    dbCategory: "MEDICAL_RECORD",
    dbSeverity: "HIGH",
    level: "warning",
  },

  // Dieta
  DIETA_CREATED: {
    code: "DIETA_CREATED",
    label: "Dieta criada",
    domainCategory: "DIETA",
    dbCategory: "MEDICAL_RECORD",
    dbSeverity: "NORMAL",
    level: "success",
  },
  DIETA_UPDATED: {
    code: "DIETA_UPDATED",
    label: "Dieta atualizada",
    domainCategory: "DIETA",
    dbCategory: "MEDICAL_RECORD",
    dbSeverity: "NORMAL",
    level: "info",
  },
  DIETA_DELETED: {
    code: "DIETA_DELETED",
    label: "Item de dieta excluído",
    domainCategory: "DIETA",
    dbCategory: "MEDICAL_RECORD",
    dbSeverity: "NORMAL",
    level: "warning",
  },

  // Paciente
  PACIENTE_CREATED: {
    code: "PACIENTE_CREATED",
    label: "Paciente cadastrado",
    domainCategory: "PACIENTE",
    dbCategory: "MEDICAL_RECORD",
    dbSeverity: "NORMAL",
    level: "success",
  },
  PACIENTE_UPDATED: {
    code: "PACIENTE_UPDATED",
    label: "Paciente atualizado",
    domainCategory: "PACIENTE",
    dbCategory: "MEDICAL_RECORD",
    dbSeverity: "NORMAL",
    level: "info",
  },
  PACIENTE_DELETED: {
    code: "PACIENTE_DELETED",
    label: "Paciente excluído",
    domainCategory: "PACIENTE",
    dbCategory: "MEDICAL_RECORD",
    dbSeverity: "HIGH",
    level: "warning",
  },

  // Portabilidade & Migração
  CLINIC_DATA_EXPORT: {
    code: "CLINIC_DATA_EXPORT",
    label: "Exportação completa LGPD",
    domainCategory: "PORTABILIDADE",
    dbCategory: "CLINICAL_ACCESS",
    dbSeverity: "HIGH",
    level: "warning",
  },
  PATIENT_LGPD_EXPORT: {
    code: "PATIENT_LGPD_EXPORT",
    label: "Exportação LGPD individual",
    domainCategory: "PORTABILIDADE",
    dbCategory: "CLINICAL_ACCESS",
    dbSeverity: "HIGH",
    level: "warning",
  },
  ICLINIC_DATA_IMPORT: {
    code: "ICLINIC_DATA_IMPORT",
    label: "Importação iClinic",
    domainCategory: "PORTABILIDADE",
    dbCategory: "MEDICAL_RECORD",
    dbSeverity: "HIGH",
    level: "success",
  },
  AUDIT_REPORT_EXPORTED: {
    code: "AUDIT_REPORT_EXPORTED",
    label: "Relatório de auditoria exportado",
    domainCategory: "PORTABILIDADE",
    dbCategory: "SECURITY_AND_AUTH",
    dbSeverity: "HIGH",
    level: "info",
  },

  // Segurança
  ACCESS_DENIED: {
    code: "ACCESS_DENIED",
    label: "Acesso negado (403)",
    domainCategory: "SEGURANCA",
    dbCategory: "SECURITY_AND_AUTH",
    dbSeverity: "CRITICAL",
    level: "critical",
  },
};

export const CLINICAL_DOMAIN_CATEGORIES: readonly AuditDomainCategory[] = [
  "PRONTUARIO",
  "EXAMES",
  "DIETA",
  "PACIENTE",
] as const;

export const SECURITY_ALERT_ACTIONS: readonly AuditActionCode[] = [
  "LOGIN_FAILED",
  "ACCESS_DENIED",
] as const;

export const PORTABILITY_ACTIONS: readonly AuditActionCode[] = [
  "CLINIC_DATA_EXPORT",
  "PATIENT_LGPD_EXPORT",
  "ICLINIC_DATA_IMPORT",
  "AUDIT_REPORT_EXPORTED",
] as const;

export function formatRoleAuditLabel(role: string | null | undefined): string {
  const norm = (role || "").trim().toUpperCase();
  switch (norm) {
    case "DONO_CLINICA":
    case "CLINIC_ADMIN":
      return "Diretoria Clínica";
    case "MEDICO":
    case "DOCTOR":
      return "Médico";
    case "SECRETARIA":
    case "RECEPTIONIST":
      return "Secretária";
    case "ADMINISTRADOR":
    case "ADMIN":
      return "Administrador";
    case "PACIENTE":
    case "PATIENT":
      return "Paciente";
    case "DESCONHECIDO":
    case "ANONIMO":
    case "UNKNOWN":
    case "":
      return "Não autenticado";
    default:
      return norm;
  }
}

export interface AuditLogItemDTO {
  id: string;
  createdAt: string;
  dataHoraBrasilia: string;
  usuarioId: string | null;
  usuarioNome: string;
  usuarioUsername: string | null;
  cargo: string;
  cargoLabel: string;
  categoria: AuditDomainCategory;
  categoriaLabel: string;
  acao: string;
  acaoLabel: string;
  nivel: AuditVisualLevel;
  recursoTipo: string;
  recursoId: string | null;
  detalhes: string;
  ip: string;
  userAgent: string | null;
}

export interface AuditLogContadoresDTO {
  totalEventos: number;
  acoesClinicas: number;
  portabilidade: number;
  alertasSeguranca: number;
}

export interface AuditUsuarioFiltroDTO {
  id: string;
  nome: string;
  username: string;
  cargo: string;
  cargoLabel: string;
}

export interface AuditListResponseDTO {
  sucesso: boolean;
  clinicaNome: string;
  paginacao: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  contadores: AuditLogContadoresDTO;
  usuarios: AuditUsuarioFiltroDTO[];
  registros: AuditLogItemDTO[];
}
