import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Screen, TextField } from '@/components/ui';
import { entryTotals } from '@/features/ledger/compute';
import { useAddEntry, useLedger, useUpsertCustomer } from '@/features/ledger/hooks';
import { expoSpeechProvider } from '@/features/voice/expoSpeechProvider';
import { parseVoiceEntry } from '@/features/voice/parse';
import type { SpeechErrorCode } from '@/features/voice/speech';
import { missingFields, toEditable, VoiceConfirmCard, type EditableDraft } from '@/features/voice/VoiceConfirmCard';
import { colors, space, useTheme } from '@/theme';

const speech = expoSpeechProvider;

export default function VoiceEntryScreen() {
  const { t, i18n } = useTranslation();
  const p = useTheme();
  const { customers } = useLedger();
  const addEntry = useAddEntry();
  const upsertCustomer = useUpsertCustomer();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState<SpeechErrorCode | null>(null);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [transcript, setTranscript] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditableDraft | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    void speech.isAvailable().then((ok) => {
      setAvailable(ok);
      if (!ok) setTyping(true);
    });
    return () => stopRef.current?.();
  }, []);

  const understand = (text: string) => {
    setTranscript(text);
    setDraft(toEditable(parseVoiceEntry(text)));
  };

  const startListening = async () => {
    setError(null);
    setPartial('');
    if (!(await speech.requestPermission())) return setError('permission-denied');
    setListening(true);
    let finalText = '';
    stopRef.current = await speech.start(i18n.language === 'en' ? 'en-IN' : 'hi-IN', {
      onPartial: setPartial,
      onFinal: (txt) => {
        finalText = txt;
        setPartial(txt);
      },
      onError: (c) => {
        setError(c);
        setListening(false);
      },
      onEnd: () => {
        setListening(false);
        if (finalText.trim()) understand(finalText);
      },
    });
  };
  const stopListening = () => stopRef.current?.();

  const save = async () => {
    if (!draft || missingFields(draft).length > 0 || !draft.direction || !draft.gradeCode) return;
    const existing = customers.find((c) => c.name.toLowerCase() === draft.name.trim().toLowerCase());
    const customerId =
      existing?.id ??
      (await upsertCustomer.mutateAsync({ name: draft.name.trim(), phone: null, kind: draft.direction === 'buy' ? 'supplier' : 'buyer' }));
    const weightTenths = Math.round(Number(draft.weight) * 10);
    const ratePaise = Math.round(Number(draft.rate) * 100);
    const net = entryTotals({ weightTenths, ratePaise, deductions: draft.deductions, paidPaise: 0 }).netPaise;
    const entry = await addEntry.mutateAsync({
      input: {
        direction: draft.direction,
        customerId,
        counterpartyName: existing?.name ?? draft.name.trim(),
        counterpartyPhone: existing?.phone ?? null,
        gradeCode: draft.gradeCode,
        weightTenths,
        ratePaise,
        deductions: draft.deductions,
        paymentMode: draft.paymentMode,
        paidPaise: draft.paymentMode === 'credit' ? 0 : net,
        paymentRef: null,
        channel: 'walk_in',
      },
    });
    router.replace(`/ledger/${entry.id}`);
  };

  const editFull = () => {
    if (!draft) return;
    router.replace({ pathname: '/ledger/new', params: { direction: draft.direction ?? 'buy', prefill: JSON.stringify(draft) } });
  };

  const errorText =
    error === 'permission-denied' ? t('voice.permission') : error === 'no-speech' ? t('voice.noSpeech') : error === 'not-available' ? t('voice.notAvailable') : error ? t('voice.failed') : null;

  return (
    <Screen
      topInset={false}
      footer={
        draft ? (
          <View style={styles.footer}>
            <View style={styles.flex}>
              <Button variant="secondary" label={t('voice.editFull')} onPress={editFull} testID="voice-edit-full" />
            </View>
            <View style={styles.flex}>
              <Button label={t('voice.confirmSave')} onPress={save} disabled={missingFields(draft).length > 0} loading={addEntry.isPending} testID="voice-save" />
            </View>
          </View>
        ) : undefined
      }
    >
      <Stack.Screen options={{ headerShown: true, title: t('voice.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />

      {draft && transcript !== null ? (
        <>
          <VoiceConfirmCard value={draft} onChange={setDraft} transcript={transcript} />
          <Button variant="secondary" label={t('voice.again')} onPress={() => { setDraft(null); setTranscript(null); setTyped(''); }} testID="voice-again" />
        </>
      ) : (
        <>
          <AppText variant="title" align="center">{t('voice.example')}</AppText>
          {available ? (
            <View style={styles.micWrap}>
              <Pressable
                testID="voice-mic"
                accessibilityRole="button"
                accessibilityLabel={t('voice.hold')}
                accessibilityState={{ busy: listening }}
                onPressIn={startListening}
                onPressOut={stopListening}
                style={[styles.mic, { backgroundColor: listening ? colors.taamba : colors.hara }]}
              >
                <Ionicons name={listening ? 'mic' : 'mic-outline'} size={72} color={colors.cream} />
              </Pressable>
              <AppText variant="bodyStrong" align="center">{listening ? t('voice.listening') : t('voice.hold')}</AppText>
              {partial ? <AppText variant="title" align="center">{`“${partial}”`}</AppText> : null}
            </View>
          ) : null}
          {errorText ? <AppText variant="bodyStrong" color={p.errorText} align="center" accessibilityRole="alert">{`⚠ ${errorText}`}</AppText> : null}
          {typing ? (
            <>
              <TextField testID="voice-typed" label={t('voice.typeLabel')} value={typed} onChangeText={setTyped} placeholder="Ramesh se 38 kilo gatta 9 rupaye" />
              <Button label={t('voice.read')} onPress={() => typed.trim() && understand(typed.trim())} disabled={!typed.trim()} testID="voice-read" />
            </>
          ) : (
            <Button variant="secondary" label={t('voice.typeInstead')} onPress={() => setTyping(true)} testID="voice-type" />
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  micWrap: { alignItems: 'center', gap: space.lg, paddingVertical: space.xl },
  mic: { width: 160, height: 160, borderRadius: 80, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
});
