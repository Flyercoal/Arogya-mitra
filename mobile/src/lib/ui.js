import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from './api';
import { useApp } from './store';
import { SPOKEN_LANG_NAMES } from '../i18n';

export const C = {
  cream: '#F3EBDD', paper: '#FBF6EE', card: '#FFFDF8', green: '#0E4A3F', sage: '#5E7F6E', terra: '#C8553D',
  terraSoft: '#F6DDD5', mustard: '#C9A24A', ink: '#1F2A27', muted: '#6B6F68', line: '#E3D9C6', ok: '#2F7D5B', white: '#FFFFFF',
};
const SW = [C.terra, C.mustard, C.sage, C.green];
export const swatch = (id) => SW[id % SW.length];

/** Fetch helper. Pass null path to skip. */
export function useApi(path, deps = []) {
  const [state, set] = useState({ data: null, error: null, loading: !!path });
  const load = useCallback(async () => {
    if (!path) return;
    set((s) => ({ ...s, loading: true, error: null }));
    try { set({ data: await api(path), error: null, loading: false }); } catch (error) { set({ data: null, error, loading: false }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

export function T({ style, size = 15, serif, bold, color, children, ...p }) {
  const { fs } = useApp();
  return (
    <Text {...p} style={[{ fontSize: fs(size), color: color || C.ink, lineHeight: fs(size) * 1.4 }, serif && { fontFamily: 'serif' }, bold && { fontWeight: '700' }, style]}>
      {children}
    </Text>
  );
}
export const H1 = (p) => <T size={28} serif color={C.green} {...p} style={[{ marginBottom: 6, lineHeight: undefined }, p.style]} />;
export const H2 = (p) => <T size={20} serif bold color={C.green} {...p} style={[{ marginBottom: 6 }, p.style]} />;
export const Eyebrow = ({ children, color }) => <T size={11} bold color={color || C.terra} style={{ letterSpacing: 1.6, textTransform: 'uppercase', marginBottom: 4 }}>{children}</T>;
export const Muted = (p) => <T size={13} color={C.muted} {...p} />;

export function EmergencyBanner() {
  const { t } = useApp();
  return (
    <Pressable onPress={() => Linking.openURL('tel:112')} style={s.emergency} accessibilityRole="button" accessibilityLabel={t('call_112')}>
      <T size={12} color={C.white} style={{ flex: 1 }}>{t('emergency_banner')}</T>
      <View style={s.emBtn}><T size={13} bold color={C.terra}>📞 112</T></View>
    </Pressable>
  );
}

export function Screen({ children, onRefresh, refreshing = false, noBanner, stack, padded = true }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: C.paper, paddingTop: noBanner || stack ? 0 : insets.top }}>
      {!noBanner && <EmergencyBanner />}
      <ScrollView contentContainerStyle={[padded && { padding: 16 }, { paddingBottom: 40 }]} keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.green]} /> : undefined}>
        {children}
      </ScrollView>
    </View>
  );
}

export function Card({ children, style, tone, onPress }) {
  const bg = tone === 'green' ? C.green : tone === 'terra' ? C.terra : tone === 'cream' ? C.cream : C.card;
  const Comp = onPress ? Pressable : View;
  return <Comp onPress={onPress} style={[s.card, { backgroundColor: bg, borderColor: tone ? bg : C.line }, style]}>{children}</Comp>;
}

export function Btn({ title, onPress, kind = 'primary', small, disabled, style, icon }) {
  const bg = kind === 'primary' ? C.green : kind === 'terra' ? C.terra : kind === 'light' ? C.white : 'transparent';
  const fg = kind === 'ghost' ? C.green : kind === 'light' ? C.terra : C.white;
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={({ pressed }) => [s.btn, small && s.btnSm, { backgroundColor: bg, borderColor: kind === 'ghost' ? C.line : bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }, style]}>
      <T size={small ? 13 : 15} bold color={fg}>{icon ? `${icon} ` : ''}{title}</T>
    </Pressable>
  );
}

export function Chip({ label, on, onPress, tone }) {
  const bg = on ? C.green : tone === 'ok' ? '#E2EFE9' : tone === 'terra' ? C.terraSoft : tone === 'mustard' ? '#F5ECD2' : C.cream;
  const fg = on ? C.white : tone === 'ok' ? C.ok : tone === 'terra' ? C.terra : tone === 'mustard' ? '#8A6A1D' : C.green;
  const Comp = onPress ? Pressable : View;
  return <Comp onPress={onPress} style={[s.chip, { backgroundColor: bg }]}><T size={12} bold color={fg}>{label}</T></Comp>;
}

