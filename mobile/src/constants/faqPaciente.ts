export interface FaqPacienteItem {
  id: string;
  categoria: string;
  corBg: string;
  corTexto: string;
  pergunta: string;
  resposta: string;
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
      "O acesso é feito com seus dados cadastrados na Clínica FAAZ — utilizando seu CPF e a validação da sua data de nascimento no cadastro oficial da clínica. Você também pode marcar 'Manter conectado' para entrar direto no dia a dia. Se o sistema informar que o CPF não foi localizado ou se algum dado cadastral precisar de atualização, fale com a nossa recepção pelo WhatsApp.",
  },
  {
    id: "sigilo-clinico-recepcao",
    categoria: "Sigilo & LGPD",
    corBg: "#eef2ff",
    corTexto: "#4338ca",
    pergunta: "A recepção tem acesso aos meus check-ins, exames ou prontuário?",
    resposta:
      "Não. Todos os seus dados clínicos — incluindo peso, medidas corporais, glicemia, sono, saúde intestinal, plano alimentar, evolução e prontuário — são protegidos por sigilo médico (LGPD e normas do CFM) e ficam visíveis exclusivamente para a equipe médica e clínica responsável pelo seu acompanhamento. A recepção acessa apenas informações administrativas, como agenda, confirmação de consultas e dados de contato.",
  },
  {
    id: "checkins-feito-hoje",
    categoria: "Check-ins",
    corBg: "#ecfdf5",
    corTexto: "#047857",
    pergunta: "Como funcionam os check-ins diários e o selo '✓ Feito hoje'?",
    resposta:
      "Na aba Hoje você registra hidratação, treino, peso, intestino (Bristol), medidas corporais, sono e glicemia — ou o Mapa Glicêmico quando houver protocolo médico ativo. Sempre que um registro é salvo no dia atual (horário oficial de Brasília), o card exibe o selo '✓ Feito hoje' e atualiza na hora o seu anel de Consistência hoje. Precisa corrigir algo no mesmo dia? Basta tocar novamente no card, ajustar o valor e salvar: o aplicativo atualiza o registro de hoje sem duplicar.",
  },
  {
    id: "dieta-e-evolucao",
    categoria: "Dieta & Evolução",
    corBg: "#f0f9ff",
    corTexto: "#0369a1",
    pergunta: "Como usar a aba Dieta e acompanhar meus gráficos na aba Evolução?",
    resposta:
      "Na aba Dieta você consulta suas refeições do dia, vê opções de trocas inteligentes liberadas e registra se seguiu, fez troca ou não conseguiu fazer — sempre sem culpa, pois cada registro ajuda a ajustar o plano à sua rotina. Na aba Evolução você acompanha gráficos de peso, sono, medidas, glicemia, intestino e treinos ao longo das semanas, valorizando sua tendência e constância mesmo diante de oscilações naturais.",
  },
  {
    id: "whatsapp-recepcao",
    categoria: "Recepção",
    corBg: "#fffbeb",
    corTexto: "#b45309",
    pergunta: "Como falar com a recepção, reagendar consulta ou tirar dúvidas?",
    resposta:
      "Você pode confirmar ou cancelar sua próxima consulta diretamente aqui na aba Clínica. Para agendamentos, reagendamentos, renovação de pacote ou atualização cadastral, fale com a recepção oficial da Clínica FAAZ pelo WhatsApp (31) 98440-0076 usando o botão abaixo. Em caso de urgência ou emergência médica, procure imediatamente um pronto-atendimento.",
  },
];
