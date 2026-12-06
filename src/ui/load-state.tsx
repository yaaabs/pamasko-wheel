import { Text } from 'react-native';
import { useAppPreferences } from "./app-preferences";
import { Action, useBodyStyle } from './common';

export function LoadState({ error, reload }: { error: boolean; reload: () => void }) {
  const { t } = useAppPreferences();
  const body = useBodyStyle();
  return error ? <><Text style={body} accessibilityRole="alert">{t('Couldn’t read or save this session. Reload to check its saved state.')}</Text>
    <Action label={t('Reload saved state')} onPress={reload} /></> : <Text style={body}>{t('Loading…')}</Text>;
}
