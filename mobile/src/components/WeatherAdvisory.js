import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { useNow } from '../hooks';
import { useI18n } from '../i18n';
import { buildWeatherPlan, directionIndex } from '../data/weatherAdvisory';
import { alertCopy, compass, diseaseCopy, taskActions, words } from '../data/weatherCopy';
import { cropStageCare } from '../data/weatherCropCare';
import { ADVISORY_COLORS, colors, radius } from '../theme';
import { Button, Card, Icon, Row, Section, Select, Txt } from './ui';

const stages = ['unknown', 'planting', 'growing', 'reproductive', 'harvest'];
const tones = { suitable: 'good', check: 'info', delay: 'warning', unavailable: 'info', high: 'danger', moderate: 'warning', low: 'good' };
const icons = { spray: 'spray', irrigation: 'watering-can-outline', fertilizer: 'leaf', harvest: 'barley', sowing: 'seed-outline' };

function Status({ status, label }) {
  const tone = ADVISORY_COLORS[tones[status] || 'info'];
  return (
    <Row style={[styles.badge, { backgroundColor: tone.bg }]}>
      <Icon name={tone.icon} size={15} color={tone.fg} />
      <Txt size={13} weight="semibold" color={tone.fg} style={{ flexShrink: 1 }}>{label}</Txt>
    </Row>
  );
}

function Activity({ task, local, pick, timeWindow, showWindows = false }) {
  return (
    <View style={styles.item}>
      <Row style={styles.chipRow}>
        <Icon name={icons[task.id]} size={21} color={colors.field} />
        <Txt weight="bold" style={{ flexShrink: 1 }}>{local(task.id)}</Txt>
      </Row>
      {showWindows && task.windows.length ? task.windows.map((window) => (
        <Txt key={window.start} size={14}>{timeWindow(window)}</Txt>
      )) : (
        <>
          <Status status={task.status} label={local(task.status)} />
          <Txt size={14}>{local(task.reason)}</Txt>
          {!showWindows ? <Txt size={14} muted>{pick(taskActions[task.id])}</Txt> : null}
        </>
      )}
    </View>
  );
}

