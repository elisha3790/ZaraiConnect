/*
 * Rate Ruler: the signature element. A horizontal rule showing the AI fair-price range (green band),
 * the model's price (tick) and the price being judged (marker: an asking price or a bid).
 * The marker slides from the fair tick to its own position once when it first appears.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { formatPKR, useI18n } from '../i18n';
import { colors } from '../theme';
import { Row, Txt } from './ui';

export function rulerVerdict(low, high, value) {
  if (value < low) return 'below';
  if (value > high) return 'above';
  return 'fair';
}

const TONE = {
  below: colors.kashi,
  fair: colors.field,
  above: colors.amber,
};

export function RulerVerdict({ low, high, value }) {
  const { t } = useI18n();
  const v = rulerVerdict(low, high, value);
  return (
    <Row style={{ gap: 6 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: TONE[v] }} />
      <Txt size={13} weight="semibold" color={TONE[v]}>
        {v === 'below' ? t('rulerBelow') : v === 'above' ? t('rulerAbove') : t('rulerFair')}
      </Txt>
    </Row>
  );
}

export default function RateRuler({ low, high, predicted, value, valueLabel, compact = false, animate = true }) {
  const { t } = useI18n();
  const [width, setWidth] = useState(0);
  const [slide] = useState(() => new Animated.Value(0));
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled?.().then(setReduce).catch(() => {});
  }, []);

  const lo = Math.min(low, value);
  const hi = Math.max(high, value);
  const pad = (hi - lo) * 0.28 || hi * 0.1;
  const d0 = lo - pad;
  const d1 = hi + pad;
  const x = (v) => Math.max(0, Math.min(1, (v - d0) / (d1 - d0))) * width;
  const fairX = x(predicted ?? (low + high) / 2);
  const valueX = x(value);
  const verdict = rulerVerdict(low, high, value);

  useEffect(() => {
    if (!width) return;
    if (!animate || reduce) {
      slide.setValue(1);
      return;
    }
    Animated.timing(slide, { toValue: 1, duration: 450, easing: Easing.out(Easing.exp), useNativeDriver: true }).start();
  }, [width, animate, reduce, slide]);

  const trackH = compact ? 6 : 10;
  const marker = compact ? 14 : 20;
  const LABEL_W = 96;
  const labelLeft = Math.max(0, Math.min(width - LABEL_W, valueX - LABEL_W / 2));
  const bandLeft = x(low);
  const bandW = Math.max(4, x(high) - x(low));

  return (
    <View
      accessible
      accessibilityLabel={`${valueLabel || ''} ${formatPKR(value)}. ${t('rulerAi')} ${formatPKR(low)} - ${formatPKR(high)}.`}
      style={{ direction: 'ltr' }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {!compact && width ? (
        <View style={{ height: 30 }}>
          <View style={[styles.valueLabel, { left: labelLeft, width: LABEL_W }]}>
            <Txt num size={18} weight="bold" color={TONE[verdict]} center style={{ lineHeight: 20 }}>
              {formatPKR(value)}
            </Txt>
          </View>
        </View>
      ) : null}

      <View style={{ height: marker, justifyContent: 'center' }}>
        <View style={{ height: trackH, borderRadius: trackH / 2, backgroundColor: colors.paperDeep }} />
        {width ? (
          <>
            <Animated.View
              style={{
                position: 'absolute',
                left: bandLeft,
                width: bandW,
                height: trackH,
                borderRadius: trackH / 2,
                backgroundColor: colors.field,
                opacity: slide,
                transform: [{ scaleX: slide.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }],
              }}
            />
            <View style={{ position: 'absolute', left: fairX - 1, width: 2, height: trackH + 6, top: (marker - trackH - 6) / 2, backgroundColor: colors.wheat }} />
            <Animated.View
              style={{
                position: 'absolute',
                left: fairX - marker / 2,
                width: marker,
                height: marker,
                borderRadius: marker / 2,
                backgroundColor: colors.ink,
                borderWidth: compact ? 2 : 3,
                borderColor: colors.slip,
                transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, valueX - fairX] }) }],
              }}
            />
          </>
        ) : null}
      </View>

      {!compact && width ? (
        <Row between style={{ marginTop: 6, flexDirection: 'row' }}>
          <Txt num size={14} weight="bold" color={colors.inkSoft}>{formatPKR(low)}</Txt>
          <Txt size={12} muted>{t('rulerAi')}</Txt>
          <Txt num size={14} weight="bold" color={colors.inkSoft}>{formatPKR(high)}</Txt>
        </Row>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  valueLabel: { position: 'absolute', top: 0, alignItems: 'center' },
});
