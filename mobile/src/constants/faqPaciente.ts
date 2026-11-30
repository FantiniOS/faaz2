export interface FaqPacienteItem {
  id: string;
  categoria: string;
  corBg: string;
  corTexto: string;
  pergunta: string;
  resposta: string;
  tags: string[];
}

export function normalizarBuscaFaq(valor: string): string {
  return (valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function filtrarFaqPaciente(
  itens: ReadonlyArray<FaqPacienteItem>,
  termo: string,
  categoria?: string | null
): FaqPacienteItem[] {
  const query = normalizarBuscaFaq(termo);
  const palavras = query ? query.split(/\s+/).filter(Boolean) : [];

  return itens.filter((item) => {
    if (categoria && categoria !== "Todas" && item.categoria !== categoria) {
      return false;
    }
    if (palavras.length === 0) return true;
    const corpus = normalizarBuscaFaq(
      `${item.categoria} ${item.pergunta} ${item.resposta} ${item.tags.join(" ")}`
    );
    return palavras.every((p) => corpus.includes(p));
  });
}

/**
 * FAQ local do paciente da Clínica FAAZ (100% estática, sem consumo de tokens de IA).
 */
export const FAQ_PACIENTE_FAAZ: FaqPacienteItem[] = [
  {
    id: "acesso-cpf-nascimento",
    categoria: "Acesso",
    corBg: "#f0fdfa",
    corTexto: "#0f766e",
    pergunta: "Como funciona o acesso ao aplicativo da Clínica FAAZ?",
    resposta:
      "O acesso é feito diretamente com seus dados cadastrados na Clínica FAAZ — utilizando seu CPF e a validação da sua data de nascimento no cadastro oficial da clínica. Você também pode marcar 'Manter conectado' para abrir direto nos próximos acessos. Se o sistema informar que o CPF não foi localizado ou se algum dado precisar de atualização, fale com a nossa recepção pelo WhatsApp.",
    tags: ["acesso", "login", "entrar", "cpf", "data de nascimento", "cadastro"],
  },
  {
    id: "instalar-pwa-tela-inicial",
    categoria: "Instalação PWA",
    corBg: "#f5f3ff",
    corTexto: "#6d28d9",
    pergunta: "Como instalar o aplicativo na tela inicial do celular (PWA)?",
    resposta:
      "Você pode fixar o aplicativo da Clínica FAAZ diretamente na tela inicial do seu celular para abrir em tela cheia como um app: no Android (Chrome), toque no menu (⋮) no canto superior direito e escolha 'Adicionar à tela inicial' ou 'Instalar aplicativo'. No iPhone (Safari), toque no botão Compartilhar (quadrado com seta para cima) e selecione 'Adicionar à Tela de Início'.",
    tags: ["instalar", "pwa", "tela inicial", "atalho", "android", "iphone", "chrome", "safari"],
  },
  {
    id: "sigilo-clinico-recepcao",
    categoria: "Sigilo & LGPD",
    corBg: "#eef2ff",
    corTexto: "#4338ca",
    pergunta: "A recepção tem acesso ao meu prontuário, check-ins ou exames?",
    resposta:
      "Não. Todos os seus dados clínicos — peso, medidas corporais, glicemia, sono, padrão intestinal, dieta, evolução, exames e prontuário — são protegidos por sigilo médico (LGPD e normas do CFM) e ficam visíveis exclusivamente para a equipe médica responsável pelo seu acompanhamento. A recepção acessa apenas informações administrativas, como agenda, confirmação de consultas e contato.",
    tags: ["sigilo", "lgpd", "cfm", "privacidade", "recepcao", "prontuario"],
  },
  {
    id: "checkins-feito-hoje",
    categoria: "Check-ins",
    corBg: "#ecfdf5",
    corTexto: "#047857",
    pergunta: "Como funcionam os check-ins diários e o selo '✓ Feito hoje'?",
    resposta:
      "Na aba Hoje você registra hidratação, treino, peso, intestino (Bristol), medidas, sono e glicemia — ou o Mapa Glicêmico quando houver protocolo ativo. Ao salvar no dia atual (horário oficial de Brasília), o card exibe o selo '✓ Feito hoje' e atualiza na hora o anel de Consistência hoje. Precisa ajustar algum valor no mesmo dia? Toque novamente no card e salve: o app atualiza o registro de hoje sem duplicar.",
    tags: ["checkin", "feito hoje", "editar", "duplicar", "consistencia", "glicemia", "peso", "medidas", "bristol"],
  },
  {
    id: "sono-e-metas",
    categoria: "Sono",
    corBg: "#eef2ff",
    corTexto: "#4338ca",
    pergunta: "Como registrar meu Sono e acompanhar minha meta de descanso?",
    resposta:
      "Toque no card Sono na aba Hoje (ou no bloco Sono & Recuperação da aba Evolução) para registrar quantas horas você dormiu e como foi a qualidade do descanso. O check-in sincroniza automaticamente com a meta prescrita pelo seu médico e alimenta o gráfico semanal da aba Evolução.",
    tags: ["sono", "dormir", "horas", "qualidade", "metas", "descanso"],
  },
  {
    id: "dieta-e-evolucao",
    categoria: "Dieta & Evolução",
    corBg: "#f0f9ff",
    corTexto: "#0369a1",
    pergunta: "Como usar a aba Dieta (substituições) e acompanhar a aba Evolução?",
    resposta:
      "Na aba Dieta você consulta suas refeições do dia, visualiza as substituições inteligentes liberadas pelo seu médico e registra se seguiu, fez troca ou não conseguiu fazer — sempre sem culpa. Na aba Evolução você acompanha gráficos coloridos de peso, sono, medidas, glicemia, intestino e treinos, valorizando sua tendência e constância ao longo das semanas.",
    tags: ["dieta", "substituicoes", "trocas", "refeicoes", "evolucao", "graficos"],
  },
  {
    id: "whatsapp-recepcao",
    categoria: "Recepção",
    corBg: "#fffbeb",
    corTexto: "#b45309",
    pergunta: "Como confirmar consultas ou falar com a recepção pelo WhatsApp?",
    resposta:
      "Você pode confirmar ou cancelar sua próxima consulta diretamente aqui na aba Clínica. Para agendamentos, reagendamentos, renovação de pacote ou atualização cadastral, fale com a recepção oficial da Clínica FAAZ pelo WhatsApp (31) 98440-0076 usando o botão abaixo. Em caso de urgência ou emergência médica, procure imediatamente um pronto-atendimento.",
    tags: ["whatsapp", "recepcao", "consulta", "reagendar", "telefone", "ajuda"],
  },
];
