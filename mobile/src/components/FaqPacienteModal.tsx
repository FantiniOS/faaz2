import React, { useMemo, useState, useEffect } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
} from "react-native";
import {
  HelpCircle,
  Search,
  X,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  ShieldCheck,
} from "lucide-react-native";
import {
  FAQ_PACIENTE_FAAZ,
  filtrarFaqPaciente,
} from "../constants/faqPaciente";

export interface FaqPacienteModalProps {
  visible: boolean;
  topInset?: number;
  bottomInset?: number;
  onClose: () => void;
  onOpenWhatsApp: () => void;
}

export function FaqPacienteModal({
  visible,
  topInset = 0,
  bottomInset = 0,
  onClose,
  onOpenWhatsApp,
}: FaqPacienteModalProps) {
  const [busca, setBusca] = useState("");
  const [categoriaAtiva, setCategoriaAtiva] = useState<string>("Todas");
  const [abertoId, setAbertoId] = useState<string | null>(
    FAQ_PACIENTE_FAAZ[0]?.id ?? null
  );

  useEffect(() => {
    if (visible) {
      setBusca("");
      setCategoriaAtiva("Todas");
      setAbertoId(FAQ_PACIENTE_FAAZ[0]?.id ?? null);
    }
  }, [visible]);

  const categorias = useMemo(() => {
    const unicas = Array.from(
      new Set(FAQ_PACIENTE_FAAZ.map((item) => item.categoria))
    );
    return ["Todas", ...unicas];
  }, []);

  const itensFiltrados = useMemo(
    () => filtrarFaqPaciente(FAQ_PACIENTE_FAAZ, busca, categoriaAtiva),
    [busca, categoriaAtiva]
  );

  const sheetPaddingBottom = Math.max(bottomInset, 20) + 12;
  const overlayPaddingTop = Math.max(topInset + 16, 36);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={[styles.overlay, { paddingTop: overlayPaddingTop }]}
      >
        <View style={[styles.sheet, { paddingBottom: sheetPaddingBottom }]}>
          <View style={styles.handle} />

          {/* Cabeçalho */}
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <View style={styles.headerIconBox}>
                <HelpCircle size={18} color="#0f766e" />
              </View>
              <View style={styles.headerTextCol}>
                <Text style={styles.headerTitle}>
                  Ajuda e Dúvidas Frequentes
                </Text>
                <Text style={styles.headerSubtitle}>
                  Central de Ajuda local • Clínica FAAZ
                </Text>
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={0.75}
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityLabel="Fechar Central de Ajuda"
            >
              <X size={18} color="#64748b" />
            </TouchableOpacity>
          </View>

          {/* Barra de busca instantânea */}
          <View style={styles.searchWrap}>
            <Search size={15} color="#64748b" />
            <TextInput
              value={busca}
              onChangeText={setBusca}
              placeholder="Buscar dúvida (ex.: CPF, PWA, sigilo, sono, dieta)..."
              placeholderTextColor="#94a3b8"
              autoCorrect={false}
              style={[
                styles.searchInput,
                Platform.OS === "web" && ({ outlineStyle: "none" } as any),
              ]}
            />
            {busca.length > 0 ? (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setBusca("")}
                style={styles.clearBtn}
              >
                <X size={14} color="#64748b" />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Chips de categoria */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipsScroll}
            contentContainerStyle={styles.chipsRow}
          >
            {categorias.map((cat) => {
              const ativo = categoriaAtiva === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  activeOpacity={0.78}
                  onPress={() => setCategoriaAtiva(cat)}
                  style={[styles.chip, ativo && styles.chipActive]}
                >
                  <Text
                    style={[styles.chipText, ativo && styles.chipTextActive]}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Acordeão de perguntas */}
          <ScrollView
            style={styles.listScroll}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {itensFiltrados.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>
                  Nenhuma dúvida encontrada para &ldquo;{busca}&rdquo;
                </Text>
                <Text style={styles.emptySub}>
                  Tente outro termo ou toque abaixo para falar diretamente com a
                  recepção da Clínica FAAZ.
                </Text>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    setBusca("");
                    setCategoriaAtiva("Todas");
                  }}
                  style={styles.resetFilterBtn}
                >
                  <Text style={styles.resetFilterText}>Mostrar todas</Text>
                </TouchableOpacity>
              </View>
            ) : (
              itensFiltrados.map((item) => {
                const aberto = abertoId === item.id;
                return (
                  <View
                    key={item.id}
                    style={[styles.faqCard, aberto && styles.faqCardOpen]}
                  >
                    <TouchableOpacity
                      activeOpacity={0.78}
                      onPress={() =>
                        setAbertoId((prev) =>
                          prev === item.id ? null : item.id
                        )
                      }
                      style={styles.faqHeaderBtn}
                    >
                      <View style={styles.faqHeaderLeft}>
                        <View
                          style={[
                            styles.catPill,
                            { backgroundColor: item.corBg },
                          ]}
                        >
                          <Text
                            style={[
                              styles.catPillText,
                              { color: item.corTexto },
                            ]}
                          >
                            {item.categoria}
                          </Text>
                        </View>
                        <Text style={styles.questionText}>{item.pergunta}</Text>
                      </View>
                      {aberto ? (
                        <ChevronUp size={17} color="#0f766e" />
                      ) : (
                        <ChevronDown size={17} color="#64748b" />
                      )}
                    </TouchableOpacity>

                    {aberto ? (
                      <Text style={styles.answerText}>{item.resposta}</Text>
                    ) : null}
                  </View>
                );
              })
            )}

            <View style={styles.privacyFooterNote}>
              <ShieldCheck size={14} color="#0f766e" />
              <Text style={styles.privacyFooterText}>
                Seus registros clínicos são protegidos por sigilo médico (LGPD e
                CFM).
              </Text>
            </View>
          </ScrollView>

          {/* Rodapé fixo com WhatsApp da Recepção */}
          <View style={styles.footerWrap}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                onClose();
                onOpenWhatsApp();
              }}
              style={styles.whatsappBtn}
            >
              <MessageCircle size={16} color="#ffffff" />
              <Text style={styles.whatsappBtnText}>
                Falar com a Recepção no WhatsApp
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.56)",
    justifyContent: "flex-end",
  },
  sheet: {
    flex: 1,
    maxHeight: "92%",
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 11,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
    elevation: 18,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: "#cbd5e1",
    alignSelf: "center",
    marginBottom: 2,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  headerIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#f0fdfa",
    borderWidth: 1,
    borderColor: "#99f6e4",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0f172a",
  },
  headerSubtitle: {
    fontSize: 11.5,
    color: "#64748b",
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#f1f5f9",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 13,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: "#0f172a",
    paddingVertical: 0,
  },
  clearBtn: {
    padding: 4,
  },
  chipsScroll: {
    flexGrow: 0,
    maxHeight: 36,
  },
  chipsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#f1f5f9",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  chipActive: {
    backgroundColor: "#0f766e",
    borderColor: "#0f766e",
  },
  chipText: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#475569",
  },
  chipTextActive: {
    color: "#ffffff",
    fontWeight: "700",
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    gap: 9,
    paddingBottom: 12,
  },
  faqCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  faqCardOpen: {
    backgroundColor: "#ffffff",
    borderColor: "#5eead4",
  },
  faqHeaderBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  faqHeaderLeft: {
    flex: 1,
    gap: 5,
  },
  catPill: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  catPillText: {
    fontSize: 10,
    fontWeight: "700",
  },
  questionText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#0f172a",
    lineHeight: 19,
  },
  answerText: {
    fontSize: 12.5,
    color: "#334155",
    lineHeight: 19.5,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
  },
  emptyBox: {
    backgroundColor: "#f8fafc",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#0f172a",
    textAlign: "center",
  },
  emptySub: {
    fontSize: 12,
    color: "#64748b",
    textAlign: "center",
    lineHeight: 18,
  },
  resetFilterBtn: {
    marginTop: 4,
    backgroundColor: "#f0fdfa",
    borderWidth: 1,
    borderColor: "#99f6e4",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  resetFilterText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0f766e",
  },
  privacyFooterNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "#f0fdfa",
    borderWidth: 1,
    borderColor: "#ccfbf1",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginTop: 2,
  },
  privacyFooterText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: "600",
    color: "#115e59",
    lineHeight: 16,
  },
  footerWrap: {
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
    paddingTop: 10,
  },
  whatsappBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#0f766e",
    borderRadius: 14,
    paddingVertical: 13,
  },
  whatsappBtnText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#ffffff",
  },
});

export default FaqPacienteModal;
