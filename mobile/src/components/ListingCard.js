import { View } from 'react-native';
import { router } from 'expo-router';
import { formatPKR, pick, useI18n } from '../i18n';
import { colors } from '../theme';
import { Card, Icon, Price, Row, Stamp, StatusBadge, Txt } from './ui';
import CropTile from './CropTile';
import RateRuler, { RulerVerdict } from './RateRuler';

export default function ListingCard({ listing, showStatus, style }) {
  const { t, lang } = useI18n();
  const name = pick(listing.cropName, lang);
  const ai = listing.aiPrice?.predicted ? listing.aiPrice : null;
  return (
    <Card onPress={() => router.push(`/listing/${listing.id}`)} style={[{ padding: 11, flex: 1 }, style]}>
      <CropTile cropId={listing.crop} name={name} upload={listing.images?.[0]} markReference />
      <View style={{ paddingHorizontal: 3, paddingTop: 10, paddingBottom: 3, gap: 5 }}>
        <Row between style={{ gap: 8, alignItems: 'flex-start' }}>
          <Txt variant="heading" size={lang === 'ur' ? 17 : 20} numberOfLines={1} style={{ flex: 1 }}>{name}</Txt>
          {showStatus ? <StatusBadge status={listing.status} /> : <Stamp label={`${t('grade')} ${listing.grade}`} />}
        </Row>
        <Txt size={13} muted numberOfLines={1}>
          {listing.quantity} {t('maund')} · {pick(listing.districtName, lang)}
          {listing.distanceKm !== undefined ? ` · ${listing.distanceKm} ${t('km')}` : ''}
        </Txt>
        <Price value={listing.askingPrice} size={26} unit={t('maund')} />
        {ai ? (
          <View style={{ gap: 4, marginTop: 2 }}>
            <RateRuler compact low={ai.low} high={ai.high} predicted={ai.predicted} value={listing.askingPrice} />
            <RulerVerdict low={ai.low} high={ai.high} value={listing.askingPrice} />
          </View>
        ) : null}
        {listing.bidCount ? (
          <Row style={{ gap: 6 }}>
            <Icon name="gavel" size={16} color={colors.amber} />
            <Txt size={13} weight="semibold" color={colors.amber}>
              {listing.bidCount} {t('bids')} · {formatPKR(listing.highestBid)}
            </Txt>
          </Row>
        ) : null}
      </View>
    </Card>
  );
}
