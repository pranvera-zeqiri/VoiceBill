import { invoiceService } from '@/services/invoiceService';
import { useApp } from '@/context/AppContext';
import { Screen } from '@/components/Screen';
import { useAppTheme } from '@/components/useAppTheme';
import { Feather } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

const ORANGE = '#FB923C';
const BAR_COUNT = 35;
const TRANSCRIPTION_CHUNK_MS = 2000;
const RECORDING_OPTIONS = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true };

interface ReviewItem {
  id: string;
  title: string;
  quantity: string;
  unit: string;
  unitPrice: string;
}

function formatTimer(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function VoiceInvoiceScreen() {
  const router = useRouter();
  const { refreshInvoices, user } = useApp();
  const currency = user?.currency ?? 'EUR';
  const { colors, darkMode } = useAppTheme();
  const mountedRef = useRef(true);
  const processingRef = useRef(false);
  const chunkingRef = useRef(false);
  const rotationPromiseRef = useRef<Promise<void> | null>(null);
  const queuedTranscriptionsRef = useRef<Promise<void>>(Promise.resolve());
  const transcriptPartsRef = useRef<string[]>([]);
  const failedSegmentsRef = useRef<string[]>([]);
  const elapsedMillisRef = useRef(0);
  const segmentStartedAtRef = useRef(0);
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [audioUri, setAudioUri] = useState('');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [transcribedSegmentCount, setTranscribedSegmentCount] = useState(0);
  const [transcriptionPending, setTranscriptionPending] = useState(false);
  const [transcriptionError, setTranscriptionError] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewCustomer, setReviewCustomer] = useState('');
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([]);
  const [reviewStatus, setReviewStatus] = useState<'draft' | 'pending' | 'paid'>('pending');
  const [reviewDuration, setReviewDuration] = useState(0);
  const [reviewResult, setReviewResult] = useState<Awaited<ReturnType<typeof invoiceService.extractInvoiceFromTranscript>> | null>(null);
  const recorder = useAudioRecorder(RECORDING_OPTIONS);
  const recorderState = useAudioRecorderState(recorder, 100);

  const queueTranscription = useCallback((uri: string) => {
    const task = queuedTranscriptionsRef.current.then(async () => {
      try {
        const text = await invoiceService.transcribeAudioSegment(uri);
        if (text) {
          transcriptPartsRef.current.push(text);
          if (mountedRef.current) {
            setLiveTranscript(transcriptPartsRef.current.join(' '));
            setTranscribedSegmentCount(transcriptPartsRef.current.length);
          }
        }
      } catch (error) {
        console.error('Nuk u transkriptua segmenti audio:', error);
        if (!failedSegmentsRef.current.includes(uri)) failedSegmentsRef.current.push(uri);
        if (mountedRef.current) setTranscriptionError(true);
      }
    });
    queuedTranscriptionsRef.current = task;
    if (mountedRef.current) setTranscriptionPending(true);
    void task.finally(() => {
      if (mountedRef.current && queuedTranscriptionsRef.current === task) {
        setTranscriptionPending(false);
      }
    });
  }, []);

  const rotateChunk = useCallback(() => {
    if (rotationPromiseRef.current || chunkingRef.current || processingRef.current) {
      return rotationPromiseRef.current ?? Promise.resolve();
    }

    chunkingRef.current = true;
    const operation = (async () => {
      try {
        await recorder.stop();
        const uri = recorder.uri ?? recorder.getStatus().url ?? '';
        elapsedMillisRef.current += Date.now() - segmentStartedAtRef.current;
        if (uri) queueTranscription(uri);

        await recorder.prepareToRecordAsync();
        if (!mountedRef.current) return;
        recorder.record();
        segmentStartedAtRef.current = Date.now();
      } catch (error) {
        console.error('Nuk u nda regjistrimi për transkriptim live:', error);
        if (mountedRef.current) {
          setRecording(false);
          Alert.alert(
            'Regjistrimi u ndërpre',
            error instanceof Error ? error.message : 'Nuk mund të vazhdohet regjistrimi audio.'
          );
        }
      } finally {
        chunkingRef.current = false;
      }
    })();
    rotationPromiseRef.current = operation;
    void operation.finally(() => {
      if (rotationPromiseRef.current === operation) rotationPromiseRef.current = null;
    });
    return operation;
  }, [queueTranscription, recorder]);

  const startRecording = useCallback(async () => {
    const permission = await requestRecordingPermissionsAsync();
    if (!mountedRef.current) return;
    if (!permission.granted) {
      Alert.alert('Leja për mikrofonin', 'Lejo përdorimin e mikrofonit për të regjistruar faturën.');
      router.back();
      return;
    }

    await setAudioModeAsync({
      allowsRecording: true,
      playsInSilentMode: true,
    });
    if (!mountedRef.current) return;
    await recorder.prepareToRecordAsync();
    if (!mountedRef.current) return;
    recorder.record();

    segmentStartedAtRef.current = Date.now();
    if (mountedRef.current) setRecording(true);
  }, [recorder, router]);

  useEffect(() => {
    mountedRef.current = true;
    const startTimer = setTimeout(() => {
      void startRecording().catch((error: unknown) => {
        console.error('Nuk mund të niste regjistrimi audio:', error);
        Alert.alert(
          'Regjistrimi dështoi',
          error instanceof Error ? error.message : 'Kontrollo lejen e mikrofonit dhe provo përsëri.'
        );
        router.back();
      });
    }, 0);
    return () => {
      clearTimeout(startTimer);
      mountedRef.current = false;
      if (recorder.getStatus().isRecording) {
        void recorder.stop().catch((error: unknown) => {
          console.error('Nuk u mbyll regjistrimi audio:', error);
        });
      }
      void setAudioModeAsync({ allowsRecording: false }).catch((error: unknown) => {
        console.error('Nuk u rivendos modaliteti audio:', error);
      });
    };
  }, [recorder, router, startRecording]);

  useEffect(() => {
    if (!recording || paused || processing) return;
    const timer = setInterval(() => {
      setTimerSeconds(
        Math.floor((elapsedMillisRef.current + Date.now() - segmentStartedAtRef.current) / 1000)
      );
    }, 1000);
    const chunkTimer = setInterval(() => {
      void rotateChunk();
    }, TRANSCRIPTION_CHUNK_MS);
    return () => {
      clearInterval(timer);
      if (chunkTimer) clearInterval(chunkTimer);
    };
  }, [paused, processing, recording, rotateChunk]);

  const togglePause = async () => {
    if (!recording || processing) return;
    try {
      if (paused) {
        recorder.record();
        setPaused(false);
      } else {
        recorder.pause();
        elapsedMillisRef.current += Date.now() - segmentStartedAtRef.current;
        setTimerSeconds(Math.floor(elapsedMillisRef.current / 1000));
        setPaused(true);
      }
      if (paused) segmentStartedAtRef.current = Date.now();
    } catch (error) {
      Alert.alert('Gabim audio', error instanceof Error ? error.message : 'Regjistrimi nuk mund të ndryshohej.');
    }
  };

  const finish = async () => {
    if (processingRef.current) return;
    processingRef.current = true;
    setProcessing(true);
    try {
      if (rotationPromiseRef.current) await rotationPromiseRef.current;
      let uri = audioUri;
      if (recording) {
        await recorder.stop();
        uri = recorder.uri ?? recorder.getStatus().url ?? uri;
        elapsedMillisRef.current += Date.now() - segmentStartedAtRef.current;
        if (uri) queueTranscription(uri);
        setRecording(false);
        setPaused(false);
        setAudioUri(uri);
      }

      const durationSeconds = Math.floor(elapsedMillisRef.current / 1000);
      setTimerSeconds(durationSeconds);
      await queuedTranscriptionsRef.current;
      const failedSegments = failedSegmentsRef.current.splice(0);
      for (const failedUri of failedSegments) {
        const text = await invoiceService.transcribeAudioSegment(failedUri);
        if (text) {
          transcriptPartsRef.current.push(text);
          setLiveTranscript(transcriptPartsRef.current.join(' '));
          setTranscribedSegmentCount(transcriptPartsRef.current.length);
        }
      }
      const finalUri = uri;
      if (!finalUri) throw new Error('Nuk u gjet regjistrimi audio ose transkripti.');

      await setAudioModeAsync({ allowsRecording: false });

      const fallbackTranscript = transcriptPartsRef.current.join(' ').trim();
      const result = fallbackTranscript
        ? await invoiceService.extractInvoiceFromTranscript(fallbackTranscript, durationSeconds)
        : await invoiceService.transcribeAndExtractInvoice(finalUri, durationSeconds);
      const invoiceItems = result.items.map((item) => ({
        title: item.name,
        quantity: item.quantity,
        unit: item.unit,
        unitPrice: item.unit_price,
        needsConfirm: false,
      }));
      if (!result.client_name.trim()) {
        throw new Error('AI nuk identifikoi emrin e klientit nga regjistrimi. Provo të thuash emrin më qartë.');
      }
      if (!invoiceItems.length) {
        throw new Error('AI nuk identifikoi asnjë zë faturimi nga regjistrimi.');
      }
      setReviewResult(result);
      setReviewCustomer(result.client_name);
      setReviewTitle(result.service_summary || invoiceItems[0].title);
      setReviewItems(
        invoiceItems.map((item, index) => ({
          id: `${index}-${item.title}`,
          title: item.title,
          quantity: String(item.quantity),
          unit: item.unit,
          unitPrice: String(item.unitPrice),
        }))
      );
      setReviewStatus('pending');
      setReviewDuration(durationSeconds);
      setReviewOpen(true);
    } catch (error) {
      Alert.alert(
        'Nuk u analizua regjistrimi',
        error instanceof Error
          ? error.message
          : 'Kontrollo lidhjen me Supabase dhe konfigurimin e Edge Function, pastaj provo përsëri.'
      );
    } finally {
      processingRef.current = false;
      setProcessing(false);
    }
  };

  const patchReviewItem = (id: string, patch: Partial<ReviewItem>) => {
    setReviewItems((items) => items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const saveReviewedInvoice = async () => {
    if (!reviewResult) return;
    const customerName = reviewCustomer.trim();
    if (!customerName) {
      Alert.alert('Mungon klienti', 'Shkruaj emrin e klientit para ruajtjes.');
      return;
    }
    const items = reviewItems
      .filter((item) => item.title.trim())
      .map((item) => ({
        title: item.title.trim(),
        quantity: Number(item.quantity.replace(',', '.')),
        unit: item.unit.trim() || 'copë',
        unitPrice: Number(item.unitPrice.replace(',', '.')),
        needsConfirm: false,
      }))
      .filter((item) => Number.isFinite(item.quantity) && item.quantity > 0 && Number.isFinite(item.unitPrice) && item.unitPrice >= 0);
    if (!items.length) {
      Alert.alert('Mungojnë zërat', 'Shto të paktën një zë të vlefshëm me sasi dhe çmim.');
      return;
    }

    processingRef.current = true;
    setProcessing(true);
    try {
      const invoice = await invoiceService.createVoiceInvoice(
        {
          ...reviewResult,
          client_name: customerName,
          service_summary: reviewTitle.trim() || items[0].title,
          duration_seconds: reviewDuration,
        },
        items,
        reviewStatus
      );
      await refreshInvoices();
      setReviewOpen(false);
      Alert.alert('Fatura u krijua', 'Fatura u ruajt në Supabase dhe është gati për PDF.', [
        { text: 'Shiko faturën', onPress: () => router.replace(`/invoice/${invoice.id}`) },
      ]);
    } catch (error) {
      Alert.alert(
        'Nuk u ruajt fatura',
        error instanceof Error ? error.message : 'Kontrollo lidhjen me Supabase dhe provo përsëri.'
      );
    } finally {
      processingRef.current = false;
      setProcessing(false);
    }
  };

  const cancel = async () => {
    processingRef.current = true;
    setProcessing(true);
    try {
      if (rotationPromiseRef.current) await rotationPromiseRef.current;
    } catch (error) {
      console.error('Nuk u përfundua segmenti para anulimit:', error);
    }
    if (recorder.getStatus().isRecording || paused) {
      try {
        await recorder.stop();
      } catch (error) {
        console.error('Nuk u anulua regjistrimi:', error);
      }
    }
    await setAudioModeAsync({ allowsRecording: false });
    router.back();
  };

  return (
    <Screen style={styles.screen} edges={['top', 'bottom']}>
      <StatusBar style={darkMode ? 'light' : 'dark'} />
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Kthehu"
          onPress={() => router.back()}
          style={[styles.backButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.backGlyph, { color: colors.text }]}>&lt;</Text>
        </Pressable>
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: colors.text }]}>Regjistro punën</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>Fol natyrshëm, AI e rregullon vetë.</Text>
        </View>
        <View style={[styles.timer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.timerDot, paused && styles.pausedDot]} />
          <Text style={[styles.timerText, { color: colors.text }]}>{formatTimer(timerSeconds)}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={[styles.transcriptCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.cardHeading}>
            <View style={[styles.liveDot, paused && styles.pausedDot]} />
            <Text style={[styles.cardHeadingText, { color: colors.textMuted }]}>
              {recording
                ? paused
                  ? 'Në pauzë'
                  : transcriptionPending
                    ? 'AI po transkripton...'
                    : 'AI po dëgjon'
                : 'Transkripti'}
            </Text>
          </View>
          <Text style={[styles.transcriptText, { color: colors.text }]}>
            {liveTranscript ||
              (transcriptionError
                ? 'Disa fjalë nuk u njohën ende. Vazhdo të flasësh; AI do të provojë me segmentet pasuese.'
                : 'Fjalët e tua do të shfaqen këtu pas analizimit të segmentit të parë audio.')}
          </Text>
        </View>

        <View style={styles.aiHeading}>
          <Text style={styles.sparkle}>✦</Text>
          <Text style={[styles.aiLabel, { color: colors.textMuted }]}>
            {transcriptionPending ? '✦ AI po shkruan atë që po thua' : '✦ Transkriptim live me AI'}
          </Text>
        </View>
        <View style={styles.chips}>
          <Chip label={transcriptionError ? 'Transkriptimi po riprovohet' : `${transcribedSegmentCount} segmente analizuar`} />
          <Chip label="Fatura plotësohet pas përfundimit" />
        </View>
      </ScrollView>

      {reviewOpen ? (
        <View style={styles.reviewOverlay}>
          <View style={[styles.reviewSheet, { backgroundColor: colors.surface }]}>
            <Text style={[styles.reviewTitle, { color: colors.text }]}>Rishiko faturën</Text>
            <Text style={[styles.reviewSubtitle, { color: colors.textMuted }]}>
              Korrigjo të dhënat para ruajtjes.
            </Text>
            <ScrollView style={styles.reviewScroll} keyboardShouldPersistTaps="handled">
              <Text style={[styles.reviewLabel, { color: colors.textMuted }]}>Klienti</Text>
              <TextInput
                value={reviewCustomer}
                onChangeText={setReviewCustomer}
                style={[styles.reviewInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
              />
              <Text style={[styles.reviewLabel, { color: colors.textMuted }]}>Përshkrimi</Text>
              <TextInput
                value={reviewTitle}
                onChangeText={setReviewTitle}
                style={[styles.reviewInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
              />
              <Text style={[styles.reviewLabel, { color: colors.textMuted }]}>Zërat</Text>
              {reviewItems.map((item, index) => (
                <View key={item.id} style={[styles.reviewItem, { borderColor: colors.border }]}>
                  <Text style={[styles.reviewItemIndex, { color: colors.textMuted }]}>Zëri {index + 1}</Text>
                  <TextInput
                    value={item.title}
                    onChangeText={(value) => patchReviewItem(item.id, { title: value })}
                    placeholder="Përshkrimi"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.reviewInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
                  />
                  <View style={styles.reviewItemRow}>
                    <TextInput
                      value={item.quantity}
                      onChangeText={(value) => patchReviewItem(item.id, { quantity: value })}
                      keyboardType="decimal-pad"
                      placeholder="Sasia"
                      placeholderTextColor={colors.textMuted}
                      style={[styles.reviewInput, styles.reviewSmallInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
                    />
                    <TextInput
                      value={item.unit}
                      onChangeText={(value) => patchReviewItem(item.id, { unit: value })}
                      placeholder="Njësia"
                      placeholderTextColor={colors.textMuted}
                      style={[styles.reviewInput, styles.reviewSmallInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
                    />
                    <TextInput
                      value={item.unitPrice}
                      onChangeText={(value) => patchReviewItem(item.id, { unitPrice: value })}
                      keyboardType="decimal-pad"
                      placeholder={`Çmimi (${currency})`}
                      placeholderTextColor={colors.textMuted}
                      style={[styles.reviewInput, styles.reviewSmallInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
                    />
                  </View>
                </View>
              ))}
              <Text style={[styles.reviewLabel, { color: colors.textMuted }]}>Statusi i pagesës</Text>
              <View style={styles.reviewStatusRow}>
                {([
                  ['draft', 'Drafit'],
                  ['pending', 'E papaguar'],
                  ['paid', 'E paguar'],
                ] as const).map(([value, label]) => (
                  <Pressable
                    key={value}
                    onPress={() => setReviewStatus(value)}
                    style={[
                      styles.reviewStatusChip,
                      { borderColor: colors.border },
                      reviewStatus === value && { backgroundColor: colors.primary, borderColor: colors.primary },
                    ]}
                  >
                    <Text style={{ color: reviewStatus === value ? '#FFFFFF' : colors.text, fontWeight: '700', fontSize: 12 }}>
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
            <View style={styles.reviewActions}>
              <Pressable
                onPress={() => setReviewOpen(false)}
                style={[styles.reviewSecondary, { borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700' }}>Anulo</Text>
              </Pressable>
              <Pressable
                onPress={() => void saveReviewedInvoice()}
                disabled={processing}
                style={[styles.reviewPrimary, processing && styles.disabled]}
              >
                {processing ? <ActivityIndicator color="#FFFFFF" /> : (
                  <Text style={styles.reviewPrimaryText}>Ruaj faturën</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      <View style={styles.bottom}>
        <View style={styles.waveform}>
          {Array.from({ length: BAR_COUNT }, (_, index) => {
            const shape = 0.18 + Math.sin((index / (BAR_COUNT - 1)) * Math.PI) * 0.82;
            const variation = 0.25 + ((index * 17) % 13) / 20;
            const meter = recorderState.metering === undefined
              ? 0
              : Math.max(0, Math.min(1, (recorderState.metering + 60) / 60));
            const height = recording && !paused ? Math.max(4, 66 * meter * shape * variation) : 5;
            return <View key={index} style={[styles.waveBar, { height }]} />;
          })}
        </View>
        <View style={styles.controls}>
          <Pressable
            accessibilityLabel={paused ? 'Vazhdo regjistrimin' : 'Pauzo regjistrimin'}
            disabled={!recording || processing}
            style={[styles.sideButton, { backgroundColor: colors.surface, borderColor: colors.border }, (!recording || processing) && styles.disabled]}
            onPress={() => void togglePause()}
          >
            <Feather name={paused ? 'play' : 'pause'} size={20} color={colors.text} />
          </Pressable>
          <Pressable
            accessibilityLabel="Përfundo regjistrimin"
            disabled={processing || (!recording && !audioUri)}
            style={[styles.stopOuter, processing && styles.disabled]}
            onPress={() => void finish()}
          >
            <View style={styles.stopInner}>
              {processing ? (
                <ActivityIndicator size="large" color="#141312" />
              ) : (
                <Feather name={recording ? 'square' : 'mic'} size={26} color="#141312" />
              )}
            </View>
          </Pressable>
          <Pressable
            accessibilityLabel="Anulo regjistrimin"
            disabled={processing}
            style={[styles.sideButton, { backgroundColor: colors.surface, borderColor: colors.border }, processing && styles.disabled]}
            onPress={() => void cancel()}
          >
            <Feather name="x" size={21} color={colors.text} />
          </Pressable>
        </View>
        <Text style={[styles.caption, { color: colors.textMuted }]}>
          {processing ? 'Duke hapur faturën...' : 'Prek për të përfunduar'}
        </Text>
      </View>
    </Screen>
  );
}

function Chip({ label }: { label: string }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: 'transparent' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 18 },
  backButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  backGlyph: { fontSize: 24, lineHeight: 27 },
  headerText: { flex: 1 },
  title: { fontSize: 19, fontWeight: '800' },
  subtitle: { fontSize: 11, marginTop: 3 },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1 },
  timerDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#EF4444' },
  pausedDot: { backgroundColor: '#78716C' },
  timerText: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  body: { paddingHorizontal: 20, paddingBottom: 12 },
  transcriptCard: { minHeight: 200, padding: 18, borderWidth: 1, borderRadius: 20 },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: ORANGE },
  cardHeadingText: { fontSize: 12, fontWeight: '600' },
  transcriptText: { fontSize: 16, lineHeight: 25 },
  aiHeading: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 20, marginBottom: 10 },
  sparkle: { color: ORANGE, fontSize: 16 },
  aiLabel: { fontSize: 13, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 9, backgroundColor: '#1C1917', borderRadius: 14, borderWidth: 1, borderColor: '#292524' },
  chipText: { color: '#E7E5E4', fontSize: 12, fontWeight: '600' },
  reviewOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 20,
    backgroundColor: 'rgba(15,23,42,0.78)',
    justifyContent: 'flex-end',
  },
  reviewSheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 12,
  },
  reviewTitle: { fontSize: 20, fontWeight: '800' },
  reviewSubtitle: { fontSize: 12, marginTop: 4, marginBottom: 12 },
  reviewScroll: { maxHeight: 520 },
  reviewLabel: { fontSize: 12, fontWeight: '700', marginTop: 10, marginBottom: 7 },
  reviewInput: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  reviewItem: { borderWidth: 1, borderRadius: 14, padding: 10, marginBottom: 8 },
  reviewItemIndex: { fontSize: 11, fontWeight: '700', marginBottom: 6 },
  reviewItemRow: { flexDirection: 'row', gap: 7, marginTop: 7 },
  reviewSmallInput: { flex: 1 },
  reviewStatusRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  reviewStatusChip: {
    flex: 1,
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewActions: { flexDirection: 'row', gap: 10, paddingTop: 10 },
  reviewSecondary: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewPrimary: {
    flex: 1.35,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: ORANGE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewPrimaryText: { color: '#FFFFFF', fontWeight: '800' },
  bottom: { paddingHorizontal: 24, paddingBottom: 12 },
  waveform: { height: 76, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 3 },
  waveBar: { width: 3, borderRadius: 3, backgroundColor: ORANGE },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 30, marginTop: 12 },
  sideButton: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  disabled: { opacity: 0.55 },
  stopOuter: { width: 104, height: 104, borderRadius: 52, borderWidth: 2, borderColor: 'rgba(251,146,60,0.35)', backgroundColor: 'rgba(251,146,60,0.13)', alignItems: 'center', justifyContent: 'center' },
  stopInner: { width: 80, height: 80, borderRadius: 40, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center' },
  caption: { textAlign: 'center', fontSize: 12, marginTop: 12 },
});
