import { Pressable } from 'react-native';
import { colors, radius } from '../theme';
import { Icon } from './ui';

/** Dashed square used to add a photo (camera or gallery). */
export default function PhotoSlot({ icon, onPress, label, size = 88 }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: colors.field,
        backgroundColor: pressed ? colors.fieldTint : colors.slip,
        alignItems: 'center',
        justifyContent: 'center',
      })}
    >
      <Icon name={icon} size={28} color={colors.field} />
    </Pressable>
  );
}
