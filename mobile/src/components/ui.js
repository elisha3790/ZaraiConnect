/*
 * Shared UI kit for ZaraiConnect. Tokens live in ../theme.js.
 * All components read the language from useI18n() so Urdu gets right alignment, reversed rows and the right fonts.
 */
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MAX_WIDTH, MIN_TOUCH, TYPE, WIDE, colors, fontFor, radius, space } from '../theme';
import { formatPKR, useI18n } from '../i18n';

const webNoOutline = Platform.OS === 'web' ? { outlineStyle: 'none' } : null;

/* ---------------------------------------------------------------------------------------------- */
/* Primitives                                                                                      */
/* ---------------------------------------------------------------------------------------------- */

/**
 * Text. `variant` picks a role from TYPE. `num` uses the Latin face with tabular figures.
 */
export function Txt({ variant, style, muted, bold, weight, size, color, center, num, children, ...rest }) {
  const { lang } = useI18n();
  const role = TYPE[variant || 'body'];
  const sz = size || role.size;
  const w = weight || (bold ? (role.display ? 'bold' : 'semibold') : role.weight);
  let family;
  let lineHeight;
  if (num) {
    family = w === 'regular' ? 'Sans-400' : w === 'semibold' ? 'Sans-600' : 'Sans-700';
    lineHeight = Math.round(sz * 1.12);
  } else {
    const f = fontFor(lang, { display: role.display, weight: w, size: sz });
    // On the web, Latin letters inside Urdu text (names, units) fall back to Source Sans instead of the browser serif.
    family = Platform.OS === 'web' && lang === 'ur' ? `${f.fontFamily}, ${w === 'regular' ? 'Sans-400' : w === 'semibold' ? 'Sans-600' : 'Sans-700'}` : f.fontFamily;
    lineHeight = Math.round(sz * (lang === 'ur' ? f.lineMul : role.lh));
  }
  return (
    <Text
      style={[
        {
          fontFamily: family,
          fontSize: sz,
          lineHeight,
          fontVariant: num ? ['tabular-nums'] : undefined,
          color: color || (muted ? colors.inkSoft : colors.ink),
          textAlign: center ? 'center' : lang === 'ur' ? 'right' : 'left',
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </Text>
  );
}

export function Icon({ name, size = 22, color = colors.ink, style }) {
  if (!name || !MaterialCommunityIcons.glyphMap[name]) return null;
  return <MaterialCommunityIcons name={name} size={size} color={color} style={style} accessibilityElementsHidden importantForAccessibility="no" />;
}

const WX = { sunny: 'weather-sunny', 'partly-sunny': 'weather-partly-cloudy', cloudy: 'weather-cloudy', cloud: 'weather-cloudy', rainy: 'weather-pouring', thunderstorm: 'weather-lightning-rainy', snow: 'weather-snowy' };
/** Map the backend's weather icon names (Ionicons style) to our icon set. */
export const wxIcon = (name) => WX[name] || 'weather-partly-cloudy';

/** Forward chevron that flips for Urdu. */
export function Chevron({ size = 22, color = colors.inkSoft }) {
  const { lang } = useI18n();
  return <Icon name={lang === 'ur' ? 'chevron-left' : 'chevron-right'} size={size} color={color} />;
}

export function Row({ children, style, between }) {
  const { lang } = useI18n();
  return (
    <View style={[{ flexDirection: lang === 'ur' ? 'row-reverse' : 'row', alignItems: 'center' }, between && { justifyContent: 'space-between' }, style]}>
      {children}
    </View>
  );
}

export function Divider({ style }) {
  return <View style={[{ height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.rule }, style]} />;
}

/** Perforation line for slip-style cards: a rule with notches cut into both card edges. */
export function Perforation({ style }) {
  return (
    <View style={[{ height: 16, marginHorizontal: -space(4), marginVertical: space(3), justifyContent: 'center' }, style]}>
      <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.rule, marginHorizontal: 14 }} />
      <View style={[styles.notch, { left: -9, borderLeftColor: 'transparent' }]} />
      <View style={[styles.notch, { right: -9, borderRightColor: 'transparent' }]} />
    </View>
  );
}

/** Fades and lifts a block in once. Skipped for reduced motion. Use for the first few list items only. */
export function Reveal({ children, delay = 0, style }) {
  const [v] = useState(() => new Animated.Value(0));
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let on = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((r) => {
        if (!on) return;
        setReduce(r);
        if (r) v.setValue(1);
      })
      .catch(() => {});
    Animated.timing(v, { toValue: 1, duration: 320, delay, easing: Easing.out(Easing.exp), useNativeDriver: true }).start();
    return () => {
      on = false;
    };
  }, [v, delay]);
  return (
    <Animated.View style={[{ opacity: reduce ? 1 : v, transform: [{ translateY: reduce ? 0 : v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }, style]}>
      {children}
    </Animated.View>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* Actions                                                                                         */
/* ---------------------------------------------------------------------------------------------- */

const BUTTON = {
  primary: { bg: colors.field, fg: colors.white, border: colors.field },
  tonal: { bg: colors.fieldTint, fg: colors.fieldDeep, border: colors.fieldTint },
  secondary: { bg: colors.slip, fg: colors.fieldDeep, border: colors.rule },
  ghost: { bg: 'transparent', fg: colors.field, border: 'transparent' },
  danger: { bg: colors.chilli, fg: colors.white, border: colors.chilli },
  onDark: { bg: colors.wheat, fg: colors.ink, border: colors.wheat },
  onDarkOutline: { bg: 'transparent', fg: colors.white, border: colors.canalSoft },
};

export function Button({ title, onPress, icon, variant = 'primary', loading, disabled, style, small, accessibilityLabel }) {
  const v = BUTTON[variant] || BUTTON.primary;
  const off = disabled || loading;
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      accessibilityLabel={accessibilityLabel || title}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        { backgroundColor: v.bg, borderColor: v.border, opacity: off ? 0.5 : 1, transform: [{ scale: pressed && !off ? 0.98 : 1 }] },
        style,
      ]}
    >
      <ButtonInner v={v} icon={icon} title={title} small={small} loading={loading} />
    </Pressable>
  );
}

