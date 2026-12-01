import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { fileUrl } from '../config';
import { cropPhotos } from '../cropPhotos';
import { useI18n } from '../i18n';
import { colors, CROP_TONES, radius } from '../theme';
import { Icon, Txt } from './ui';

export default function CropTile({ cropId, name, upload, height = 152, width = '100%', markReference = false, style }) {
  const { t } = useI18n();
  const uri = fileUrl(upload);
  const [failedUri, setFailedUri] = useState(null);
  const hasUpload = !!uri && failedUri !== uri;
  const photo = cropPhotos[cropId];
  const [backgroundColor, ink] = CROP_TONES[cropId] || CROP_TONES.default;

  return (
    <View style={[styles.frame, { width, height, backgroundColor }, style]}>
      {hasUpload || photo ? (
        <Image
          key={hasUpload ? uri : cropId}
          source={hasUpload ? { uri } : photo}
          resizeMode="cover"
          style={styles.image}
          onError={hasUpload ? () => setFailedUri(uri) : undefined}
          accessibilityIgnoresInvertColors
          accessibilityLabel={markReference && !hasUpload ? t('cropReferenceAlt', { crop: name }) : name}
        />
      ) : (
        <View style={styles.placeholder}>
          <Icon name="sprout-outline" size={32} color={ink} />
          <Txt color={ink} weight="semibold">{name}</Txt>
        </View>
      )}
      {markReference && !hasUpload && photo ? (
        <View pointerEvents="none" style={styles.caption}>
          <Txt size={12} weight="semibold" color={colors.white}>{t('cropReferencePhoto')}</Txt>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.md, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5, padding: 8 },
  caption: {
    position: 'absolute',
    bottom: 8,
    end: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(13, 37, 27, 0.88)',
  },
});
