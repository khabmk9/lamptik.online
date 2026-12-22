/**
 * Minimal 16-bit PCM WAV encoder. Used by the browser audio extractor so an
 * owned video's audio can be saved without a server or an MP3 licence/WASM
 * dependency. Pure and synchronous, so the regression check can exercise it.
 */
export function encodeWav(channels: readonly Float32Array[], sampleRate: number): ArrayBuffer {
  if (channels.length === 0) throw new Error("No audio channels to encode.");
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) throw new Error("Invalid sample rate.");
  const frameCount = channels[0].length;
  if (frameCount === 0) throw new Error("The decoded audio is empty.");
  if (channels.length > 2) throw new Error("Only mono and stereo audio are supported.");
  for (const channel of channels) {
    if (channel.length !== frameCount) throw new Error("Audio channels have different lengths.");
  }

  const channelCount = channels.length;
  const bytesPerSample = 2;
  const blockAlign = channelCount * bytesPerSample;
  const dataSize = frameCount * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeText = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) view.setUint8(offset + index, text.charCodeAt(index));
  };

  writeText(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channelCount, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let frame = 0; frame < frameCount; frame += 1) {
    for (let channel = 0; channel < channelCount; channel += 1) {
      const sample = Math.max(-1, Math.min(1, channels[channel][frame] ?? 0));
      const pcm = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff);
      view.setInt16(offset, pcm, true);
      offset += bytesPerSample;
    }
  }
  return buffer;
}