function ButtonInner({ v, icon, title, small, loading }) {
  const { lang } = useI18n();
  if (loading) return <ActivityIndicator color={v.fg} />;
  return (
    <View style={{ flexDirection: lang === 'ur' ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      {icon ? <Icon name={icon} size={small ? 18 : 22} color={v.fg} /> : null}
      {title ? (
        <Txt weight="semibold" size={small ? 15 : 16} color={v.fg} center numberOfLines={1} style={{ flexShrink: 1 }}>
          {title}
        </Txt>
      ) : null}
    </View>
  );
}

/** Square icon-only button with a 48 px target. */
export function IconButton({ icon, onPress, label, accessibilityState, color = colors.ink, style }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={accessibilityState}
      hitSlop={4}
      style={({ pressed }) => [{ width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: pressed ? colors.paperDeep : 'transparent' }, style]}
    >
      <Icon name={icon} size={26} color={color} />
    </Pressable>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* Forms                                                                                           */
/* ---------------------------------------------------------------------------------------------- */

export function Field({ label, error, hint, children }) {
  return (
    <View style={{ marginBottom: space(4) }}>
      {label ? <Txt weight="bold" size={14} style={{ marginBottom: 7 }}>{label}</Txt> : null}
      {children}
      {hint && !error ? <Txt size={13} muted style={{ marginTop: 4 }}>{hint}</Txt> : null}
      {error ? (
        <Row style={{ gap: 4, marginTop: 4 }}>
          <Icon name="alert-circle-outline" size={16} color={colors.chilli} />
          <Txt size={13} color={colors.chilli} style={{ flex: 1 }}>{error}</Txt>
        </Row>
      ) : null}
    </View>
  );
}

export function Input({ label, error, hint, style, prefix, ...props }) {
  const { lang } = useI18n();
  const [focused, setFocused] = useState(false);
  const urdu = lang === 'ur' && !props.keyboardType;
  const f = fontFor(lang, { weight: 'regular', size: 16 });
  const family = props.keyboardType ? 'Sans-400' : f.fontFamily; // digits and phone numbers are Latin in both languages
  return (
    <Field label={label} error={error} hint={hint}>
      <View style={[styles.inputWrap, focused && styles.inputFocus, error && styles.inputError, { flexDirection: lang === 'ur' ? 'row-reverse' : 'row' }, props.multiline && { alignItems: 'flex-start' }]}>
        {prefix ? <Txt muted weight="semibold" style={{ marginHorizontal: 12 }}>{prefix}</Txt> : null}
        <TextInput
          placeholderTextColor={colors.inkSoft}
          accessibilityLabel={label}
          {...props}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={[
            styles.inputText,
            webNoOutline,
            { fontFamily: family, textAlign: urdu ? 'right' : 'left' },
            props.multiline && { minHeight: 96, textAlignVertical: 'top', paddingTop: 12 },
            style,
          ]}
        />
      </View>
    </Field>
  );
}

/** Dropdown-style picker that opens a searchable list in a full-screen modal. */
export function Select({ label, value, options, onChange, placeholder, error }) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const rtl = useRtl();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const current = options.find((o) => o.value === value);
  const shown = q ? options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase()) || String(o.value).includes(q.toLowerCase())) : options;
  const close = () => {
    setOpen(false);
    setQ('');
  };
  return (
    <Field label={label} error={error}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label || ''} ${current ? current.label : ''}`}
        style={({ pressed }) => [styles.inputWrap, error && styles.inputError, { flexDirection: rtl, paddingHorizontal: 14 }, pressed && { backgroundColor: colors.paperDeep }]}
        onPress={() => setOpen(true)}
      >
        <Txt style={{ flex: 1 }} muted={!current} numberOfLines={1}>{current ? current.label : placeholder || t('select')}</Txt>
        <Icon name="chevron-down" size={22} color={colors.inkSoft} />
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={close}>
        <View style={{ flex: 1, backgroundColor: colors.paper, paddingTop: Math.max(insets.top, 12) }}>
          <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', flex: 1 }}>
            <Row between style={{ paddingHorizontal: 16, marginBottom: 8 }}>
              <Txt variant="title" style={{ flex: 1 }}>{label}</Txt>
              <IconButton icon="close" label={t('cancel')} onPress={close} />
            </Row>
            {options.length > 8 ? (
              <View style={{ paddingHorizontal: 16 }}>
                <Input value={q} onChangeText={setQ} placeholder="…" accessibilityLabel={t('search')} />
              </View>
            ) : null}
            <FlatList
              data={shown}
              keyExtractor={(o) => String(o.value)}
              contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
              renderItem={({ item }) => {
                const on = item.value === value;
                return (
                  <Pressable
                    onPress={() => {
                      onChange(item.value);
                      close();
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={({ pressed }) => [styles.option, { flexDirection: rtl }, on && { backgroundColor: colors.fieldTint }, pressed && { backgroundColor: colors.paperDeep }]}
                  >
                    <Txt size={17} weight={on ? 'semibold' : 'regular'} style={{ flex: 1 }}>{item.label}</Txt>
                    {on ? <Icon name="check" size={22} color={colors.field} /> : null}
                  </Pressable>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </Field>
  );
}

function useRtl() {
  const { lang } = useI18n();
  return lang === 'ur' ? 'row-reverse' : 'row';
}

/** Horizontal filter chips. options: [{ value, label }] */
export function Chips({ options, value, onChange, style, wrap = false }) {
  const chips = options.map((o) => {
    const active = o.value === value;
    return (
      <Pressable
        key={String(o.value)}
        onPress={() => onChange(o.value)}
        hitSlop={{ top: 2, bottom: 2 }}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && !active && { backgroundColor: colors.paperDeep }]}
      >
        {active ? <Icon name="check" size={16} color={colors.white} /> : null}
        <Txt size={14} weight={active ? 'semibold' : 'regular'} color={active ? colors.white : colors.ink}>{o.label}</Txt>
      </Pressable>
    );
  });
  if (wrap) return <Row style={[{ flexWrap: 'wrap', gap: 8, paddingVertical: 2 }, style]}>{chips}</Row>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[{ flexGrow: 0 }, style]} contentContainerStyle={{ gap: 8, paddingVertical: 2, paddingRight: 8 }}>
      {chips}
    </ScrollView>
  );
}

/** Equal-width segmented control for 2 to 4 short options. */
export function Segmented({ options, value, onChange, style }) {
  const { lang } = useI18n();
  return (
    <View style={[styles.segWrap, { flexDirection: lang === 'ur' ? 'row-reverse' : 'row' }, style]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.seg, active && styles.segActive]}
          >
            <Txt size={15} weight={active ? 'bold' : 'regular'} color={active ? colors.white : colors.ink} center numberOfLines={1}>{o.label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* Surfaces                                                                                        */
/* ---------------------------------------------------------------------------------------------- */

const CARD_TONES = {
  default: { bg: colors.slip, border: colors.rule },
  tint: { bg: colors.fieldTint, border: colors.fieldTint },
  dark: { bg: colors.canal, border: colors.canal },
  warn: { bg: colors.amberTint, border: colors.amberTint },
  danger: { bg: colors.chilliTint, border: colors.chilliTint },
  info: { bg: colors.kashiTint, border: colors.kashiTint },
  ghost: { bg: 'transparent', border: colors.rule },
};

export function Card({ children, style, onPress, tone = 'default' }) {
  const c = CARD_TONES[tone] || CARD_TONES.default;
  const base = [styles.card, { backgroundColor: c.bg, borderColor: c.border }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [...base, pressed && { backgroundColor: tone === 'default' ? colors.paperDeep : c.bg, opacity: tone === 'default' ? 1 : 0.9 }]}>
      {children}
    </Pressable>
  );
}

/** Tappable row: tinted icon tile, title, optional subtitle, chevron. */
export function ListRow({ icon, title, subtitle, onPress, right, tone = 'default', style }) {
  const { lang } = useI18n();
  const tile = tone === 'accent' ? { bg: colors.wheatTint, fg: colors.ink } : { bg: colors.fieldTint, fg: colors.field };
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [styles.listRow, { flexDirection: lang === 'ur' ? 'row-reverse' : 'row', backgroundColor: pressed ? colors.paperDeep : colors.slip }, style]}
    >
      {icon ? (
        <View style={[styles.rowIcon, { backgroundColor: tile.bg }]}>
          <Icon name={icon} size={24} color={tile.fg} />
        </View>
      ) : null}
      <View style={{ flex: 1, marginHorizontal: 12 }}>
        <Txt weight="semibold" size={16} numberOfLines={2}>{title}</Txt>
        {subtitle ? <Txt size={13} muted numberOfLines={2}>{subtitle}</Txt> : null}
      </View>
      {right}
      <Chevron />
    </Pressable>
  );
}

/** Grouped list container: rows share one border with hairline separators. */
export function Group({ children, style }) {
  const items = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <View style={[{ borderWidth: 1, borderColor: colors.rule, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.slip, marginBottom: space(3) }, style]}>
      {items.map((c, i) => (
        <View key={i} style={i > 0 ? { borderTopWidth: 1, borderTopColor: colors.rule } : null}>{c}</View>
      ))}
    </View>
  );
}

/** Ledger line: label on one side, tabular value on the other. */
export function LedgerRow({ label, value, strong, tone, num = true, style }) {
  const color = tone || colors.ink;
  return (
    <Row between style={[{ paddingVertical: 8, gap: 12 }, style]}>
      <Txt muted={!strong} weight={strong ? 'semibold' : 'regular'} size={strong ? 16 : 15} style={{ flexShrink: 1 }}>{label}</Txt>
      {num ? (
        <Txt num weight="bold" size={strong ? 26 : 20} color={color}>{value}</Txt>
      ) : (
        <Txt weight="semibold" size={15} color={color}>{value}</Txt>
      )}
    </Row>
  );
}

/** Aligned columns for review lists on larger screens. */
export function TableRow({ cells, widths, heading = false, onPress }) {
  const row = (
    <Row style={{
      minHeight: heading ? 44 : 68,
      padding: 13,
      gap: 12,
      backgroundColor: heading ? colors.fieldTint : colors.slip,
      borderColor: colors.rule,
      borderWidth: 1,
      borderRadius: radius.md,
      marginBottom: 6,
    }}>
      {cells.map((cell, i) => (
        <View key={i} style={{ flex: widths[i], minWidth: 0, alignItems: 'stretch' }}>
          {heading ? <Txt muted size={13} weight="bold">{cell}</Txt> : cell}
        </View>
      ))}
    </Row>
  );
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress}>{row}</Pressable> : row;
}

/** Price as read from a rate board: small currency label, big display numerals, optional unit. */
export function Price({ value, size = 28, color = colors.ink, unit, light }) {
  const { t } = useI18n();
  const muted = light ? colors.canalSoft : colors.inkSoft;
  return (
    <Row style={{ alignItems: 'baseline', gap: 5, flexWrap: 'wrap' }}>
      <Txt size={Math.max(12, size * 0.42)} weight="semibold" color={muted}>{t('rs')}</Txt>
      <Txt num weight="bold" size={size} color={color}>{formatPKR(value)}</Txt>
      {unit ? <Txt size={Math.max(12, size * 0.4)} color={muted}>/ {unit}</Txt> : null}
    </Row>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* Status, badges, feedback                                                                        */
/* ---------------------------------------------------------------------------------------------- */

const TONES = {
  ok: [colors.fieldDeep, colors.fieldTint],
  info: [colors.kashi, colors.kashiTint],
  warn: [colors.amber, colors.amberTint],
  danger: [colors.chilli, colors.chilliTint],
  mute: [colors.inkSoft, colors.paperDeep],
};
const STATUS_TONE = {
  awaiting_payment: 'warn',
  funded: 'info',
  delivered: 'info',
  disputed: 'danger',
  released: 'ok',
  resolved: 'ok',
  cancelled: 'mute',
  pending: 'warn',
  accepted: 'ok',
  rejected: 'danger',
  withdrawn: 'mute',
  active: 'ok',
  sold: 'info',
  closed: 'mute',
};

/** Tinted label with a leading dot (state is never colour alone). */
export function Badge({ label, color = colors.fieldDeep, bg = colors.fieldTint, dot, style }) {
  const { lang } = useI18n();
  return (
    <View style={[styles.badge, { backgroundColor: bg, flexDirection: lang === 'ur' ? 'row-reverse' : 'row' }, style]}>
      {dot ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} /> : null}
      <Txt size={12} weight="bold" color={color} numberOfLines={1}>{label}</Txt>
    </View>
  );
}

export function StatusBadge({ status }) {
  const { t } = useI18n();
  const [fg, bg] = TONES[STATUS_TONE[status] || 'mute'];
  return <Badge label={t(`st_${status}`)} color={fg} bg={bg} dot />;
}

/** Sack-stencil stamp, used for the crop grade. */
export function Stamp({ label, color = colors.ink, style }) {
  const { lang } = useI18n();
  return (
    <View style={[{ borderWidth: 1.5, borderColor: color, borderRadius: 4, paddingHorizontal: 6, paddingVertical: lang === 'ur' ? 0 : 1, alignSelf: 'flex-start' }, style]}>
      <Txt num={lang !== 'ur'} weight="bold" size={13} color={color} style={{ letterSpacing: 0.6, lineHeight: lang === 'ur' ? 24 : 16 }}>{String(label).toUpperCase()}</Txt>
    </View>
  );
}

export function Loading({ inline }) {
  return (
    <View style={{ flex: inline ? 0 : 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      <ActivityIndicator size="large" color={colors.field} />
    </View>
  );
}

/** Placeholder rows while a list loads. Static (no animation) to stay cheap on low-end phones. */
export function SkeletonList({ count = 3 }) {
  return Array.from({ length: count }, (_, i) => (
    <View key={i} style={[styles.card, { flexDirection: 'row', gap: 12, padding: 12 }]}>
      <View style={{ width: 96, height: 96, borderRadius: radius.md, backgroundColor: colors.paperDeep }} />
      <View style={{ flex: 1, gap: 10, paddingTop: 6 }}>
        <View style={{ height: 14, width: '55%', borderRadius: 4, backgroundColor: colors.paperDeep }} />
        <View style={{ height: 12, width: '80%', borderRadius: 4, backgroundColor: colors.paperDeep }} />
        <View style={{ height: 22, width: '40%', borderRadius: 4, backgroundColor: colors.paperDeep }} />
      </View>
    </View>
  ));
}

export function Empty({ text, hint, icon = 'sprout-outline', action }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.fieldTint, alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
        <Icon name={icon} size={36} color={colors.field} />
      </View>
      <Txt weight="semibold" size={17} center>{text}</Txt>
      {hint ? <Txt muted center style={{ marginTop: 4 }}>{hint}</Txt> : null}
      {action ? <View style={{ marginTop: 16, alignSelf: 'stretch' }}>{action}</View> : null}
    </View>
  );
}

export function ErrorBox({ error, onRetry }) {
  const { t } = useI18n();
  if (!error) return null;
  return (
    <Card tone="danger" style={{ gap: 4 }}>
      <Row style={{ gap: 8, alignItems: 'flex-start' }}>
        <Icon name="alert-circle-outline" size={22} color={colors.chilli} />
        <Txt color={colors.chilli} weight="semibold" style={{ flex: 1 }}>{error.message || String(error)}</Txt>
      </Row>
      {onRetry ? <Button small variant="ghost" title={t('retry')} onPress={onRetry} style={{ alignSelf: 'flex-start' }} /> : null}
    </Card>
  );
}

export function Section({ title, children, right, style }) {
  return (
    <View style={[{ marginBottom: space(6) }, style]}>
      {title || right ? (
        <Row between style={{ marginBottom: space(3), minHeight: 32, gap: 10 }}>
          {title ? <Txt variant="heading" size={21} style={{ flexShrink: 1 }}>{title}</Txt> : <View />}
          {right}
        </Row>
      ) : null}
      {children}
    </View>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* Layout                                                                                          */
/* ---------------------------------------------------------------------------------------------- */

/** Style for a centred readable column (works as a ScrollView/FlatList contentContainerStyle). */
export function useColumn(extra) {
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  return [{ width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', padding: wide ? space(8) : space(4), paddingBottom: wide ? 56 : 96 }, extra];
}

export function useIsWide() {
  return useWindowDimensions().width >= WIDE;
}

export function Screen({ children, scroll = true, refreshControl, style }) {
  const column = useColumn(style);
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: colors.paper }, style]}>{children}</View>;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.paper }} contentContainerStyle={column} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
      {children}
    </ScrollView>
  );
}

/** Main content and a secondary panel, stacked on smaller screens. */
export function PageColumns({ children, aside }) {
  const wide = useIsWide();
  const split = wide && Boolean(aside);
  return (
    <Row style={{ gap: 16, alignItems: 'flex-start', ...(split ? {} : { flexDirection: 'column' }) }}>
      <View style={split ? { flex: 1.15, minWidth: 0 } : { alignSelf: 'stretch', maxWidth: wide ? 700 : undefined }}>{children}</View>
      {aside ? <View style={split ? { flex: 1, minWidth: 0 } : { alignSelf: 'stretch' }}>{aside}</View> : null}
    </Row>
  );
}

/** Which of the four escrow stages an order is in (0 pay, 1 escrow, 2 delivered, 3 complete). */
export function orderStep(status) {
  switch (status) {
    case 'awaiting_payment':
      return { step: 0 };
    case 'funded':
      return { step: 1 };
    case 'delivered':
      return { step: 2 };
    case 'disputed':
      return { step: 2, problem: true };
    case 'released':
    case 'resolved':
      return { step: 3 };
    default:
      return { step: -1 };
  }
}

/** Step track for an escrow order. */
export function Stepper({ steps, current, problem }) {
  const { lang } = useI18n();
  return (
    <View style={{ flexDirection: lang === 'ur' ? 'row-reverse' : 'row', alignItems: 'flex-start' }}>
      {steps.map((label, i) => {
        const done = i < current;
        const here = i === current;
        const bad = here && problem;
        const fill = bad ? colors.chilli : done ? colors.field : here ? colors.wheat : colors.paper;
        const line = i < current ? colors.field : colors.rule;
        return (
          <View key={label} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ flexDirection: lang === 'ur' ? 'row-reverse' : 'row', alignItems: 'center', alignSelf: 'stretch' }}>
              <View style={{ flex: 1, height: 3, backgroundColor: i === 0 ? 'transparent' : i <= current ? colors.field : colors.rule }} />
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: fill, borderWidth: 2, borderColor: bad ? colors.chilli : done || here ? (here ? colors.wheat : colors.field) : colors.rule, alignItems: 'center', justifyContent: 'center' }}>
                {done ? <Icon name="check" size={15} color={colors.white} /> : bad ? <Icon name="exclamation-thick" size={15} color={colors.white} /> : null}
              </View>
              <View style={{ flex: 1, height: 3, backgroundColor: i === steps.length - 1 ? 'transparent' : line }} />
            </View>
            <Txt size={12} weight={here ? 'bold' : 'regular'} muted={!here && !done} center style={{ marginTop: 6 }} numberOfLines={2}>{label}</Txt>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: radius.md,
    borderWidth: 1,
    marginVertical: 4,
  },
  btnSmall: { minHeight: MIN_TOUCH, paddingVertical: 6, paddingHorizontal: 16 },
  inputWrap: {
    minHeight: 52,
    alignItems: 'center',
    backgroundColor: colors.slip,
    borderWidth: 1,
    borderColor: colors.rule,
    borderRadius: radius.md,
  },
  inputFocus: { borderColor: colors.field },
  inputError: { borderColor: colors.chilli },
  inputText: { flex: 1, minWidth: 0, minHeight: 50, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, color: colors.ink },
  option: { minHeight: 56, paddingHorizontal: 20, paddingVertical: 12, alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth * 2, borderColor: colors.rule },
  card: {
    borderRadius: radius.lg,
    padding: space(5),
    marginBottom: space(3),
    borderWidth: 1,
  },
  chip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    borderRadius: radius.md,
    backgroundColor: colors.slip,
    borderWidth: 1,
    borderColor: colors.rule,
  },
  chipActive: { backgroundColor: colors.field, borderColor: colors.field },
  segWrap: { backgroundColor: colors.paperDeep, borderRadius: radius.md, padding: 3, gap: 3 },
  seg: { flex: 1, minHeight: 44, borderRadius: radius.md - 3, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  segActive: { backgroundColor: colors.fieldDeep },
  listRow: { minHeight: 68, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center' },
  rowIcon: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 6, alignSelf: 'flex-start', alignItems: 'center', gap: 6 },
  notch: { position: 'absolute', top: 0, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.rule },
});
