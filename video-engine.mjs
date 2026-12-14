import {
  BlobSource, BufferTarget, Conversion, Input, MP4, Mp4OutputFormat, Output,
  QTFF, WEBM, WebMOutputFormat, canEncodeAudio, canEncodeVideo,
} from 'mediabunny';

export function videoDimensions(width, height, maxEdge) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(2, 2 * Math.floor(width * scale / 2)),
    height: Math.max(2, 2 * Math.floor(height * scale / 2)),
  };
}

export function videoBudget(target, seconds, keepAudio) {
  const total = Math.floor((target * 0.92 - 4000) * 8 / seconds);
  const audio = keepAudio ? Math.min(96_000, Math.max(16_000, Math.floor(total * 0.19))) : 0;
  const video = Math.min(14_000_000, total - audio);
  if (video < 35_000) throw new Error('That limit is too small for this length. Trim the clip or raise the limit.');
  return { video, audio };
}

export async function openVideo(file) {
  if (!file.size || file.size > 200_000_000) throw new Error('Choose a video file up to 200 MB.');
  const input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF, WEBM] });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video || !await video.canDecode()) throw new Error('This browser cannot decode the video track.');
    const audio = await input.getPrimaryAudioTrack();
    const [width, height, first, end] = await Promise.all([
      video.getDisplayWidth(), video.getDisplayHeight(), video.getFirstTimestamp(), video.computeDuration(),
    ]);
    const duration = end - first;
    if (![width, height, duration].every(value => Number.isFinite(value) && value > 0)) {
      throw new Error('The file did not contain playable video.');
    }
    if (duration > 600) throw new Error('Choose a video that is 10 minutes or shorter.');
    if (width * height > 17_000_000) throw new Error('Choose a video below 17 megapixels per frame.');
    return { input, video, audio, width, height, first, duration };
  } catch (error) {
    input.dispose();
    throw error;
  }
}

const formats = {
  mp4: { video: 'avc', audio: 'aac', create: () => new Mp4OutputFormat({ fastStart: 'in-memory' }) },
  webm: { video: 'vp9', audio: 'opus', create: () => new WebMOutputFormat() },
};

async function chooseFormat(request, dimensions, rates) {
  const candidates = request === 'auto' ? ['mp4', 'webm'] : [request];
  for (const name of candidates) {
    const codec = formats[name];
    if (await canEncodeVideo(codec.video, { ...dimensions, bitrate: rates.video }) &&
        (!rates.audio || await canEncodeAudio(codec.audio, { bitrate: rates.audio, sampleRate: 48000, numberOfChannels: 2 }))) {
      return { name, ...codec };
    }
  }
  throw new Error('This browser cannot encode the selected format. Try Automatic or another browser that supports WebCodecs.');
}

export async function compressVideo(file, options, signal, report) {
  const { start, end, target, maxEdge, format } = options;
  if (![start, end, target].every(Number.isFinite) || start < 0 || end - start < 0.1 ||
      end > file.duration + 0.001 || target < 100_000 || target > 100_000_000 ||
      ![640, 854, 1280, 1920].includes(maxEdge) || !['auto', 'mp4', 'webm'].includes(format)) {
    throw new Error('Check the size and trim times. Keep at least 0.1 seconds within the source video.');
  }
  const keepAudio = Boolean(options.keepAudio && file.audio);
  if (keepAudio && !await file.audio.canDecode()) {
    throw new Error('This browser cannot decode the source audio. Try another browser or turn off Keep audio.');
  }
  const rates = videoBudget(target, end - start, keepAudio);
  let dimensions = videoDimensions(file.width, file.height, maxEdge);
  const codec = await chooseFormat(format, dimensions, rates);
  for (let attempt = 1; attempt <= 3; attempt++) {
    signal.throwIfAborted();
    report(0, attempt);
    const targetBuffer = new BufferTarget();
    const output = new Output({ format: codec.create(), target: targetBuffer });
    const conversion = await Conversion.init({
      input: file.input, output, tracks: 'primary', tags: {}, showWarnings: false,
      trim: { start: file.first + start, end: file.first + Math.min(end, file.duration) },
      video: { ...dimensions, fit: 'contain', codec: codec.video, bitrate: rates.video, forceTranscode: true, allowTransformationMetadata: false },
      audio: keepAudio
        ? { codec: codec.audio, sampleRate: 48000, numberOfChannels: 2, bitrate: rates.audio, forceTranscode: true }
        : { discard: true },
    });
    if (!conversion.isValid ||
        !conversion.utilizedTracks.some(track => track.id === file.video.id) ||
        (keepAudio && !conversion.utilizedTracks.some(track => track.id === file.audio.id))) {
      throw new Error('The browser could not keep the required tracks in this format. Try a smaller resolution or another format.');
    }
    signal.throwIfAborted();
    const cancel = () => { void conversion.cancel().catch(() => {}); };
    signal.addEventListener('abort', cancel, { once: true });
    try {
      conversion.onProgress = fraction => report(Math.min(0.99, fraction), attempt);
      await conversion.execute();
    } finally {
      signal.removeEventListener('abort', cancel);
    }
    signal.throwIfAborted();
    const bytes = targetBuffer.buffer;
    if (!bytes?.byteLength) throw new Error('Encoding produced no video.');
    if (bytes.byteLength <= target) {
      return { blob: new Blob([bytes], { type: 'video/' + codec.name }), format: codec.name, ...dimensions };
    }
    if (attempt === 3) break;
    rates.video = Math.max(25_000, Math.floor(rates.video * Math.min(0.78, target / bytes.byteLength * 0.88)));
    dimensions = videoDimensions(file.width, file.height, Math.max(160, Math.floor(Math.max(dimensions.width, dimensions.height) * 0.74)));
  }
  throw new Error('The encoded video still exceeded your limit. Try a shorter clip, a smaller resolution or a higher limit.');
}
