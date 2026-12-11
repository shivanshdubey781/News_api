jest.mock('react-native-sse', () => jest.fn().mockImplementation(() => ({
  addEventListener: jest.fn(), close: jest.fn(), open: jest.fn(),
})));

import EventSource from 'react-native-sse';
import { streamAsk } from '../api/streaming';

describe('live AI stream', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_USE_MOCKS = 'false';
    jest.clearAllMocks();
  });

  it('opens once, disables reconnects, and passes article context', () => {
    const article = { id: 'live', headline: 'News', summary: 'Facts', url: 'https://example.com/news' } as any;
    const onToken = jest.fn();
    const onDone = jest.fn();
    const handle = streamAsk({ article, message: 'Summarize', onToken, onDone, onError: jest.fn() });
    const ctor = EventSource as unknown as jest.Mock;
    const source = ctor.mock.results[0].value;
    const options = ctor.mock.calls[0][1];
    expect(options.pollingInterval).toBe(0);
    expect(JSON.parse(options.body).article.summary).toBe('Facts');
    expect(source.open).not.toHaveBeenCalled();
    const message = source.addEventListener.mock.calls.find(([name]: string[]) => name === 'message')[1];
    message({ data: JSON.stringify({ token: 'Hello' }) });
    message({ data: JSON.stringify({ done: true, citations: [{ url: article.url, outlet: 'Outlet' }] }) });
    message({ data: JSON.stringify({ token: 'Repeated' }) });
    expect(onToken.mock.calls).toEqual([['Hello']]);
    expect(onDone).toHaveBeenCalledWith([expect.objectContaining({ source: 'Outlet' })], undefined);
    handle.abort();
  });

  it('reports live failures without generating canned news', () => {
    const onToken = jest.fn();
    const onError = jest.fn();
    streamAsk({ message: 'News', onToken, onDone: jest.fn(), onError });
    const source = (EventSource as unknown as jest.Mock).mock.results[0].value;
    const error = source.addEventListener.mock.calls.find(([name]: string[]) => name === 'error')[1];
    error(); error();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onToken).not.toHaveBeenCalled();
  });
});
