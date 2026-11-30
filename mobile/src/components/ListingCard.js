import { Image, View } from 'react-native';
import { router } from 'expo-router';
import { fileUrl } from '../config';
import { formatPKR, pick, useI18n } from '../i18n';
import { colors } from '../theme';
import { Card, Icon, Price, Row, Stamp, StatusBadge, Txt } from './ui';
import CropTile from './CropTile';
import RateRuler, { RulerVerdict } from './RateRuler';

export default function ListingCard({ listing, showStatus, style }) {
  const { t, lang } = useI18n();
  const img = fileUrl(listing.images?.[0]);
  const name = pick(listing.cropName, lang);
  const ai = listing.aiPrice?.predicted ? listing.aiPrice : null;
  return (
    <Card onPress={() => router.push(`/listing/${listing.id}`)} style={[{ padding: 0, overflow: 'hidden', flex: 1 }, style]}>
      <Row style={{ alignItems: 'stretch' }}>
        {img ? (
          <Image source={{ uri: img }} style={{ width: 112, minHeight: 132, backgroundColor: colors.paperDeep }} accessibilityIgnoresInvertColors />
        ) : (
          <CropTile cropId={listing.crop} name={name} width={112} height={null} style={{ minHeight: 132 }} />
        )}
        <View style={{ flex: 1, padding: 12, gap: 5 }}>
          <Row between style={{ gap: 8, alignItems: 'flex-start' }}>
            <Txt variant="title" size={lang === 'ur' ? 18 : 24} numberOfLines={1} style={{ flex: 1 }}>{name}</Txt>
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
      </Row>
    </Card>
  );
}
