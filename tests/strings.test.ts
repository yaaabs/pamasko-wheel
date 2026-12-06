import { fullTurns, gifts, spins, translate } from '../src/ui/strings';

it('applies English display overrides and interpolates values through the existing keys', () => {
  const t = translate('en');

  expect(t('Continue')).toBe('Continue');
  expect(t('Spin for the next gift')).toBe('Spin for the next gift');
  expect(t('Session gift count must be an integer between 1 and {max}.', { max: 1000 })).toBe('Enter a total of 1 to 1000 gifts.');
  expect(t('Your pamasko! {amount}', { amount: '₱100' })).toBe('Your pamasko! ₱100');
});

it('keeps the amount in Filipino reveal and wheel eligibility actions', () => {
  const t = translate('fil');
  const values = { amount: '₱1,000' };

  expect(t('Your pamasko! {amount}', values)).toBe('Ang pamasko mo! ₱1,000');
  expect(t('Continue')).toBe('Magpatuloy');
  expect(t('Spin for the next gift')).toBe('Paikutin para sa susunod na regalo');
  expect(t('Keep on wheel')).toBe('Isama pa rin sa wheel');
  expect(t('Remove prize of {amount} from wheel', values)).toBe('Alisin ang premyong ₱1,000 sa wheel');
});

it.each([
  ['en', 0, '0 gifts', '0 spins', '0 full turns'],
  ['en', 1, '1 gift', '1 spin', '1 full turn'],
  ['en', 1000, '1000 gifts', '1000 spins', '1000 full turns'],
  ['fil', 0, '0 regalo', '0 spin', '0 buong turno'],
  ['fil', 1, '1 regalo', '1 spin', '1 buong turno'],
  ['fil', 1000, '1000 regalo', '1000 spin', '1000 buong turno'],
] as const)('translates %s gift, spin and full-turn counts for %i', (language, count, gift, spin, turn) => {
  const t = translate(language);

  expect(gifts(t, count)).toBe(gift);
  expect(spins(t, count)).toBe(spin);
  expect(fullTurns(t, count)).toBe(turn);
});
