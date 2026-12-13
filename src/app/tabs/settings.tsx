import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { colors, radius, shadow } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { useAppTheme } from '@/components/useAppTheme';
import Constants from 'expo-constants';
import * as Clipboard from 'expo-clipboard';
import {
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
} from 'expo-audio';
import { useFocusEffect, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import type { InvoiceCurrency, InvoiceLanguage, User } from '@/types';
import { supabase } from '@/lib/supabase';

const VAT_OPTIONS = [0, 8, 18];
const CURRENCY_OPTIONS: InvoiceCurrency[] = ['EUR', 'ALL', 'USD'];
const LANGUAGE_OPTIONS: { key: InvoiceLanguage; label: string }[] = [
  { key: 'sq', label: 'Shqip' },
  { key: 'en', label: 'English' },
];
const PRIVACY_POLICY_URL =
  process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL?.trim() ||
  'https://voicebill-app.netlify.app/privacy-policy.html';

export default function SettingsScreen() {
  const { user, authReady } = useApp();
  const { colors } = useAppTheme();

  if (!authReady) {
    return (
      <Screen>
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
          <Text style={{ color: colors.textMuted }}>Po ngarkohen të dhënat e profilit...</Text>
        </View>
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen>
        <View style={styles.loading}>
          <Text style={{ color: colors.textMuted }}>Kyçu për të parë dhe ndryshuar profilin.</Text>
        </View>
      </Screen>
    );
  }

  return <AuthenticatedSettings key={user.email} user={user} />;
}

function AuthenticatedSettings({ user }: { user: User }) {
  const router = useRouter();
  const { updateUser, settings, updateSettings, logout, darkMode, updateDarkMode } = useApp();
  const { colors } = useAppTheme();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [businessName, setBusinessName] = useState(user?.businessName ?? '');
  const [profession, setProfession] = useState(user?.profession ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [businessEmail, setBusinessEmail] = useState(user?.businessEmail ?? '');
  const [address, setAddress] = useState(user?.address ?? '');
  const [city, setCity] = useState(user?.city ?? '');
  const [taxId, setTaxId] = useState(user?.taxId ?? '');
  const [bankName, setBankName] = useState(user?.bankName ?? '');
  const [iban, setIban] = useState(user?.iban ?? '');
  const [invoicePrefix, setInvoicePrefix] = useState(user?.invoicePrefix ?? '');
  const [currency, setCurrency] = useState<InvoiceCurrency>(user?.currency ?? 'EUR');
  const [invoiceLanguage, setInvoiceLanguage] = useState<InvoiceLanguage>(user?.invoiceLanguage ?? 'sq');
  const [savingProfile, setSavingProfile] = useState(false);
  const [aiProvider, setAiProvider] = useState('Po kontrollohet...');
  const [microphoneGranted, setMicrophoneGranted] = useState<boolean | null>(null);
  const [microphoneCanAskAgain, setMicrophoneCanAskAgain] = useState(true);

  const checkAIProvider = useCallback(async () => {
    setAiProvider('Po kontrollohet...');
    const { data, error } = await supabase.functions.invoke<{
      provider?: string | null;
      connected?: boolean;
      message?: string;
    }>(
      'voice-invoice',
      { method: 'GET' }
    );

    if (error) {
      if (error.context instanceof Response) {
        if (error.context.status === 404 || error.context.status === 405) {
          setAiProvider('Publiko sërish Edge Function “voice-invoice” për të aktivizuar kontrollin.');
          return;
        }
        if (error.context.status === 401 || error.context.status === 403) {
          setAiProvider('Sesioni nuk u verifikua. Dil dhe kyçu përsëri.');
          return;
        }
        const body: unknown = await error.context
          .clone()
          .json()
          .catch(() => null);
        const detail =
          body &&
          typeof body === 'object' &&
          'error' in body &&
          typeof body.error === 'string'
            ? body.error
            : `HTTP ${error.context.status}`;
        setAiProvider(`Kontrolli dështoi: ${detail}`);
        return;
      }
      setAiProvider(`Nuk u lidh me Supabase: ${error.message}`);
      return;
    }

    if (data?.provider === 'gemini') {
      setAiProvider(`Gemini: ${data.message ?? (data.connected ? 'I lidhur.' : 'Nuk u lidh.')}`);
    } else if (data && data.provider === null) {
      setAiProvider(data.message ?? 'Mungon GEMINI_API_KEY në Supabase.');
    } else {
      setAiProvider('Përgjigje e pavlefshme nga Edge Function.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void checkAIProvider().catch((error: unknown) =>
        setAiProvider(
          error instanceof Error ? `Kontrolli dështoi: ${error.message}` : 'Kontrolli dështoi.'
        )
      );
      void getRecordingPermissionsAsync()
        .then((permission) => {
          if (!active) return;
          setMicrophoneGranted(permission.granted);
          setMicrophoneCanAskAgain(permission.canAskAgain);
        })
        .catch(() => {
          if (active) setMicrophoneGranted(null);
        });
      return () => {
        active = false;
      };
    }, [checkAIProvider])
  );

  const save = async () => {
    if (savingProfile) return;
    if (fullName.trim().length < 2 || businessName.trim().length < 2) {
      return Alert.alert('Të dhëna të pakompletuara', 'Emri dhe emri i biznesit janë të detyrueshëm.');
    }
    if (businessEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(businessEmail.trim())) {
      return Alert.alert('Email i pavlefshëm', 'Kontrollo formatin e emailit të biznesit.');
    }
    if (phone.trim() && !/^\+?[0-9\s()-]{6,20}$/.test(phone.trim())) {
      return Alert.alert('Numër telefoni i pavlefshëm', 'Kontrollo numrin dhe kodin e shtetit.');
    }
    const normalizedIban = iban.replace(/\s+/g, '').toUpperCase();
    if (normalizedIban && !/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(normalizedIban)) {
      return Alert.alert('IBAN i pavlefshëm', 'IBAN-i duhet të ketë 15–34 karaktere, pa hapësira.');
    }
    if (!/^[A-Za-z0-9/-]{0,10}$/.test(invoicePrefix.trim())) {
      return Alert.alert('Prefiks i pavlefshëm', 'Përdor deri në 10 shkronja, numra, “/” ose “-”.');
    }
    setSavingProfile(true);
    try {
      await updateUser({
        fullName: fullName.trim(),
        businessName: businessName.trim(),
        profession: profession.trim(),
        phone: phone.trim(),
        businessEmail: businessEmail.trim(),
        address: address.trim(),
        city: city.trim(),
        taxId: taxId.trim(),
        bankName: bankName.trim(),
        iban: normalizedIban,
        invoicePrefix: invoicePrefix.trim(),
        currency,
        invoiceLanguage,
      });
      setIban(normalizedIban);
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
          void logout()
            .then(() => router.replace('/auth/login'))
            .catch((error: unknown) =>
              Alert.alert('Dalja dështoi', error instanceof Error ? error.message : 'Provo përsëri.')
            );
        },
      },
    ]);

  const copyIban = async () => {
    await Clipboard.setStringAsync(iban.replace(/\s+/g, '').toUpperCase());
    Alert.alert('IBAN-i u kopjua', 'Mund ta ngjitësh në aplikacionin e bankës.');
  };

  const requestMicrophone = async () => {
    try {
      const permission = await requestRecordingPermissionsAsync();
      setMicrophoneGranted(permission.granted);
      setMicrophoneCanAskAgain(permission.canAskAgain);
      if (!permission.granted && !permission.canAskAgain) {
        Alert.alert('Leja e mikrofonit', 'Lejo mikrofonin te cilësimet e pajisjes.');
      }
    } catch (error) {
      Alert.alert('Nuk u kontrollua mikrofoni', error instanceof Error ? error.message : 'Provo përsëri.');
    }
  };

  const requestAccountDeletion = () => {
    Alert.alert(
      'Kërko fshirjen e llogarisë',
      'Kërkesa do të dërgohet me email. Të dhënat nuk fshihen automatikisht nga aplikacioni.',
      [
        { text: 'Anulo', style: 'cancel' },
        {
          text: 'Hap emailin',
          onPress: () => {
            const subject = encodeURIComponent('Kërkesë për fshirjen e llogarisë VoiceBill');
            const body = encodeURIComponent(`Ju lutem fshini llogarinë dhe të dhënat e lidhura me: ${user?.email ?? ''}`);
            void Linking.openURL(`mailto:info.voicebill@gmail.com?subject=${subject}&body=${body}`).catch((error: unknown) =>
              Alert.alert('Emaili nuk u hap', error instanceof Error ? error.message : 'Provo përsëri.')
            );
          },
        },
      ]
    );
  };

  const openPrivacyPolicy = async () => {
    let policyUrl: URL;
    try {
      policyUrl = new URL(PRIVACY_POLICY_URL);
    } catch {
      Alert.alert(
        'Lidhja e privatësisë mungon',
        'Vendos URL-në publike te variabli EXPO_PUBLIC_PRIVACY_POLICY_URL dhe rindërto aplikacionin.'
      );
      return;
    }

    if (policyUrl.protocol !== 'https:' || policyUrl.hostname.includes('[')) {
      Alert.alert(
        'Lidhja e privatësisë nuk është konfiguruar',
        'Vendos URL-në reale HTTPS të Netlify te EXPO_PUBLIC_PRIVACY_POLICY_URL dhe rindërto aplikacionin.'
      );
      return;
    }

    try {
      await Linking.openURL(policyUrl.toString());
    } catch (error) {
      Alert.alert(
        'Faqja nuk u hap',
        error instanceof Error ? error.message : 'Kontrollo lidhjen e internetit dhe provo përsëri.'
      );
    }
  };

  const persistSettings = (patch: Partial<typeof settings>) => {
    void updateSettings(patch).catch((error: unknown) =>
      Alert.alert('Cilësimi nuk u ruajt', error instanceof Error ? error.message : 'Provo përsëri.')
    );
  };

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
            <Text style={[styles.name, { color: colors.text }]}>{user?.fullName || 'Emri nuk është vendosur'}</Text>
            <Text style={[styles.sub, { color: colors.textMuted }]}>{user?.businessName || 'Biznesi nuk është vendosur'}</Text>
            <Text style={[styles.sub, { color: colors.textMuted }]}>{user?.email || 'Pa llogari të kyçur'}</Text>
          </View>
        </View>

        <Text style={[styles.section, { color: colors.text }]}>Të dhënat e biznesit</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Input label="Emri i plotë / mjeshtri" value={fullName} onChangeText={setFullName} />
          <Input label="Emri i biznesit / punëtorisë" value={businessName} onChangeText={setBusinessName} />
          <Input label="Profesioni / kategoria" placeholder="p.sh. Hidraulik, elektricist, servis" value={profession} onChangeText={setProfession} />
          <Input label="Telefoni i biznesit" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
          <Input label="Emaili i biznesit (opsional)" keyboardType="email-address" autoCapitalize="none" value={businessEmail} onChangeText={setBusinessEmail} />
          <Input label="Adresa (opsionale)" value={address} onChangeText={setAddress} />
          <Input label="Qyteti (opsional)" value={city} onChangeText={setCity} />
          <Input label="Numri fiskal / NUI (opsional)" value={taxId} onChangeText={setTaxId} />
          <Input label="Banka" value={bankName} onChangeText={setBankName} placeholder="Emri i bankës (opsional)" />
          <Input
            label="IBAN"
            value={iban}
            onChangeText={setIban}
            placeholder="IBAN (opsional)"
            autoCapitalize="characters"
            autoCorrect={false}
          />
          {iban.trim() ? (
            <View style={styles.inlineActions}>
              <Pressable
                onPress={() => void copyIban().catch((error: unknown) =>
                  Alert.alert('IBAN-i nuk u kopjua', error instanceof Error ? error.message : 'Provo përsëri.')
                )}
                style={[styles.smallAction, { borderColor: colors.border }]}
              >
                <Feather name="copy" size={15} color={colors.primary} />
                <Text style={[styles.actionText, { color: colors.primary }]}>Kopjo IBAN-in</Text>
              </Pressable>
              <Pressable
                onPress={() => setIban('')}
                style={[styles.smallAction, { borderColor: colors.border }]}
              >
                <Feather name="trash-2" size={15} color={colors.danger} />
                <Text style={[styles.actionText, { color: colors.danger }]}>Fshije</Text>
              </Pressable>
            </View>
          ) : null}
          <View style={[styles.logoNotice, { backgroundColor: colors.primarySoft }]}>
            <Feather name="image" size={17} color={colors.primary} />
            <Text style={[styles.rowSub, { color: colors.textMuted, flex: 1 }]}>
              Logoja nuk mbështetet ende; nuk është konfiguruar Supabase Storage për logot.
            </Text>
          </View>
        </View>

        <Text style={[styles.section, { color: colors.text }]}>Faturimi</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Input
            label="Prefiksi i numrit të faturës (opsional)"
            placeholder="p.sh. VB-"
            value={invoicePrefix}
            onChangeText={setInvoicePrefix}
            autoCapitalize="characters"
            maxLength={10}
          />
          <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Monedha e faturave të reja</Text>
          <View style={styles.choiceRow}>
            {CURRENCY_OPTIONS.map((option) => (
              <Chip
                key={option}
                label={option}
                active={currency === option}
                onPress={() => setCurrency(option)}
              />
            ))}
          </View>
          <Text style={[styles.rowSub, { color: colors.textMuted, marginBottom: 14 }]}>
            Monedha ruhet te çdo faturë; faturat ekzistuese nuk ndryshojnë.
          </Text>
          <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Gjuha e faturës</Text>
          <View style={styles.choiceRow}>
            {LANGUAGE_OPTIONS.map((option) => (
              <Chip
                key={option.key}
                label={option.label}
                active={invoiceLanguage === option.key}
                onPress={() => setInvoiceLanguage(option.key)}
              />
            ))}
          </View>
          <Text style={[styles.rowSub, { color: colors.textMuted, marginBottom: 16 }]}>
            Ndërfaqja dhe transkriptimi mbeten në shqip; ky cilësim ndryshon gjuhën e PDF-së.
          </Text>
          <SwitchRow
            title="Shto TVA automatikisht"
            sub="Zbatohet në faturat e reja"
            value={settings.autoVat}
            onChange={(v) => persistSettings({ autoVat: v })}
          />
          <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Norma e TVA-së</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {VAT_OPTIONS.map((v) => (
              <Chip
                key={v}
                label={`${v}%`}
                active={settings.vatRate === v}
                onPress={() => persistSettings({ vatRate: v })}
              />
            ))}
          </View>
          <Button
            label="Ruaj profilin dhe faturimin"
            onPress={() => void save()}
            loading={savingProfile}
            style={{ marginTop: 18 }}
          />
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
            onChange={(v) => persistSettings({ notifications: v })}
          />
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <SwitchRow
            title="Kujtesa automatike"
            sub="AI përgatit kujtesë për faturat e vonuara"
            value={settings.autoReminders}
            onChange={(v) => persistSettings({ autoReminders: v })}
          />
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.infoRow}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>Lidhja me AI</Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>{aiProvider}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Kontrollo përsëri lidhjen me AI"
              onPress={() => void checkAIProvider().catch((error: unknown) =>
                setAiProvider(
                  error instanceof Error ? `Kontrolli dështoi: ${error.message}` : 'Kontrolli dështoi.'
                )
              )}
              style={[styles.smallAction, { borderColor: colors.border }]}
            >
              <Feather name="refresh-cw" size={15} color={colors.primary} />
              <Text style={[styles.actionText, { color: colors.primary }]}>Kontrollo</Text>
            </Pressable>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.infoRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>Mikrofoni</Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                {microphoneGranted === null
                  ? 'Gjendja nuk mund të lexohej'
                  : microphoneGranted
                    ? 'Leja është dhënë'
                    : 'Leja nuk është dhënë'}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                if (!microphoneGranted && microphoneCanAskAgain) {
                  void requestMicrophone();
                } else {
                  void Linking.openSettings().catch((error: unknown) =>
                    Alert.alert('Cilësimet nuk u hapën', error instanceof Error ? error.message : 'Hapi cilësimet manualisht.')
                  );
                }
              }}
              style={[styles.smallAction, { borderColor: colors.border }]}
            >
              <Feather name="settings" size={15} color={colors.primary} />
              <Text style={[styles.actionText, { color: colors.primary }]}>
                {!microphoneGranted && microphoneCanAskAgain ? 'Lejo' : 'Cilësimet'}
              </Text>
            </Pressable>
          </View>
        </View>

        <Text style={[styles.section, { color: colors.text }]}>Privatësia dhe ligjet</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Pressable
            accessibilityRole="link"
            onPress={() => void openPrivacyPolicy()}
            style={styles.infoRow}
          >
            <View>
              <Text style={[styles.rowTitle, { color: colors.text }]}>Politika e Privatësisë</Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>Si përdoren zëri, faturat dhe të dhënat</Text>
            </View>
            <Feather name="external-link" size={18} color={colors.textMuted} />
          </Pressable>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.infoRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>Kushtet e përdorimit</Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                Nuk ka ende faqe publike për kushtet e përdorimit.
              </Text>
            </View>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.infoRow}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>Versioni i aplikacionit</Text>
            <Text style={[styles.infoValue, { color: colors.textMuted }]}>
              {Constants.expoConfig?.version ?? 'I panjohur'}
            </Text>
          </View>
        </View>

        <Button
          label="Kërko fshirjen e llogarisë/të dhënave"
          icon="trash-2"
          variant="outline"
          onPress={requestAccountDeletion}
          style={{ marginTop: 16 }}
        />
        <Button label="Dil nga llogaria" icon="log-out" variant="danger" onPress={onLogout} style={{ marginTop: 24 }} />
        <Text style={[styles.version, { color: colors.textMuted }]}>VoiceBill · MVP</Text>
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
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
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
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  inlineActions: { flexDirection: 'row', gap: 8, marginTop: -4, marginBottom: 12 },
  smallAction: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
  },
  actionText: { fontSize: 12, fontWeight: '700' },
  logoNotice: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 11, borderRadius: 12 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  rowSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 12 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  infoValue: { fontSize: 12, color: colors.textMuted, maxWidth: '52%', textAlign: 'right' },
  version: { textAlign: 'center', color: colors.textMuted, fontSize: 12, marginTop: 16 },
});