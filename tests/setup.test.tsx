import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';
import type { ComponentProps } from 'react';
import { AccessibilityInfo } from 'react-native';

import Setup from '../src/features/setup';

function SetupForm(props: Pick<ComponentProps<typeof Setup>, 'busy' | 'onStart'>) {
  const [review, onReview] = useState(false);
  return <Setup {...props} review={review} onReview={onReview} />;
}

it('blocks fractional amounts, duplicate denominations, too many gifts and incomplete turns', async () => {
  const start = jest.fn();
  await render(<SetupForm onStart={start} busy={false} />);
  const amount = screen.getByLabelText('Amount in pesos, row 1');
  const review = () => screen.getByRole('button', { name: 'Review gift pool' });
  await fireEvent.changeText(amount, '50.5');
  expect(review()).toBeDisabled();
  await fireEvent.changeText(amount, '100');
  expect(screen.getByText('Combine gifts with the same amount into one row.')).toBeOnTheScreen();
  expect(review()).toBeDisabled();
  await fireEvent.changeText(amount, '50');
  await fireEvent.changeText(screen.getByLabelText('Quantity, row 1'), '1000');
  expect(review()).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Quantity, row 1'), '8');
  await fireEvent.changeText(screen.getByLabelText('Spins per participant'), '21');
  expect(review()).toBeDisabled();
  expect(start).not.toHaveBeenCalled();
});

it('reviews the edited inventory and starts with exactly the displayed configuration', async () => {
  const start = jest.fn();
  await render(<SetupForm onStart={start} busy={false} />);
  await fireEvent.press(screen.getByLabelText('Remove denomination, row 5'));
  await fireEvent.press(screen.getByRole('button', { name: 'Add denomination' }));
  await fireEvent.changeText(screen.getByLabelText('Amount in pesos, row 5'), '20');
  await fireEvent.changeText(screen.getByLabelText('Spins per participant'), '3');
  await fireEvent.press(screen.getByRole('button', { name: 'Review gift pool' }));
  expect(screen.getByText('₱2,620')).toBeOnTheScreen();
  expect(screen.getByText('8 in 20')).toBeOnTheScreen();
  expect(screen.getByText('6 full turns')).toBeOnTheScreen();
  expect(screen.getByText('2 gifts stay undistributed after the last full turn.')).toBeOnTheScreen();
  expect(start).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit gift pool' }));
  expect(screen.getByLabelText('Amount in pesos, row 5')).toHaveDisplayValue('20');
  await fireEvent.press(screen.getByRole('button', { name: 'Review gift pool' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Start session' }));
  expect(start).toHaveBeenCalledWith([
    { amountCentavos: 5000, quantity: 8 }, { amountCentavos: 10000, quantity: 6 },
    { amountCentavos: 20000, quantity: 3 }, { amountCentavos: 50000, quantity: 2 },
    { amountCentavos: 2000, quantity: 1 },
  ], 3);
});

it('focuses the review heading and returns focus to the setup heading when editing', async () => {
  const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
  try {
    await render(<SetupForm onStart={jest.fn()} busy={false} />);
    expect(focus).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Review gift pool' }));
    const review = screen.getByRole('header', { name: 'Review your gift pool' });
    await waitFor(() => expect(focus).toHaveBeenLastCalledWith(expect.objectContaining({ props: review.props }), 'focus'));
    await fireEvent.press(screen.getByRole('button', { name: 'Edit gift pool' }));
    const setup = screen.getByRole('header', { name: 'Set up your gift pool' });
    await waitFor(() => expect(focus).toHaveBeenCalledTimes(2));
    expect(focus).toHaveBeenLastCalledWith(expect.objectContaining({ props: setup.props }), 'focus');
  } finally {
    focus.mockRestore();
  }
});

it('only shows validated inventory totals and updates them before review', async () => {
  await render(<SetupForm onStart={jest.fn()} busy={false} />);
  expect(screen.getByText('20')).toBeOnTheScreen();
  expect(screen.getByText('₱3,600')).toBeOnTheScreen();
  const amount = screen.getByLabelText('Amount in pesos, row 1');
  await fireEvent.changeText(amount, '100');
  expect(screen.queryByText('₱3,600')).toBeNull();
  await fireEvent.changeText(amount, '25');
  expect(screen.getByText('20')).toBeOnTheScreen();
  expect(screen.getByText('₱3,400')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Spins per participant'), '21');
  expect(screen.getByText('₱3,400')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Review gift pool' })).toBeDisabled();
});
