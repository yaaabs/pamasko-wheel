import Constants from 'expo-constants';
import { useAppPreferences, useThemedStyles, type AppColors } from '../ui/app-preferences';
import { router } from 'expo-router';
import { Image, StyleSheet, Text, View } from 'react-native';

import { configuredSupportEmail, feedbackKinds, type FeedbackKind } from '../features/feedback-draft';
import { Page } from '../ui/common';
import { SettingsChoices, SettingsGroup, SettingsRow } from '../ui/settings-list';
import { SpinSettingsControls } from '../ui/spin-settings';

const helpKinds = ['bug', 'suggestion', 'support'] as const;
const openFeedback = (type: FeedbackKind) => router.push({ pathname: '/feedback', params: { type } });

export default function Settings() {
  const styles = useThemedStyles(createStyles);
  const { appearance, language, setAppearance, setLanguage, t } = useAppPreferences();
  const recipient = configuredSupportEmail();
  const version = Constants.expoConfig?.version;
  return <Page>
    <SettingsGroup label={t('Spin & feedback')}>
      <SpinSettingsControls />
    </SettingsGroup>
    <SettingsGroup label={t('Preferences')}>
      <SettingsChoices label={t('Appearance')} value={appearance} onChange={setAppearance} choices={[
        { id: 'system', label: t('System') }, { id: 'light', label: t('Light') }, { id: 'dark', label: t('Dark') },
      ]} />
      <SettingsChoices label={t('Language')} value={language} onChange={setLanguage} choices={[
        { id: 'system', label: t('System default') }, { id: 'en', label: 'English' }, { id: 'fil', label: 'Filipino' },
      ]} />
    </SettingsGroup>
    <SettingsGroup label={t('Help')}>
      <SettingsRow label={t('How to play')} onPress={() => router.dismissTo({ pathname: '/', params: { tour: '1' } })} />
      {helpKinds.filter(type => type !== 'support' || recipient).map(type =>
        <SettingsRow key={type} label={t(feedbackKinds[type].title)} onPress={() => openFeedback(type)} />)}
    </SettingsGroup>
    <View style={styles.about}>
      <Image accessible={false} source={require('../../assets/images/pamasko-mark.png')} style={styles.logo} />
      <View style={styles.identity}>
        <Text style={styles.label}>Pamasko Wheel</Text>
        {version && <Text style={styles.version}>{t('Version {version}', { version })}</Text>}
      </View>
    </View>
  </Page>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  label: { color: colors.pine, fontSize: 14, fontWeight: '600' },
  about: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },
  logo: { width: 32, height: 32, borderRadius: 8, backgroundColor: colors.surface },
  identity: { flex: 1, gap: 2 },
  version: { color: colors.muted, fontSize: 13 },
});
