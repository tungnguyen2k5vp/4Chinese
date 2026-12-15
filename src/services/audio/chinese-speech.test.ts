import * as Speech from 'expo-speech';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resetChineseVoiceCache, speakChinese, stopChineseSpeech } from './chinese-speech';

vi.mock('expo-speech', () => ({
  getAvailableVoicesAsync: vi.fn(), stop: vi.fn(), speak: vi.fn(),
}));

const voice = {
  language: 'zh-CN', identifier: 'cmn-cn-local', name: 'Mandarin', quality: 'Default',
} as Speech.Voice;

beforeEach(async () => {
  vi.resetAllMocks();
  resetChineseVoiceCache();
  await stopChineseSpeech();
  vi.mocked(Speech.getAvailableVoicesAsync).mockResolvedValue([voice]);
});

describe('Chinese speech playback recovery', () => {
  it('uses an installed Mandarin voice and bounds the speaking rate', async () => {
    expect(await speakChinese(' 散步 ', { rate: 2 })).toEqual({ ok: true, voice: voice.identifier });
    expect(Speech.speak).toHaveBeenCalledWith('散步', expect.objectContaining({
      language: 'zh-CN', voice: voice.identifier, rate: 1.25, volume: 1,
    }));
  });

  it('rediscovers voices after a missing pack is installed without restarting the app', async () => {
    vi.mocked(Speech.getAvailableVoicesAsync).mockResolvedValueOnce([]);
    expect(await speakChinese('散步')).toEqual({ ok: false, reason: 'missing-mandarin-voice' });
    expect(Speech.speak).not.toHaveBeenCalled();
    expect(await speakChinese('散步')).toEqual({ ok: true, voice: voice.identifier });
    expect(Speech.getAvailableVoicesAsync).toHaveBeenCalledTimes(2);
  });

  it('recovers from temporary voice discovery errors', async () => {
    vi.mocked(Speech.getAvailableVoicesAsync).mockRejectedValueOnce(new Error('TTS unavailable'));
    expect(await speakChinese('散步')).toEqual({ ok: false, reason: 'missing-mandarin-voice' });
    expect((await speakChinese('散步')).ok).toBe(true);
  });

  it('reports asynchronous native playback failures and refreshes voices on retry', async () => {
    const onError = vi.fn();
    await speakChinese('散步', { onError });
    const failure = new Error('Voice data unavailable');
    const options = vi.mocked(Speech.speak).mock.calls[0]![1]!;
    options.onError?.(failure);
    expect(onError).toHaveBeenCalledWith(failure);
    await speakChinese('散步');
    expect(Speech.getAvailableVoicesAsync).toHaveBeenCalledTimes(2);
  });

  it('ignores stale start/error callbacks after stopping playback', async () => {
    const onStart = vi.fn(), onError = vi.fn();
    await speakChinese('散步', { onStart, onError });
    const options = vi.mocked(Speech.speak).mock.calls[0]![1]!;
    await stopChineseSpeech();
    options.onStart?.();
    options.onError?.(new Error('Late engine error'));
    expect(onStart).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('plays only the newest request when voice discovery is still pending', async () => {
    let resolve!: (voices: Speech.Voice[]) => void;
    vi.mocked(Speech.getAvailableVoicesAsync).mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const first = speakChinese('散步');
    await vi.waitFor(() => expect(Speech.getAvailableVoicesAsync).toHaveBeenCalledTimes(1));
    const second = speakChinese('学习');
    resolve([voice]);
    expect(await first).toEqual({ ok: false, reason: 'cancelled' });
    expect((await second).ok).toBe(true);
    expect(Speech.speak).toHaveBeenCalledTimes(1);
    expect(Speech.speak).toHaveBeenCalledWith('学习', expect.any(Object));
  });
});
