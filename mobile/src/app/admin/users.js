import { useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { Stack } from 'expo-router';
import { api } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { useLoader } from '../../hooks';
import { useI18n } from '../../i18n';
import { colors } from '../../theme';
import { Badge, Button, Card, Chips, Empty, ErrorBox, Input, SkeletonList, Row, TableRow, Txt, useColumn, useIsWide } from '../../components/ui';
import { notify } from '../../dialogs';

export default function AdminUsers() {
  const { t } = useI18n();
  const { districtName } = useApp();
  const column = useColumn();
  const wide = useIsWide();
  const widths = [2.1, 1, 1.25, 1];
  const [role, setRole] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  // Search after the user pauses typing instead of on every keystroke.
  useEffect(() => {
    const id = setTimeout(() => setQuery(search.trim()), 350);
    return () => clearTimeout(id);
  }, [search]);
  const { data, setData, reload, loading, error } = useLoader(() => api.get('/admin/users', { role, search: query }), [role, query]);

  async function toggleBlock(u) {
    try {
      const r = await api.patch(`/admin/users/${u.id}`, { isBlocked: !u.isBlocked });
      setData((d) => ({ items: d.items.map((x) => (x.id === u.id ? r.user : x)) }));
    } catch (e) {
      notify(t('error'), e.message);
    }
  }

  function accountActions(user) {
    if (user.role === 'admin') return null;
    return (
      <Button small variant={user.isBlocked ? 'secondary' : 'danger'} title={user.isBlocked ? t('unblock') : t('block')} onPress={() => toggleBlock(user)} />
    );
  }

  return (
    <FlatList
      style={{ backgroundColor: colors.paper }}
      contentContainerStyle={column}
      ListHeaderComponent={
        <>
          <Stack.Screen options={{ title: t('users') }} />
          <Card style={{ paddingBottom: 8 }}>
          <Input value={search} onChangeText={setSearch} placeholder={t('searchUsers')} onSubmitEditing={reload} accessibilityLabel={t('searchUsers')} />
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
          </Card>
          {wide && data?.items?.length ? <TableRow heading widths={widths} cells={[t('users'), t('accountRole'), t('contact'), t('actions')]} /> : null}
        </>
      }
      data={data?.items || []}
      keyExtractor={(u) => u.id}
      ListEmptyComponent={loading ? <SkeletonList /> : error ? <ErrorBox error={error} onRetry={reload} /> : <Empty text="—" icon="account-group-outline" />}
      renderItem={({ item: u }) => wide ? (
        <TableRow widths={widths} cells={[
          <View key="user" style={{ gap: 3 }}>
            <Txt weight="bold" size={16}>{u.name}</Txt>
            <Txt muted size={13} numberOfLines={2}>{u.email} · @{u.username}</Txt>
          </View>,
          <View key="role" style={{ gap: 5 }}>
            <Badge label={t(u.role)} />
            {u.isBlocked ? <Badge label={t('blocked')} color={colors.chilli} bg={colors.chilliTint} /> : null}
          </View>,
          <View key="contact">
            <Txt size={14}>{districtName(u.district)}</Txt>
            <Txt size={13} muted>{u.phone || '—'}</Txt>
          </View>,
          accountActions(u),
        ]} />
      ) : (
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
              {accountActions(u)}
            </Row>
          ) : null}
        </Card>
      )}
    />
  );
}
