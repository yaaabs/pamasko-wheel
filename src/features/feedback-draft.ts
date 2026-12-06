import Constants from 'expo-constants';

export const feedbackKinds = {
  bug: { title: 'Report a bug', prompt: 'What happened? Include the steps that led to the problem.' },
  suggestion: { title: 'Suggest a feature', prompt: 'What would you like to do with Pamasko Wheel?' },
  support: { title: 'Contact support', prompt: 'What do you need help with?' },
} as const;

export type FeedbackKind = keyof typeof feedbackKinds;

export function configuredSupportEmail() {
  const value: unknown = Constants.expoConfig?.extra?.supportEmail;
  if (typeof value !== 'string') return undefined;
  const email = value.trim();
  return /^[a-z0-9._+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email) ? email : undefined;
}

export function feedbackMailto(recipient: string, subject: string, message: string) {
  const address = encodeURIComponent(recipient).replace('%40', '@');
  const body = message.replace(/\r\n|\r|\n/g, '\r\n').replace(/[\uD800-\uDFFF]/gu, '\uFFFD');
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
