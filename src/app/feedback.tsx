import Constants from 'expo-constants';
import { useAppPreferences, useThemedStyles, type AppColors } from '../ui/app-preferences';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Keyboard, Linking, Platform, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { configuredSupportEmail, feedbackKinds, feedbackMailto, type FeedbackKind } from '../features/feedback-draft';
import { Action, Page, Title, useBodyStyle } from '../ui/common';

const draftLimit = 1200;
type DraftAction = 'email' | 'share';
const platformName = Platform.select({ android: 'Android', ios: 'iOS', web: 'Web', default: Platform.OS });

export default function Feedback() {
  const { type } = useLocalSearchParams<{ type?: string }>();
  const recipient = configuredSupportEmail();
  const kind = type === 'suggestion' || (type === 'support' && recipient) ? type : 'bug';
  return <FeedbackForm key={kind} kind={kind} recipient={recipient} />;
}

function FeedbackForm({ kind, recipient }: { kind: FeedbackKind; recipient?: string }) {
  const { t } = useAppPreferences();
  const styles = useThemedStyles(createStyles);
  const body = useBodyStyle();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState<DraftAction | null>(null);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(false);
  const [focused, setFocused] = useState(false);
  const title = t(feedbackKinds[kind].title);
  const prompt = t(feedbackKinds[kind].prompt);
  const version = Constants.expoConfig?.version;
  const trimmed = draft.trim();
  const subject = `Pamasko Wheel: ${title}`;
  const message = `${trimmed}\n\n${t('App version: {version}', { version: version || t('Unknown') })}\n${t('Platform: {platform}', { platform: platformName })}`;
  const shareMessage = `${subject}\n\n${message}`;

  async function openDraft(action: DraftAction) {
    if (!trimmed || busy || (action === 'email' && !recipient)) return;
    setBusy(action);
    setError('');
    Keyboard.dismiss();
    try {
      if (action === 'email' && recipient) {
        await Linking.openURL(feedbackMailto(recipient, subject, message));
      } else {
        await Share.share({ message: shareMessage });
      }
    } catch (failure) {
      if (failure instanceof Error && failure.name === 'AbortError') return;
      setError(action === 'email'
        ? t('Could not open an email app. You can share or copy your draft.')
        : t('Could not open sharing. You can copy your draft below.'));
      setPreview(true);
    } finally {
      setBusy(null);
    }
  }

  return <Page formStep="edit">
    <Title>{title}</Title>
    <View style={styles.field}>
      <Text style={body}>{prompt}</Text>
      <TextInput
        accessibilityLabel={t('Your message')}
        accessibilityHint={prompt}
        multiline
        maxLength={draftLimit}
        editable={!busy}
        value={draft}
        onChangeText={value => {
          setDraft(value);
          setError('');
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[body, styles.input, focused && styles.inputFocus]}
      />
      <Text style={styles.detail}>
        {draft.length === draftLimit ? `${t('Character limit reached ({count}).', { count: draftLimit.toLocaleString() })} ` : ''}
        {t('Your draft includes the app version and platform.')}
      </Text>
    </View>
    <View style={styles.actions}>
      {recipient && <Action label={busy === 'email' ? t('Opening email…') : t('Open email')}
        onPress={() => void openDraft('email')} disabled={!trimmed || !!busy}
        accessibilityState={{ busy: busy === 'email' }} />}
      <Action label={busy === 'share' ? t('Opening sharing…') : t('Share draft')}
        onPress={() => void openDraft('share')} secondary={!!recipient} disabled={!trimmed || !!busy}
        accessibilityState={{ busy: busy === 'share' }} />
      {error !== '' && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      <Action label={preview ? t('Hide draft preview') : t('Preview draft')}
        onPress={() => setPreview(!preview)} secondary disabled={!trimmed || !!busy}
        accessibilityState={{ expanded: preview && !!trimmed }} />
      {preview && !!trimmed && <Text selectable style={[body, styles.preview]}>{shareMessage}</Text>}
    </View>
  </Page>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  field: { gap: 8 },
  input: {
    backgroundColor: colors.paper, borderColor: colors.fieldBorder, borderRadius: 14, borderWidth: 2,
    minHeight: 128, padding: 12, textAlignVertical: 'top',
  },
  inputFocus: { borderColor: colors.pine },
  detail: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  actions: { gap: 8 },
  error: { color: colors.danger, fontSize: 15, lineHeight: 22 },
  preview: { backgroundColor: colors.surface, borderRadius: 14, padding: 12 },
});
