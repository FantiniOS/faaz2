/**
 * Catálogo Local da Central de Ajuda (FAQ) — Clínica FAAZ (FRdoc 2.0)
 *
 * 100% local e estático (zero consumo de tokens de IA).
 * Cobre todos os perfis do Painel Web (Médico, Recepção/Secretária, Diretoria Clínica/Admin)
 * e o App do Paciente (PWA + Android).
 */

export type FaqPerfilWeb = "MEDICO" | "RECEPCAO" | "DIRETORIA";

export interface FaqItem {
  id: string;
  categoria: string;
  pergunta: string;
  resposta: string;
  tags: string[];
}

export interface FaqPerfilConfig {
  id: FaqPerfilWeb;
  label: string;
  labelCurto: string;
  descricao: string;
  itens: FaqItem[];
}

/**
 * Normaliza texto para busca instantânea ignorando acentos, pontuação e maiúsculas.
 */
export function normalizarTextoBusca(valor: string): string {
  return (valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Filtra itens de FAQ por termo (busca em pergunta, resposta, categoria e tags).
 */
export function filtrarItensFaq<T extends FaqItem>(
  itens: ReadonlyArray<T>,
  termo: string,
): T[] {
  const query = normalizarTextoBusca(termo);
  if (!query) return [...itens];

  const palavras = query.split(/\s+/).filter(Boolean);
  return itens.filter((item) => {
    const corpus = normalizarTextoBusca(
      `${item.categoria} ${item.pergunta} ${item.resposta} ${item.tags.join(" ")}`,
    );
    return palavras.every((p) => corpus.includes(p));
  });
}

export const FAQ_WEB_PERFIS: Record<FaqPerfilWeb, FaqPerfilConfig> = {
  MEDICO: {
    id: "MEDICO",
    label: "Corpo Clínico / Médico",
    labelCurto: "Médico",
    descricao:
      "Prontuário digital, prescrição alimentar, mapa glicêmico, metas fisiológicas, exames e sigilo clínico.",
    itens: [
      {
        id: "med-prontuario-evolucoes",
        categoria: "Prontuário",
        pergunta: "Como abrir o prontuário e registrar uma nova evolução clínica?",
        resposta:
          "Acesse a aba Pacientes (ou pressione Ctrl+K / ⌘+K na busca global) e clique no paciente desejado para abrir o prontuário completo. Na aba Evolução, clique em Nova Evolução para registrar peso, altura, IMC automático, queixa principal e conduta. Todas as evoluções ficam ordenadas cronologicamente no horário oficial de Brasília (America/Sao_Paulo).",
        tags: ["prontuario", "evolucao", "consulta", "peso", "imc", "ctrl+k"],
      },
      {
        id: "med-dieta-modelos",
        categoria: "Dieta & Trocas",
        pergunta: "Como prescrever planos alimentares, modelos prontos e trocas inteligentes?",
        resposta:
          "Dentro do prontuário, abra a aba Dieta para montar variações (ex.: Dias de Treino e Dias de Descanso), definir horários das refeições, marcar refeições opcionais e incluir substituições autorizadas para cada alimento. Você pode salvar qualquer plano como Modelo de Dieta reutilizável ou aplicar um modelo existente em segundos. O paciente visualiza imediatamente as refeições e opções de troca no aplicativo.",
        tags: ["dieta", "plano alimentar", "modelos", "substituicoes", "trocas"],
      },
      {
        id: "med-mapa-glicemico",
        categoria: "Glicemia & Insulina",
        pergunta: "Como ativar o Protocolo Glicêmico e acompanhar o Mapa Glicêmico?",
        resposta:
          "No prontuário do paciente, acesse a seção de Glicemia / Mapa Glicêmico para ativar o protocolo, definir os horários prescritos (Jejum, Pós-Café, Pré/Pós-Almoço, Pré/Pós-Jantar, Ao Deitar), ajustar faixas-alvo e informar se há uso de insulina basal ou rápida. Com o protocolo ativo, o paciente passa a ver exclusivamente o Mapa Glicêmico de Hoje na tela inicial do app (sem duplicar card genérico) e suas medições aparecem em tempo real na grade clínica.",
        tags: ["glicemia", "mapa glicemico", "insulina", "basal", "rapida", "protocolo"],
      },
      {
        id: "med-metas-sono",
        categoria: "Metas & Sono",
        pergunta: "Como ajustar metas de peso, hidratação, sono e treinos do paciente?",
        resposta:
          "Na aba Metas do prontuário, clique em 'Ajustar Metas do Paciente' para definir objetivo do tratamento (Emagrecimento, Hipertrofia ou Manutenção), peso-alvo, meta hídrica diária, meta de horas de sono e frequência semanal de treinos. Os check-ins enviados pelo paciente no app (incluindo o check-in diário de Sono com horas e qualidade) sincronizam automaticamente nos gráficos da aba Metas sem duplicar registros no mesmo dia.",
        tags: ["metas", "sono", "agua", "hidratacao", "treino", "objetivo"],
      },
      {
        id: "med-exames-pdf",
        categoria: "Exames & Documentos",
        pergunta: "Como lançar exames laboratoriais, gráficos comparativos e gerar PDFs?",
        resposta:
          "Na aba Exames do prontuário, lance lotes por data de coleta e laboratório, acompanhe a evolução histórica de cada marcador em gráfico e exporte o PDF comparativo com a identidade oficial da Clínica FAAZ. Na aba Documentos, emita receitas, pedidos de exame e atestados usando modelos clínicos reutilizáveis.",
        tags: ["exames", "laboratorio", "pdf", "receita", "atestado", "documentos"],
      },
      {
        id: "med-command-center",
        categoria: "Telemetria",
        pergunta: "Como usar o Painel Inicial (Command Center) e o Radar de Triagem?",
        resposta:
          "Na aba Início (/dashboard), você acompanha o pulso clínico em tempo real: telemetria glicêmica, constância alimentar (30 dias), padrão intestinal (Escala de Bristol), hidratação, treinos e o fluxo ao vivo de check-ins. Clique em qualquer paciente listado no Radar ou no feed para abrir diretamente o prontuário.",
        tags: ["dashboard", "inicio", "radar", "triagem", "bristol", "telemetria"],
      },
      {
        id: "med-sigilo-lgpd",
        categoria: "Sigilo & LGPD",
        pergunta: "Quem consegue ver as informações clínicas registradas no prontuário?",
        resposta:
          "O prontuário, evoluções, exames, dietas, glicemias e check-ins clínicos são protegidos por sigilo médico (LGPD e normas do CFM) e ficam acessíveis exclusivamente ao corpo clínico (Médicos e Diretoria Clínica). Perfis de Recepção/Secretária e Administrador não têm acesso a dados clínicos sensíveis.",
        tags: ["sigilo", "lgpd", "cfm", "privacidade", "rbac", "secretaria"],
      },
    ],
  },

  RECEPCAO: {
    id: "RECEPCAO",
    label: "Recepção / Secretária",
    labelCurto: "Recepção",
    descricao:
      "Agenda diária, confirmações de consulta, cadastro de pacientes, pacotes Plano FAAZ e suporte ao acesso do paciente.",
    itens: [
      {
        id: "rec-agenda-agendamentos",
        categoria: "Agenda",
        pergunta: "Como agendar, remarcar, encaixar ou confirmar consultas na Agenda?",
        resposta:
          "Acesse a aba Agenda no menu superior, selecione o profissional ou especialidade e clique diretamente no horário desejado (ou no botão de novo agendamento) para marcar consultas presenciais, online, retornos ou encaixes. Quando o próprio paciente confirma ou cancela a consulta pelo aplicativo, o status é atualizado automaticamente na Agenda e no Painel Operacional de Início.",
        tags: ["agenda", "consulta", "agendar", "remarcar", "encaixe", "confirmar"],
      },
      {
        id: "rec-cadastro-pacientes",
        categoria: "Pacientes",
        pergunta: "Como cadastrar um novo paciente ou atualizar CPF, nascimento e WhatsApp?",
        resposta:
          "Na aba Pacientes (/dashboard/pacientes), clique em Novo Paciente para preencher nome completo, CPF, data de nascimento, WhatsApp, e-mail e convênio/plano. Manter o CPF e a data de nascimento corretos é fundamental para que o paciente consiga acessar o aplicativo sem dificuldades. Você também pode editar dados cadastrais a qualquer momento pela lista de pacientes.",
        tags: ["cadastro", "paciente", "cpf", "nascimento", "whatsapp", "editar"],
      },
      {
        id: "rec-pacotes-plano-faaz",
        categoria: "Plano FAAZ",
        pergunta: "Como acompanhar e gerenciar Pacotes / Plano FAAZ dos pacientes?",
        resposta:
          "Na listagem de Pacientes, clique na pílula de pacote/plano do paciente para abrir o gerenciador administrativo de pacotes. Ali você visualiza saldo de consultas realizadas e restantes, data de validade, registro de faltas/bonificações e alertas de renovação (pílula vermelha quando o saldo esgota), tudo de forma administrativa sem precisar acessar o prontuário clínico.",
        tags: ["pacote", "plano faaz", "consultas", "renovacao", "saldo", "validade"],
      },
      {
        id: "rec-orientar-app-paciente",
        categoria: "Acesso do Paciente",
        pergunta: "Como orientar o paciente a entrar no app e instalar na tela inicial (PWA)?",
        resposta:
          "Oriente o paciente a abrir o aplicativo/portal oficial da Clínica FAAZ e entrar diretamente com o CPF e a data de nascimento cadastrados na clínica (marcando 'Manter conectado' para praticidade). No celular, ele pode instalar o atalho na tela inicial como aplicativo (PWA): no Android pelo Chrome tocando no menu (⋮) → 'Adicionar à tela inicial'; no iPhone pelo Safari tocando em Compartilhar → 'Adicionar à Tela de Início'.",
        tags: ["app", "paciente", "acesso", "cpf", "nascimento", "pwa", "instalar", "tela inicial"],
      },
      {
        id: "rec-sigilo-acesso-negado",
        categoria: "Sigilo & LGPD",
        pergunta: "Por que o perfil da Recepção não acessa prontuário, exames ou alertas clínicos?",
        resposta:
          "Para garantir total conformidade com a LGPD e o sigilo médico do CFM, o sistema separa automaticamente rotinas administrativas (Agenda, Pacientes, Confirmações e Pacotes) de dados clínicos sensíveis (prontuário, evoluções, exames, dietas e check-ins). Caso um paciente pergunte sobre condutas médicas ou resultados, encaminhe a solicitação ao médico responsável.",
        tags: ["sigilo", "lgpd", "prontuario", "bloqueio", "permissao", "rbac"],
      },
      {
        id: "rec-busca-rapida",
        categoria: "Produtividade",
        pergunta: "Como localizar rapidamente um paciente durante o atendimento?",
        resposta:
          "Em qualquer tela do painel, use a barra de pesquisa na aba Pacientes ou pressione Ctrl+K (Windows) / ⌘+K (Mac) para abrir a Busca Global Inteligente por nome, CPF ou número de WhatsApp.",
        tags: ["busca", "pesquisa", "ctrl+k", "whatsapp", "atendimento"],
      },
    ],
  },

  DIRETORIA: {
    id: "DIRETORIA",
    label: "Diretoria Clínica / Admin",
    labelCurto: "Diretoria / Admin",
    descricao:
      "Gestão de equipe e permissões RBAC, especialidades, auditoria LGPD/CFM, exportação de dados e migração iClinic.",
    itens: [
      {
        id: "dir-equipe-rbac",
        categoria: "Equipe & Permissões",
        pergunta: "Como gerenciar usuários da equipe e configurar níveis de acesso (RBAC)?",
        resposta:
          "Acesse Configurações (/dashboard/equipe) na aba Equipe & Acessos. Você pode cadastrar, editar ou revogar acessos definindo o cargo de cada colaborador: Diretoria Clínica (acesso total administrativo + clínico), Médico (acesso clínico e prontuários), Secretária (Agenda, Pacientes e Pacotes, sem dados clínicos) e Administrador (gestão administrativa/operacional, sem prontuários).",
        tags: ["equipe", "usuarios", "rbac", "cargos", "permissoes", "configuracoes"],
      },
      {
        id: "dir-especialidades",
        categoria: "Especialidades",
        pergunta: "Como criar, editar cores ou desativar especialidades da Clínica FAAZ?",
        resposta:
          "Em Configurações → aba Especialidades, cadastre novas áreas de atendimento e escolha a cor identificadora usada na Agenda. Desativar uma especialidade impede novos agendamentos naquela categoria, mas preserva integralmente o histórico de consultas passadas e prontuários.",
        tags: ["especialidades", "agenda", "cores", "medicos"],
      },
      {
        id: "dir-auditoria-lgpd",
        categoria: "Auditoria LGPD & CFM",
        pergunta: "Como consultar e exportar a Trilha de Auditoria de Acessos?",
        resposta:
          "Em Configurações → aba Auditoria de Acessos (exclusiva da Diretoria Clínica), visualize registros imutáveis de logins, acessos a prontuários, exportações LGPD e tentativas bloqueadas por RBAC. Você pode filtrar por período, ação ou usuário e exportar o relatório oficial para auditoria e conformidade CFM/LGPD.",
        tags: ["auditoria", "lgpd", "cfm", "logs", "seguranca", "acessos"],
      },
      {
        id: "dir-exportacao-portabilidade",
        categoria: "Portabilidade LGPD",
        pergunta: "Como realizar a exportação de dados da clínica ou de um paciente específico?",
        resposta:
          "Para exportação consolidada da clínica, acesse Configurações → Exportação de Dados & LGPD e baixe as planilhas estruturadas em Excel. Para atender à solicitação individual de portabilidade de um paciente (LGPD), utilize o botão 'Exportar Dados LGPD' diretamente no prontuário do paciente.",
        tags: ["exportacao", "lgpd", "excel", "portabilidade", "backup"],
      },
      {
        id: "dir-importacao-iclinic",
        categoria: "Migração iClinic",
        pergunta: "Como importar cadastros e histórico a partir do iClinic (CSV/ZIP)?",
        resposta:
          "Acesse Configurações → Importar do iClinic. Baixe o modelo de referência se necessário, envie o arquivo CSV/ZIP exportado do iClinic e revise o Preview de validação antes de confirmar a execução. O importador realiza deduplicação segura na base Oracle ADB sem apagar registros existentes.",
        tags: ["iclinic", "importacao", "migracao", "csv", "zip", "oracle"],
      },
      {
        id: "dir-governanca-clinica",
        categoria: "Visão Executiva",
        pergunta: "Como a Diretoria acompanha os perfis de Médico e Recepção na Central de Ajuda?",
        resposta:
          "Nesta própria página (/dashboard/ajuda), perfis de Diretoria Clínica e Administrador podem alternar pelas abas superiores entre Diretoria / Admin, Médico e Recepção para padronizar treinamentos internos e consultar rapidamente qualquer fluxo operacional ou clínico da Clínica FAAZ.",
        tags: ["ajuda", "faq", "treinamento", "perfis", "governanca"],
      },
    ],
  },
};

export interface FaqPacienteItemWeb extends FaqItem {
  corBg: string;
  corTexto: string;
}

/**
 * FAQ local do paciente da Clínica FAAZ para Web / PWA (100% estática, sem IA).
 */
export const FAQ_PACIENTE_WEB: FaqPacienteItemWeb[] = [
  {
    id: "pac-acesso-cpf-nascimento",
    categoria: "Acesso",
    corBg: "#f0fdfa",
    corTexto: "#0f766e",
    pergunta: "Como faço para entrar no aplicativo da Clínica FAAZ?",
    resposta:
      "O acesso é direto com seus dados cadastrados na Clínica FAAZ: utilize seu CPF e a confirmação da sua data de nascimento registrada no cadastro oficial da clínica. Você também pode marcar 'Manter conectado' para abrir direto nos próximos acessos. Se o sistema não localizar seu CPF ou se algum dado estiver desatualizado, fale com a recepção pelo WhatsApp.",
    tags: ["acesso", "login", "entrar", "cpf", "data de nascimento", "senha"],
  },
  {
    id: "pac-instalar-pwa",
    categoria: "Instalação PWA",
    corBg: "#f5f3ff",
    corTexto: "#6d28d9",
    pergunta: "Como instalar o aplicativo na tela inicial do meu celular (PWA)?",
    resposta:
      "Você pode fixar o portal da Clínica FAAZ diretamente na tela inicial do celular para abrir em tela cheia como um aplicativo: no Android (Chrome), toque no menu (⋮) no canto superior direito e selecione 'Adicionar à tela inicial' ou 'Instalar aplicativo'. No iPhone (Safari), toque no ícone de Compartilhar (quadrado com seta para cima) e escolha 'Adicionar à Tela de Início'.",
    tags: ["instalar", "pwa", "tela inicial", "atalho", "android", "iphone", "safari", "chrome"],
  },
  {
    id: "pac-sigilo-clinico",
    categoria: "Sigilo & LGPD",
    corBg: "#eef2ff",
    corTexto: "#4338ca",
    pergunta: "A recepção consegue ver meu prontuário, check-ins ou exames?",
    resposta:
      "Não. Seus dados clínicos — peso, medidas corporais, glicemia, sono, padrão intestinal, dieta, exames e prontuário — são protegidos por sigilo médico (LGPD e normas do CFM) e ficam visíveis exclusivamente para a equipe médica responsável pelo seu tratamento. A recepção visualiza apenas informações administrativas de agenda, confirmação de consultas e contato.",
    tags: ["sigilo", "lgpd", "privacidade", "recepcao", "prontuario", "cfm"],
  },
  {
    id: "pac-checkins-feito-hoje",
    categoria: "Check-ins",
    corBg: "#ecfdf5",
    corTexto: "#047857",
    pergunta: "Como funcionam os check-ins diários e o selo '✓ Feito hoje'?",
    resposta:
      "Na aba Hoje você registra hidratação, treino, peso, intestino (Bristol), medidas, sono e glicemia (ou o Mapa Glicêmico quando houver protocolo ativo). Ao salvar um registro no dia atual (horário de Brasília), o card exibe o selo '✓ Feito hoje' e atualiza na hora o percentual de Consistência hoje. Se precisar corrigir algum valor no mesmo dia, basta tocar novamente no card e salvar — o app atualiza o registro de hoje sem duplicar.",
    tags: ["check-in", "feito hoje", "editar", "duplicar", "consistencia", "glicemia", "peso", "medidas"],
  },
  {
    id: "pac-sono-metas",
    categoria: "Sono & Metas",
    corBg: "#eef2ff",
    corTexto: "#4338ca",
    pergunta: "Como funciona o check-in de Sono e como ele aparece nas minhas Metas?",
    resposta:
      "Toque no card Sono na aba Hoje (ou no botão da aba Evolução) para informar quantas horas dormiu, a qualidade do descanso e observações opcionais. O registro sincroniza automaticamente com a sua meta prescrita de sono e aparece no gráfico semanal da aba Evolução e no painel do seu médico.",
    tags: ["sono", "dormir", "horas", "qualidade", "metas", "evolucao"],
  },
  {
    id: "pac-dieta-evolucao",
    categoria: "Dieta & Evolução",
    corBg: "#f0f9ff",
    corTexto: "#0369a1",
    pergunta: "Como usar a aba Dieta (substituições) e acompanhar a aba Evolução?",
    resposta:
      "Na aba Dieta você vê suas refeições organizadas por horário, consulta as substituições autorizadas pelo seu médico e registra se seguiu, fez troca ou não conseguiu fazer — sempre sem culpa. Na aba Evolução você acompanha gráficos coloridos de peso, sono, medidas, glicemia, intestino e treinos, com foco na sua constância e tendência ao longo das semanas.",
    tags: ["dieta", "substituicoes", "trocas", "refeicoes", "evolucao", "graficos"],
  },
  {
    id: "pac-whatsapp-recepcao",
    categoria: "Recepção",
    corBg: "#fffbeb",
    corTexto: "#b45309",
    pergunta: "Como confirmar consultas ou falar com a recepção pelo WhatsApp?",
    resposta:
      "Na aba Clínica você visualiza sua próxima consulta e pode confirmar presença ou cancelar em um toque. Para agendamentos, reagendamentos, atualização de cadastro ou renovação do seu plano, toque no botão de WhatsApp oficial da recepção Clínica FAAZ: (31) 98440-0076. Em casos de urgência médica, procure imediatamente um pronto-atendimento.",
    tags: ["whatsapp", "recepcao", "consulta", "agendamento", "telefone", "ajuda"],
  },
];

export const WHATSAPP_RECEPCAO_FAAZ_URL =
  "https://wa.me/5531984400076?text=Ol%C3%A1!%20Sou%20paciente%20da%20Cl%C3%ADnica%20FAAZ%20e%20preciso%20de%20ajuda%20no%20aplicativo.";
