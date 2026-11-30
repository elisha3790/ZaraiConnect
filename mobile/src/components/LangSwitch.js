/* Two big language buttons. Labels use fixed fonts so each script always renders in its own face. */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n';
import { colors, radius } from '../theme';

const OPTIONS = [
  { code: 'ur', label: 'اردو', font: 'Naskh-700', size: 22 },
  { code: 'en', label: 'English', font: 'Sans-700', size: 19 },
];

export default function LangSwitch({ style }) {
  const { lang, setLang } = useI18n();
  return (
    <View style={[{ flexDirection: 'row', gap: 10 }, style]}>
      {OPTIONS.map((o) => {
        const on = lang === o.code;
        return (
          <Pressable
            key={o.code}
            onPress={() => setLang(o.code)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            style={({ pressed }) => [styles.btn, on && styles.on, pressed && !on && { backgroundColor: colors.paperDeep }]}
          >
            <Text style={{ fontFamily: o.font, fontSize: o.size, lineHeight: o.size * 1.7, color: on ? colors.white : colors.ink }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { flex: 1, minHeight: 60, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.rule, backgroundColor: colors.slip, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: colors.field, borderColor: colors.field },
});