export function Field({ label, ...p }) {
  const { fs } = useApp();
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <Muted style={{ marginBottom: 4 }}>{label}</Muted> : null}
      <TextInput placeholderTextColor={C.muted} {...p} style={[s.input, { fontSize: fs(15) }, p.style]} />
    </View>
  );
}

export function Row({ children, style, gap = 8, wrap }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, wrap && { flexWrap: 'wrap' }, style]}>{children}</View>;
}

export function Loading() {
  return <View style={{ padding: 30, alignItems: 'center' }}><ActivityIndicator color={C.green} size="large" /></View>;
}

export function ErrorBox({ error, onRetry }) {
  const { t } = useApp();
  if (!error) return null;
  return (
    <Card tone="cream" style={{ borderLeftWidth: 4, borderLeftColor: C.terra }}>
      <T>{error.message}</T>
      {onRetry && <Btn small kind="ghost" title={t('retry')} onPress={onRetry} style={{ marginTop: 8, alignSelf: 'flex-start' }} />}
      {error.status === 0 && <Btn small kind="ghost" title={t('server_url')} onPress={() => router.push('/server')} style={{ marginTop: 8, alignSelf: 'flex-start' }} />}
    </Card>
  );
}

export function Sheet({ visible, title, onClose, children }) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={s.sheetBg}>
        <View style={s.sheet}>
          <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
            <H2 style={{ marginBottom: 0, flex: 1 }}>{title}</H2>
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close"><T size={22} color={C.muted}>✕</T></Pressable>
          </Row>
          <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function ClinicItem({ c }) {
  const { t, specLabel } = useApp();
  return (
    <Card onPress={() => router.push(`/clinic/${c.id}`)}>
      <Row style={{ alignItems: 'flex-start' }} gap={12}>
        <View style={[s.swatch, { backgroundColor: swatch(c.id) }]}><T size={18} serif color={C.white}>{c.name[0]}</T></View>
        <View style={{ flex: 1 }}>
          <T size={16} bold color={C.green}>{c.name}</T>
          <Muted>{specLabel(c.specialty)}{c.distance_km != null ? ` · ${c.distance_km} ${t('km_away')}` : ''} · {c.fee ? `₹${c.fee}` : t('free')}{c.rating ? ` · ★ ${c.rating}` : ''}</Muted>
          <Row wrap gap={4} style={{ marginTop: 6 }}>
            {c.verified && <Chip label={`✓ ${t('verified')}`} tone="ok" />}
            {c.video_consult && <Chip label={`🎥 ${t('video_only')}`} tone="mustard" />}
            {c.languages.slice(0, 3).map((l) => <Chip key={l} label={SPOKEN_LANG_NAMES[l] || l} />)}
          </Row>
        </View>
        <View style={s.bookPill}><T size={13} bold color={C.white}>{t('book')}</T></View>
      </Row>
    </Card>
  );
}

export function Bars({ days, light }) {
  const max = Math.max(1, ...days.map((d) => d.scheduled));
  return (
    <View>
      <Row gap={6} style={{ height: 80, alignItems: 'flex-end' }}>
        {days.map((d) => (
          <View key={d.date} style={{ flex: 1, height: `${(d.scheduled / max) * 100}%`, backgroundColor: light ? 'rgba(255,255,255,0.15)' : C.cream, borderRadius: 6, justifyContent: 'flex-end', overflow: 'hidden' }}>
            <View style={{ height: d.scheduled ? `${(d.taken / d.scheduled) * 100}%` : 0, backgroundColor: light ? C.cream : C.green }} />
          </View>
        ))}
      </Row>
      <Row gap={6} style={{ marginTop: 4 }}>
        {days.map((d) => <T key={d.date} size={10} color={light ? C.cream : C.muted} style={{ flex: 1, textAlign: 'center' }}>{'SMTWTFS'[new Date(d.date + 'T00:00').getDay()]}</T>)}
      </Row>
    </View>
  );
}

export function NeedLogin() {
  const { t } = useApp();
  return (
    <Card style={{ alignItems: 'center', marginTop: 20 }}>
      <H2>{t('login')}</H2>
      <Muted style={{ textAlign: 'center', marginBottom: 12 }}>{t('privacy_note')}</Muted>
      <Btn title={t('nav_login')} onPress={() => router.push('/login')} />
    </Card>
  );
}

export const s = StyleSheet.create({
  emergency: { backgroundColor: C.terra, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  emBtn: { backgroundColor: C.white, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 12 },
  btn: { borderWidth: 1, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  btnSm: { paddingVertical: 7, paddingHorizontal: 11, borderRadius: 8 },
  chip: { borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3 },
  input: { backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: C.ink },
  swatch: { width: 42, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  bookPill: { backgroundColor: C.terra, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  sheetBg: { flex: 1, backgroundColor: 'rgba(15,30,26,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.paper, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, maxHeight: '90%' },
});
