import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export const mint = "#62edac";
export const ui = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0c100f" },
  stack: { gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  label: { fontSize: 16, fontWeight: "600", color: "#fafcfb" },
  hint: { fontSize: 14, color: "#b3c0b9", lineHeight: 20 },
  title: { fontSize: 22, fontWeight: "700", letterSpacing: -0.6, color: "white" },
  kicker: { color: mint, fontSize: 12, fontWeight: "700", letterSpacing: 1.5 },
  warning: {
    backgroundColor: "#372b19",
    color: "#ffda99",
    paddingVertical: 9,
    paddingHorizontal: 16,
    fontSize: 14,
  },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: "#37423c" },
  button: {
    minHeight: 46,
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#222c27",
  },
  field: {
    backgroundColor: "#151d19",
    borderWidth: 1,
    borderColor: "#39463f",
    paddingHorizontal: 13,
    paddingVertical: 12,
    fontSize: 16,
    color: "white",
    borderRadius: 12,
    minHeight: 50,
  },
  option: { minHeight: 52, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 12 },
  shade: { flex: 1, justifyContent: "flex-end", backgroundColor: "#0009" },
  sheet: {
    maxHeight: "92%",
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: "#131916",
    paddingHorizontal: 20,
    paddingTop: 12,
  },
});
type Action = { press: () => void; disabled?: boolean; label: string };
export function Button({
  label,
  press,
  disabled,
  primary,
  danger,
}: { primary?: boolean; danger?: boolean } & Action) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={press}
      disabled={disabled}
      style={({ pressed }) => [
        ui.button,
        primary && { backgroundColor: mint },
        danger && { backgroundColor: "#3c2424" },
        (pressed || disabled) && { opacity: 0.55 },
      ]}
    >
      <Text
        style={[
          ui.label,
          { textAlign: "center" },
          primary && { color: "#072317" },
          danger && { color: "#ffaeae" },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export function Row({
  label,
  hint,
  press,
  disabled,
  selected,
  danger,
  children,
}: Action & { hint?: string; selected?: boolean; danger?: boolean; children?: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={press}
      style={({ pressed }) => [ui.option, (pressed || disabled) && { opacity: 0.55 }]}
    >
      {children}
      <View style={ui.grow}>
        <Text style={[ui.label, danger && { color: "#ff9d9d" }, selected && { color: mint }]}>{label}</Text>
        {!!hint && <Text style={[ui.hint, { marginTop: 3 }]}>{hint}</Text>}
      </View>
      {selected !== false && (
        <Text accessible={false} style={{ fontSize: 21, color: selected ? mint : "#9aaba2" }}>
          {selected ? "✓" : "›"}
        </Text>
      )}
    </Pressable>
  );
}
export function Field({
  label,
  value,
  set,
  limit = 44,
  placeholder,
}: {
  label: string;
  value: string;
  set: (s: string) => void;
  limit?: number;
  placeholder?: string;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={ui.hint}>{label}</Text>
      <TextInput
        style={ui.field}
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor="#92a197"
        value={value}
        onChangeText={set}
        maxLength={limit}
        autoCapitalize={limit > 90 ? "none" : "words"}
        autoCorrect={false}
      />
    </View>
  );
}
export function Sheet({
  title,
  close,
  children,
  error,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  error: string;
}) {
  const inset = useSafeAreaInsets();
  return (
    <Modal animationType="slide" transparent onRequestClose={close} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={ui.shade}>
        <Pressable accessibilityLabel="Dismiss" onPress={close} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[ui.sheet, { paddingBottom: Math.max(20, inset.bottom + 10) }]}>
          <View style={[ui.row, { paddingBottom: 10 }]}>
            <Text accessibilityRole="header" style={[ui.title, ui.grow]}>
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={close}
              style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
            >
              <Text style={{ color: "white", fontSize: 26 }}>×</Text>
            </Pressable>
          </View>
          {!!error && (
            <Text accessibilityLiveRegion="polite" style={ui.warning}>
              {error}
            </Text>
          )}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 6 }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
