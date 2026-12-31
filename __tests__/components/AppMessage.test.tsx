import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { Button } from 'react-native-paper';

import { AppMessage } from '@/components/AppMessage';
import { FieldMessage } from '@/components/FieldMessage';
import { addMessage, useMessages, type ShownMessage } from '@/components/MessageProvider';
import { palette } from '@/theme/tokens';

import { renderWithProviders } from '../testUtils';

const c = palette.light;

function Shower({ messages }: { messages: ShownMessage[] }) {
  const { show } = useMessages();
  return (
    <>
      {messages.map((m, i) => (
        <Button key={i} testID={`show-${i}`} onPress={() => show(m)}>
          go
        </Button>
      ))}
    </>
  );
}

describe('AppMessage', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each([
    ['success', c.ok, c.okBackground, 'Success:', 'status'],
    ['warning', c.warn, c.warnBackground, 'Warning:', 'alert'],
    ['error', c.bad, c.badBackground, 'Error:', 'alert'],
    ['info', c.info, c.infoBackground, 'Information:', 'status'],
  ] as const)(
    '%s has its colour, icon label and role',
    async (type, border, background, label, role) => {
      await renderWithProviders(<AppMessage type={type} text="Hello" />);
      const box = screen.getByTestId(`message-${type}`);
      expect(StyleSheet.flatten(box.props.style)).toMatchObject({
        borderColor: border,
        backgroundColor: background,
      });
      expect(box.props.role).toBe(role);
      expect(screen.getByLabelText(label)).toBeOnTheScreen();
      expect(screen.getByText('Hello')).toBeOnTheScreen();
    },
  );

  it('closes a success after 4 seconds, not before', async () => {
    const onClose = jest.fn();
    await renderWithProviders(<AppMessage type="success" text="Saved" onClose={onClose} />);
    await act(async () => jest.advanceTimersByTime(3900));
    expect(screen.getByText('Saved')).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTime(200));
    expect(screen.queryByText('Saved')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each(['warning', 'error', 'info'] as const)('keeps %s until it is closed', async (type) => {
    await renderWithProviders(<AppMessage type={type} text="Stay" />);
    await act(async () => jest.advanceTimersByTime(60000));
    expect(screen.getByText('Stay')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Close message'));
    expect(screen.queryByText('Stay')).toBeNull();
  });

  it('shows the same error again after it was cleared', async () => {
    const view = await renderWithProviders(<Toggle />);
    await fireEvent.press(screen.getByLabelText('Close message'));
    expect(screen.queryByText('Failed')).toBeNull();
    await fireEvent.press(screen.getByTestId('toggle'));
    await fireEvent.press(screen.getByTestId('toggle'));
    expect(screen.getByText('Failed')).toBeOnTheScreen();
    await view.unmount();
  });

  it('shows nothing without text and no close button when it is part of the screen', async () => {
    await renderWithProviders(
      <>
        <AppMessage type="error" text={null} />
        <AppMessage type="info" text="Notice" closable={false} />
      </>,
    );
    expect(screen.queryByTestId('message-error')).toBeNull();
    expect(screen.queryByLabelText('Close message')).toBeNull();
  });
});

function Toggle() {
  const [on, setOn] = useState(true);
  return (
    <>
      <AppMessage type="error" text={on ? 'Failed' : null} />
      <Button testID="toggle" onPress={() => setOn(!on)}>
        t
      </Button>
    </>
  );
}

describe('FieldMessage', () => {
  it('shows the error with a labelled icon instead of the hint', async () => {
    await renderWithProviders(<FieldMessage error="Enter a name" hint="Up to 100" testID="e" />);
    expect(within(screen.getByTestId('e')).getByText('Enter a name')).toBeOnTheScreen();
    expect(screen.getByLabelText('Error:')).toBeOnTheScreen();
    expect(screen.queryByText('Up to 100')).toBeNull();
  });
});

describe('messages from actions', () => {
  it('stacks types, replaces an older success and never repeats a text', () => {
    let list = addMessage([], { type: 'error', text: 'E' }, 1);
    list = addMessage(list, { type: 'success', text: 'S1' }, 2);
    list = addMessage(list, { type: 'success', text: 'S2' }, 3);
    list = addMessage(list, { type: 'error', text: 'E' }, 4);
    list = addMessage(list, { type: 'warning', text: 'W' }, 5);
    expect(list.map((m) => m.text)).toEqual(['S2', 'E', 'W']);
  });

  it('shows a message through useMessages and closes it', async () => {
    await renderWithProviders(<Shower messages={[{ type: 'warning', text: 'Careful' }]} />);
    await fireEvent.press(screen.getByTestId('show-0'));
    expect(within(screen.getByTestId('message-warning')).getByText('Careful')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Close message'));
    expect(screen.queryByText('Careful')).toBeNull();
  });
});