export default function WeatherAdvisory({ weather, crop, setCrop, stage, setStage, onRefresh, refreshing }) {
  const { t, lang } = useI18n();
  const { cropOptions, cropName } = useApp();
  const [dryHours, setDryHours] = useState(4);
  const minute = useNow(60_000);
  const pick = (pair) => pair?.[lang === 'ur' ? 1 : 0] ?? '';
  const local = (key, values = {}) => Object.entries(values).reduce(
    (label, [name, value]) => label.replace(`{${name}}`, String(value)), pick(words[key]),
  );
  const locale = lang === 'ur' ? 'ur-PK' : 'en-PK';
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const time = new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const date = new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Karachi', weekday: 'short', day: 'numeric', month: 'short' });
  const timeWindow = (window) => `${date.format(window.start)} · ${time.format(window.start)}–${time.format(window.end)}`;
  const plan = buildWeatherPlan(weather, crop, stage, dryHours, Math.max(minute, Date.parse(weather.fetchedAt) || 0));
  const [spray, irrigation, fertilizer, harvest] = plan.tasks;
  const [best, ...alternatives] = spray.windows;
  const disease = diseaseCopy[plan.disease.id];
  const fieldCare = cropStageCare(crop, stage);
  const careAlert = plan.alerts.find((alert) => ['heavyRain', 'frost', 'extremeHeat', 'strongWind'].includes(alert.id));
  const cause = plan.disease.reason === plan.disease.id ? pick(disease?.why) : local(plan.disease.reason);

  return (
    <>
      {plan.stale || !plan.hasHourly || plan.partial ? (
        <Card tone="tint" style={styles.notice}>
          <Txt size={14}>{local(plan.stale ? 'stale' : !plan.hasHourly ? 'noHourly' : 'partial')}</Txt>
          {plan.stale || !plan.hasHourly ? <Button title={local('refresh')} icon="refresh" variant="tonal" onPress={onRefresh} loading={refreshing} /> : null}
        </Card>
      ) : null}

      <Section title={local('tasks')}>
        <Card style={styles.stack}>
          <Txt variant="heading" size={17}>{cropName(crop)}</Txt>
          {plan.tasks.map((task) => <Activity key={task.id} task={task} local={local} pick={pick} />)}
        </Card>
      </Section>

      <Section title={local('cropAdvice')}>
        <Card style={styles.stack}>
          <Select label={t('crop')} value={crop} options={cropOptions} onChange={(value) => { setCrop(value); setStage('unknown'); }} />
          <Select label={local('stage')} value={stage}
            options={stages.map((value) => ({ value, label: local(value === 'harvest' ? 'harvestStageLabel' : value) }))}
            onChange={setStage} />
          <View style={styles.item}>
            <Txt weight="bold">{local('care')}</Txt>
            <Txt size={14}>{pick(fieldCare)}</Txt>
            {careAlert ? <Txt size={14} muted>{pick(alertCopy[careAlert.id][1])}</Txt> : null}
          </View>
          {plan.sowing ? (
            <>
              <Activity task={plan.sowing} local={local} pick={pick} />
              {plan.sowing.windows[0] ? <Txt size={14} muted>{timeWindow(plan.sowing.windows[0])}</Txt> : null}
            </>
          ) : null}
        </Card>
      </Section>

      <Section title={local('sprayTitle')}>
        <Card style={styles.stack}>
          <Select label={local('dryHours')} value={dryHours}
            options={[1, 2, 3, 4, 6, 8, 12, 24].map((value) => ({ value, label: local(value === 1 ? 'hour' : 'hours', { n: value }) }))}
            onChange={setDryHours} />
          <Txt muted size={13}>{local('dryHelp')}</Txt>
          <Status status={spray.status} label={local(spray.status)} />
          <Txt size={14}>{local(spray.reason)}</Txt>
          {best ? (
            <View style={styles.item}>
              <Txt weight="bold">{local('best')} · {timeWindow(best)}</Txt>
              <Txt size={14}>{local('readings', { temp: number.format(best.temp), humidity: number.format(best.humidity) })}</Txt>
              <Txt size={14}>{local('windFrom', { name: pick(compass[directionIndex(best.windFrom)]) })} · {local('windReadings', { wind: number.format(best.windKmh), gust: number.format(best.gustKmh) })}</Txt>
              <Txt size={14}>{local('rainReadings', { chance: number.format(best.rainChance), mm: number.format(best.rainMm) })}</Txt>
            </View>
          ) : <Txt size={14} muted>{local('noWindows')}</Txt>}
          {alternatives.length ? (
            <View style={styles.item}>
              <Txt weight="bold">{local('alternatives')}</Txt>
              {alternatives.map((window) => <Txt key={window.start} size={14}>{timeWindow(window)}</Txt>)}
            </View>
          ) : null}
          <Txt size={13} muted>{local('sprayLabel')}</Txt>
        </Card>
      </Section>

      <Section title={local('disease')}>
        <Card style={styles.stack}>
          {disease ? <Txt weight="bold">{pick(disease.name)}</Txt> : null}
          <Status status={plan.disease.level} label={local(plan.disease.level === 'high' ? 'highest' : plan.disease.level)} />
          <Txt size={14}>{cause}</Txt>
          {Number.isFinite(plan.disease.longest) ? (
            <Txt size={13} muted>{local('diseaseMetrics', { hours: plan.disease.longest, rain: number.format(plan.disease.rainMm) })}</Txt>
          ) : null}
          {disease && plan.disease.level !== 'unavailable' ? <Txt size={14}>{pick(disease.action)}</Txt> : null}
          <Txt size={13} muted>{local('riskScope')}</Txt>
          {disease && plan.disease.level !== 'unavailable' ? (
            <Txt size={13} weight="semibold" color={colors.fieldDeep} accessibilityRole="link"
              onPress={() => Linking.openURL(disease.source).catch(() => {})}>{local('diseaseSource')}</Txt>
          ) : null}
        </Card>
      </Section>

      <Section title={local('windows')}>
        <Card style={styles.stack}>
          <Txt size={13} muted>{local('timeBasis')}</Txt>
          {[spray, irrigation, fertilizer, harvest].map((task) => (
            <Activity key={task.id} task={task} local={local} pick={pick} timeWindow={timeWindow} showWindows />
          ))}
          {plan.hasHourly ? <Txt size={12} muted>{local('hourlySource')}</Txt> : null}
        </Card>
      </Section>

      <Section title={local('alerts')}>
        <Card style={styles.stack}>
          {plan.alerts.length ? plan.alerts.map((alert) => {
            const [title, action, unit] = alertCopy[alert.id];
            const when = Number.isFinite(alert.time) ? `${date.format(alert.time)} · ${time.format(alert.time)}`
              : date.format(new Date(`${alert.date}T00:00:00+05:00`));
            return (
              <View key={alert.id} style={styles.item}>
                <Status status={['heavyRain', 'thunder', 'extremeCold'].includes(alert.id) ? 'high' : 'delay'} label={pick(title)} />
                <Txt weight="semibold" size={14}>{when}{Number.isFinite(alert.value) && unit ? ` · ${number.format(alert.value)} ${unit}` : ''}</Txt>
                <Txt size={14}>{pick(action)}</Txt>
              </View>
            );
          }) : <Txt size={14}>{local(plan.stale ? 'stale' : !plan.hasHourly ? 'noHourly' : 'noAlert')}</Txt>}
          <Txt size={13} muted>{local('alertScope')}</Txt>
          <Txt size={13} weight="semibold" color={colors.fieldDeep} accessibilityRole="link"
            onPress={() => Linking.openURL('https://weather.gov.pk/').catch(() => {})}>
            {lang === 'ur' ? 'محکمہ موسمیات پاکستان' : 'Pakistan Meteorological Department'}
          </Txt>
        </Card>
      </Section>
    </>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', maxWidth: '100%', paddingVertical: 4, paddingHorizontal: 8, borderRadius: radius.sm, gap: 5 },
  chipRow: { gap: 8 },
  stack: { gap: 12 },
  item: { gap: 7, borderTopWidth: 1, borderTopColor: colors.rule, paddingTop: 10 },
  notice: { gap: 8, marginBottom: 20 },
});
