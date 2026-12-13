import { Button } from '@/components/button';
import { Header } from '@/components/Header';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { useAppTheme } from '@/components/useAppTheme';
import { uid } from '@/utils/format';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export default function CreateInvoiceScreen() {
  const router = useRouter();
  const { customers, settings, addInvoice, user } = useApp();
  const { colors } = useAppTheme();
  const currency = user?.currency ?? 'EUR';
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const createInvoice = async () => {
    if (saving) return;
    const amount = Number(price.replace(',', '.'));
    if (!customerId) {
      setError('Zgjidh një klient për faturën.');
      return;
    }
    if (!title.trim()) {
      setError('Shkruaj përshkrimin e punës.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Shkruaj një çmim të vlefshëm.');
      return;
    }

    setSaving(true);
    try {
      const invoice = await addInvoice({
        customerId,
        title: title.trim(),
        vatRate: settings.autoVat ? settings.vatRate : 0,
        items: [{ id: uid(), title: title.trim(), quantity: 1, unit: 'copë', unitPrice: amount }],
      });
      router.replace(`../../invoice/${invoice.id}`);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Provo përsëri.';
      setError(message);
      Alert.alert('Nuk u ruajt fatura', message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <Header title="Faturë e re" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[styles.label, { color: colors.textMuted }]}>Zgjidh klientin</Text>
        {customers.length > 0 ? (
          <View style={styles.customers}>
            {customers.map((customer) => {
              const selected = customer.id === customerId;
              return (
                <Pressable
                  key={customer.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setCustomerId(customer.id);
                    setError('');
                  }}
                  style={[
                    styles.customer,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                    selected && { backgroundColor: colors.primary, borderColor: colors.primary },
                  ]}
                >
                  <Text style={[styles.customerName, { color: selected ? '#FFFFFF' : colors.text }]}>
                    {customer.name}
                  </Text>
                  {selected ? <Feather name="check" size={16} color="#FFFFFF" /> : null}
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Text style={[styles.helper, { color: colors.textMuted }]}>Shto një klient para se të krijosh faturën.</Text>
        )}

        <Input
          label="Përshkrimi i punës"
          icon="file-text"
          placeholder="p.sh. Riparim elektrik"
          value={title}
          onChangeText={(value) => {
            setTitle(value);
            setError('');
          }}
        />
        <Input
          label={`Çmimi (${currency})`}
          icon="credit-card"
          placeholder="0.00"
          value={price}
          onChangeText={(value) => {
            setPrice(value);
            setError('');
          }}
          keyboardType="decimal-pad"
        />
        {settings.autoVat ? (
          <Text style={[styles.helper, { color: colors.textMuted }]}>Do të aplikohet TVSH {settings.vatRate}%.</Text>
        ) : null}
        {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
        <Button
          label="Krijo faturën"
          icon="plus"
          loading={saving}
          onPress={() => void createInvoice()}
          disabled={customers.length === 0}
          style={styles.submit}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 32 },
  label: { fontSize: 12, fontWeight: '600', marginBottom: 8 },
  customers: { gap: 8, marginBottom: 20 },
  customer: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  customerName: { fontSize: 14, fontWeight: '600' },
  helper: { fontSize: 12, marginBottom: 14 },
  error: { fontSize: 13, marginBottom: 12 },
  submit: { marginTop: 8 },
});
