import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { Stack } from 'expo-router';
import { api } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { useLoader } from '../../hooks';
import { useI18n } from '../../i18n';
import { colors } from '../../theme';
import { Badge, Button, Card, Chips, Empty, Input, Row, Txt, useColumn } from '../../components/ui';
import { notify } from '../../dialogs';

export default function AdminUsers() {
  const { t } = useI18n();
  const { districtName } = useApp();
  const column = useColumn();
  const [role, setRole] = useState('');
  const [search, setSearch] = useState('');
  const { data, setData, reload } = useLoader(() => api.get('/admin/users', { role, search }), [role, search]);

  async function toggleBlock(u) {
    try {
      const r = await api.patch(`/admin/users/${u.id}`, { isBlocked: !u.isBlocked });
      setData((d) => ({ items: d.items.map((x) => (x.id === u.id ? r.user : x)) }));
    } catch (e) {
      notify(t('error'), e.message);
    }
  }

  return (
    <FlatList
      style={{ backgroundColor: colors.paper }}
      contentContainerStyle={column}
      ListHeaderComponent={
        <>
          <Stack.Screen options={{ title: t('users') }} />
          <Input value={search} onChangeText={setSearch} placeholder="Name / email / username" onSubmitEditing={reload} accessibilityLabel="Name / email / username" />
          <Chips
            value={role}
            onChange={setRole}
            options={[
              { value: '', label: t('all') },
              { value: 'farmer', label: t('farmers') },
              { value: 'buyer', label: t('buyers') },
            ]}
            style={{ marginBottom: 16 }}
          />
        </>
      }
      data={data?.items || []}
      keyExtractor={(u) => u.id}
      ListEmptyComponent={<Empty text="—" icon="account-group-outline" />}
      renderItem={({ item: u }) => (
        <Card>
          <Row between style={{ gap: 8 }}>
            <Txt weight="bold" size={17} style={{ flex: 1 }} numberOfLines={1}>{u.name}</Txt>
            <Badge label={t(u.role)} />
          </Row>
          <Txt size={13} muted numberOfLines={1}>{u.email} · @{u.username}</Txt>
          <Txt size={13} muted>{u.phone || '—'} · {districtName(u.district)}</Txt>
          {u.role !== 'admin' ? (
            <Row between style={{ marginTop: 8 }}>
              {u.isBlocked ? <Badge label={t('blocked')} color={colors.chilli} bg={colors.chilliTint} dot /> : <View />}
              <Button small variant={u.isBlocked ? 'secondary' : 'danger'} title={u.isBlocked ? t('unblock') : t('block')} onPress={() => toggleBlock(u)} />
            </Row>
          ) : null}
        </Card>
      )}
    />
  );
}
