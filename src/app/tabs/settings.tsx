import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { colors, radius, shadow } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { useAppTheme } from '@/components/useAppTheme';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

const VAT_OPTIONS = [0, 8, 18];
const PRIVACY_POLICY_URL = 'https://example.com/voicebill/privacy-policy';

export default function SettingsScreen() {
  const router = useRouter();
  const { user, updateUser, settings, updateSettings, logout, darkMode, updateDarkMode } = useApp();
  const { colors } = useAppTheme();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [businessName, setBusinessName] = useState(user?.businessName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [taxId, setTaxId] = useState(user?.taxId ?? '');
  const [bankName, setBankName] = useState(user?.bankName ?? '');
  const [iban, setIban] = useState(user?.iban ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const loadedProfileEmail = useRef<string | null>(null);

  useEffect(() => {
    if (!user) {
      loadedProfileEmail.current = null;
      return;
    }
    if (loadedProfileEmail.current === user.email) return;

    loadedProfileEmail.current = user.email;
    setFullName(user.fullName);
    setBusinessName(user.businessName);
    setPhone(user.phone);
    setTaxId(user.taxId);
    setBankName(user.bankName);
    setIban(user.iban);
  }, [user]);

  const save = async () => {
    if (fullName.trim().length < 2 || businessName.trim().length < 2) {
      return Alert.alert('Të dhëna të pakompletuara', 'Emri dhe emri i biznesit janë të detyrueshëm.');
    }
    setSavingProfile(true);
    try {
      await updateUser({
        fullName: fullName.trim(),
        businessName: businessName.trim(),
        phone: phone.trim(),
        taxId: taxId.trim(),
        bankName: bankName.trim(),
        iban: iban.replace(/\s+/g, '').toUpperCase(),
      });
      setIban((value) => value.replace(/\s+/g, '').toUpperCase());
      Alert.alert('U ruajt', 'Ndryshimet u ruajtën me sukses.');
    } catch (error) {
      Alert.alert(
        'Profili nuk u ruajt',
        error instanceof Error ? error.message : 'Kontrollo lidhjen dhe provo përsëri.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const onLogout = () =>
    Alert.alert('Dil nga llogaria', 'Je i sigurt që dëshiron të dalësh?', [
      { text: 'Anulo', style: 'cancel' },
      {
        text: 'Dil',
        style: 'destructive',
        onPress: () => {
          logout();
          router.replace('/(auth)/login');
        },
      },
    ]);

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.title, { color: colors.text }]}>Profili</Text>

        <View style={[styles.profile, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Avatar name={user?.fullName ?? 'VB'} size={56} variant="dark" />
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, { color: colors.text }]}>{user?.fullName}</Text>
            <Text style={[styles.sub, { color: colors.textMuted }]}>{user?.businessName}</Text>
            <Text style={[styles.sub, { color: colors.textMuted }]}>{user?.email}</Text>
          </View>
        </View>

        <Text style={[styles.section, { color: colors.text }]}>Të dhënat e biznesit</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Input label="Emri i plotë" value={fullName} onChangeText={setFullName} />
          <Input label="Emri i biznesit" value={businessName} onChangeText={setBusinessName} />
          <Input label="Telefoni" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
          <Input label="Numri fiskal" keyboardType="number-pad" value={taxId} onChangeText={setTaxId} />
          <Input label="Banka" value={bankName} onChangeText={setBankName} placeholder="Emri i bankës (opsional)" />
          <Input
            label="IBAN"
            value={iban}
            onChangeText={setIban}
            placeholder="IBAN (opsional)"
            autoCapitalize="characters"
            autoCorrect={false}
          />
          <Button label="Ruaj ndryshimet" onPress={() => void save()} loading={savingProfile} />
        </View>

        <Text style={[styles.section, { color: colors.text }]}>Faturimi</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <SwitchRow
            title="Shto TVA automatikisht"
            sub="Zbatohet në faturat e reja"
            value={settings.autoVat}
            onChange={(v) => updateSettings({ autoVat: v })}
          />
          <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Norma e TVA-së</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {VAT_OPTIONS.map((v) => (
              <Chip
                key={v}
                label={`${v}%`}
                active={settings.vatRate === v}
                onPress={() => updateSettings({ vatRate: v })}
              />
            ))}
          </View>
        </View>

        <Text style={[styles.section, { color: colors.text }]}>Preferencat</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <SwitchRow
            title="Dark Mode"
            sub="Sfond gradient blu i errët"
            value={darkMode}
            onChange={(value) => {
              void updateDarkMode(value).catch((error: unknown) => {
                Alert.alert(
                  'Tema nuk u ruajt',
                  error instanceof Error ? error.message : 'Provo përsëri.'
                );
              });
            }}
          />
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <SwitchRow
            title="Njoftimet"
            sub="Merr njoftime për pagesat"
            value={settings.notifications}
            onChange={(v) => updateSettings({ notifications: v })}
          />
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <SwitchRow
            title="Kujtesa automatike"
            sub="AI përgatit kujtesë për faturat e vonuara"
            value={settings.autoReminders}
            onChange={(v) => updateSettings({ autoReminders: v })}
          />
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.infoRow}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>Gjuha</Text>
            <Text style={[styles.infoValue, { color: colors.textMuted }]}>Shqip</Text>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.infoRow}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>Valuta</Text>
            <Text style={[styles.infoValue, { color: colors.textMuted }]}>Euro (€)</Text>
          </View>
        </View>

        <Text style={[styles.section, { color: colors.text }]}>Privatësia dhe ligjet</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Pressable
            accessibilityRole="link"
            onPress={() => {
              if (PRIVACY_POLICY_URL.includes('example.com')) {
                Alert.alert(
                  'Politika e privatësisë',
                  'Vendosni URL-në përfundimtare të politikës së privatësisë para publikimit të Closed Test/Beta.'
                );
                return;
              }
              void Linking.openURL(PRIVACY_POLICY_URL);
            }}
            style={styles.infoRow}
          >
            <View>
              <Text style={[styles.rowTitle, { color: colors.text }]}>Politika e Privatësisë</Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>Si përdoren zëri, faturat dhe të dhënat</Text>
            </View>
            <Feather name="external-link" size={18} color={colors.textMuted} />
          </Pressable>
        </View>

        <Button label="Dil nga llogaria" icon="log-out" variant="danger" onPress={onLogout} style={{ marginTop: 24 }} />
        <Text style={[styles.version, { color: colors.textMuted }]}>VoiceBill v1.0.0 · MVP</Text>
      </ScrollView>
    </Screen>
  );
}

function SwitchRow({
  title,
  sub,
  value,
  onChange,
}: {
  title: string;
  sub: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.switchRow}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.rowSub, { color: colors.textMuted }]}>{sub}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.primary, false: colors.neutralSoft }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 32 },
  title: { fontSize: 28, fontWeight: '800', color: colors.text, letterSpacing: -0.5 },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 16,
    marginTop: 16,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  name: { fontSize: 17, fontWeight: '800', color: colors.text },
  sub: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  section: { fontSize: 15, fontWeight: '800', color: colors.text, marginTop: 24, marginBottom: 10 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: colors.textMuted, marginTop: 14, marginBottom: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  rowSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 12 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  infoValue: { fontSize: 14, color: colors.textMuted },
  version: { textAlign: 'center', color: colors.textMuted, fontSize: 12, marginTop: 16 },
});