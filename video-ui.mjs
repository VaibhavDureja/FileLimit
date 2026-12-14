import { compressVideo, openVideo } from './video-engine.mjs';

const byId = id => document.getElementById(id);
const input = byId('video-input');
const form = byId('video-form');
const options = byId('video-options');
const preview = byId('video-preview');
const details = byId('video-details');
const status = byId('video-status');
const progress = byId('video-progress');
const result = byId('video-result');
const cancel = byId('cancel-video');
let source;
let inputURL;
let outputURL;
let controller;

const size = bytes => bytes >= 1_000_000
  ? (bytes / 1_000_000).toFixed(2) + ' MB'
  : (bytes / 1000).toFixed(1) + ' KB';

function clearResult() {
  result.replaceChildren();
  if (outputURL) URL.revokeObjectURL(outputURL);
  outputURL = null;
}

function showResult(output) {
  outputURL = URL.createObjectURL(output.blob);
  const heading = document.createElement('h3');
  heading.textContent = 'Ready to download';
  const stats = document.createElement('p');
  stats.textContent = size(source.file.size) + ' → ' + size(output.blob.size) + ' · ' + output.width + ' × ' + output.height + ' px';
  const verified = document.createElement('small');
  verified.textContent = output.blob.size.toLocaleString() + ' bytes · within your limit';
  const link = document.createElement('a');
  link.className = 'download';
  link.href = outputURL;
  link.download = (source.file.name.replace(/\.[^.]*$/, '') || 'video') + '-filelimit.' + output.format;
  link.textContent = 'Download ' + (output.format === 'webm' ? 'WebM' : 'MP4');
  const playback = document.createElement('video');
  playback.controls = true;
  playback.playsInline = true;
  playback.preload = 'metadata';
  playback.src = outputURL;
  playback.setAttribute('aria-label', 'Compressed video preview');
  result.append(heading, stats, verified, playback, link);
}

input.addEventListener('change', async () => {
  if (controller) return;
  clearResult();
  source?.input.dispose();
  source = null;
  if (inputURL) URL.revokeObjectURL(inputURL);
  inputURL = null;
  preview.removeAttribute('src');
  preview.load();
  preview.hidden = true;
  options.disabled = true;
  details.textContent = 'Choose a video to see its size and duration.';
  status.textContent = '';
  const file = input.files[0];
  if (!file) return;
  input.disabled = true;
  status.textContent = 'Reading video details…';
  try {
    source = { ...await openVideo(file), file };
    inputURL = URL.createObjectURL(file);
    preview.src = inputURL;
    preview.hidden = false;
    byId('trim-start').value = '0';
    byId('trim-end').value = String(Math.floor(source.duration * 1000) / 1000);
    byId('keep-audio').checked = Boolean(source.audio);
    byId('keep-audio').disabled = !source.audio;
    details.textContent = file.name + ' · ' + size(file.size) + ' · ' + source.duration.toFixed(2) + 's · ' + source.width + ' × ' + source.height + ' px';
    options.disabled = false;
    status.textContent = '';
  } catch (error) {
    status.textContent = error.message || 'This video could not be opened.';
  } finally {
    input.disabled = false;
    input.value = '';
  }
});

preview.addEventListener('error', () => {
  if (source) {
    preview.hidden = true;
    details.textContent += ' · Source preview unavailable in this browser.';
  }
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!source || controller) return;
  const values = new FormData(form);
  const settings = {
    start: Number(values.get('start')), end: Number(values.get('end')),
    target: Math.round(Number(values.get('target')) * 1_000_000),
    maxEdge: Number(values.get('edge')), format: values.get('format'),
    keepAudio: values.has('audio'),
  };
  clearResult();
  preview.pause();
  controller = new AbortController();
  input.disabled = true;
  options.disabled = true;
  cancel.hidden = false;
  cancel.disabled = false;
  progress.hidden = false;
  progress.value = 0;
  status.textContent = 'Preparing video…';
  try {
    const output = await compressVideo(source, settings, controller.signal, (fraction, attempt) => {
      if (controller.signal.aborted) return;
      const percent = Math.floor(fraction * 100);
      progress.value = percent;
      const next = attempt === 1 ? 'Encoding · ' + percent + '%' : 'Retry ' + (attempt - 1) + ' with a smaller output · ' + percent + '%';
      if (percent % 10 === 0 || fraction === 0) status.textContent = next;
    });
    showResult(output);
    status.textContent = 'The encoded video meets your size limit.';
  } catch (error) {
    status.textContent = controller.signal.aborted ? 'Compression cancelled.' : error.message || 'Could not compress the video.';
  } finally {
    controller = null;
    input.disabled = false;
    options.disabled = false;
    cancel.hidden = true;
    progress.hidden = true;
  }
});

cancel.addEventListener('click', () => {
  controller?.abort();
  cancel.disabled = true;
  status.textContent = 'Cancelling…';
});
