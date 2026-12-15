import { useState } from "react";
import { Modal, Pressable, StyleSheet } from "react-native";
import { Button } from "./ui/button";
import { Text } from "./ui/text";
import { View } from "./ui/view";
import { colors } from "../src/theme";

type Props = {
  title: string;
  action: string;
  description: string;
  keep: string;
  disabled?: boolean;
  onConfirm: () => void;
};

export function ConfirmAction({ title, action, description, keep, disabled, onConfirm }: Props) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return <>
    <Button disabled={disabled} variant="ghost" textStyle={styles.warning} onPress={() => setOpen(true)}>{action}</Button>
    {open && <Modal transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false}/>
        <View accessibilityViewIsModal style={styles.dialog}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <Text style={styles.body}>{description}</Text>
          <Button onPress={close} variant="secondary">{keep}</Button>
          <Button disabled={disabled} onPress={() => { close(); onConfirm(); }}
            style={styles.danger} textStyle={styles.warning}>{action}</Button>
        </View>
      </View>
    </Modal>}
  </>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "#000a", justifyContent: "center", alignItems: "center", padding: 22 },
  dialog: { width: "100%", maxWidth: 400, padding: 22, backgroundColor: colors.panel, borderWidth: 1,
    borderColor: colors.line, borderRadius: 24, gap: 10 },
  title: { fontSize: 22, color: colors.text, fontWeight: "700", letterSpacing: -.5 },
  body: { fontSize: 15, lineHeight: 22, color: "#bac3bf", marginBottom: 8 },
  danger: { backgroundColor: "#3c2120" },
  warning: { color: "#ff938a", fontSize: 15 },
});
