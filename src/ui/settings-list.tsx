import { useRef, useState, type ComponentRef, type PropsWithChildren } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from './app-icon';
import { useAppPreferences, useThemedStyles, type AppColors } from './app-preferences';

export function SettingsGroup({ label, children }: PropsWithChildren<{ label: string }>) {
  const styles = useThemedStyles(createStyles);
  return <View style={styles.group}>
    <Text accessibilityRole="header" style={styles.heading}>{label}</Text>
    <View style={styles.list}>{children}</View>
  </View>;
}

export function SettingsRow({ label, value, selected, expanded, onPress, ref }: {
  label: string; value?: string; selected?: boolean; expanded?: boolean; onPress: () => void;
  ref?: React.Ref<ComponentRef<typeof Pressable>>;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppPreferences();
  const [focused, setFocused] = useState(false);
  return <Pressable ref={ref} accessibilityLabel={value ? `${label}, ${value}` : label}
    accessibilityRole={selected === undefined ? 'button' : 'radio'}
    accessibilityState={{ checked: selected, expanded }} onPress={onPress}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    style={({ pressed }) => [styles.row, selected !== undefined && styles.option,
      (pressed || selected) && styles.active, focused && styles.focus]}>
    <View style={styles.copy}>
      <Text style={styles.label}>{label}</Text>
      {value && <Text style={styles.value}>{value}</Text>}
    </View>
    <View aria-hidden style={expanded === undefined ? styles.indicator : [styles.indicator, expanded ? styles.up : styles.down]}>
      {selected === undefined ? <AppIcon name="next" color={colors.muted} size={16} /> :
        selected && <AppIcon name="check" size={18} />}
    </View>
  </Pressable>;
}

type Choice<Value> = { id: Value; label: string; detail?: string };

export function SettingsChoices<Value extends string>({ label, value, choices, onChange }: {
  label: string; value: Value; choices: readonly Choice<Value>[]; onChange: (id: Value) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<ComponentRef<typeof Pressable>>(null);
  const current = choices.find(item => item.id === value);

  function choose(id: Value) {
    onChange(id);
    setExpanded(false);
    if (Platform.OS === 'web') trigger.current?.focus();
    else if (trigger.current) AccessibilityInfo.sendAccessibilityEvent?.(trigger.current, 'focus');
  }

  return <View>
    <SettingsRow ref={trigger} label={label} value={current?.label} expanded={expanded} onPress={() => setExpanded(!expanded)} />
    {expanded && <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.options}>
      {choices.map(choice => <SettingsRow key={choice.id} label={choice.label} value={choice.detail}
        selected={choice.id === value} onPress={() => choose(choice.id)} />)}
    </View>}
  </View>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  group: { gap: 6 },
  heading: { color: colors.muted, fontSize: 14, fontWeight: '700', paddingHorizontal: 12 },
  list: { backgroundColor: colors.line, gap: StyleSheet.hairlineWidth, borderColor: colors.line,
    borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, overflow: 'hidden' },
  row: { minHeight: 50, backgroundColor: colors.sheet, flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 13, paddingVertical: 8, borderWidth: 2, borderColor: 'transparent' },
  copy: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between',
    columnGap: 12, rowGap: 2 },
  label: { color: colors.pine, fontSize: 16, fontWeight: '600', flexShrink: 1 },
  value: { color: colors.muted, fontSize: 15, flexShrink: 1 },
  indicator: { width: 18, alignItems: 'center' },
  down: { transform: [{ rotate: '90deg' }] },
  up: { transform: [{ rotate: '-90deg' }] },
  options: { backgroundColor: colors.line, gap: StyleSheet.hairlineWidth, paddingTop: StyleSheet.hairlineWidth },
  option: { backgroundColor: colors.surface, paddingLeft: 23 },
  active: { backgroundColor: colors.goldWash },
  focus: { borderColor: colors.pine },
});
