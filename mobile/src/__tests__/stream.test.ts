// Set mock mode BEFORE any imports
process.env.EXPO_PUBLIC_USE_MOCKS = 'true';

import { streamAsk } from '../api/streaming';

describe('streamAsk (mock mode)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('delivers tokens in order and calls onDone with citations', async () => {
    const tokens: string[] = [];
    let doneCitations: unknown[] = [];
    let doneCount = 0;

    streamAsk({
      message: 'summarize',
      onToken: (t) => tokens.push(t),
      onDone: (c) => { doneCitations = c; doneCount++; },
      onError: jest.fn(),
    });

    // Run all timers to completion
    await jest.runAllTimersAsync();

    expect(tokens.length).toBeGreaterThan(5);
    const assembled = tokens.join('');
    expect(assembled.toLowerCase()).toContain('international affairs');
    expect(doneCount).toBe(1);
    expect(doneCitations).toHaveLength(1);
  });

  it('abort stops token delivery', () => {
    const tokens: string[] = [];
    const onDone = jest.fn();

    const handle = streamAsk({
      message: 'compare outlets',
      onToken: (t) => tokens.push(t),
      onDone,
      onError: jest.fn(),
    });

    // Deliver some tokens
    jest.advanceTimersByTime(250);
    const countAfterSome = tokens.length;
    expect(countAfterSome).toBeGreaterThan(0);

    // Abort
    handle.abort();

    // More time — no new tokens
    jest.advanceTimersByTime(5000);
    expect(tokens.length).toBe(countAfterSome);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('uses verify response when message contains "verify"', async () => {
    const tokens: string[] = [];

    streamAsk({
      message: 'verify claim about something',
      onToken: (t) => tokens.push(t),
      onDone: jest.fn(),
      onError: jest.fn(),
    });

    await jest.runAllTimersAsync();
    const assembled = tokens.join('');
    expect(assembled.toUpperCase()).toContain('VERIFIED');
  });
});
