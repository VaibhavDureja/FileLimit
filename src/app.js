import { PDFDocument, StandardFonts } from 'pdf-lib';
import { canEncodeText, createPages, exportDocument, movePage, normalizeRotation, sampleDocument } from './document.js';
import { drawMarks, loadPdf, pageViewport, sizeCanvas } from './render.js';
import { icon } from './icons.js';
import './styles.css';

const byId = id => document.getElementById(id);
const input = byId('input');
const list = byId('page-list');
const stage = byId('stage');
const preview = byId('preview');
const sheet = byId('sheet');
const markCanvas = byId('mark-canvas');
const dialog = byId('text-dialog');
const status = byId('status');
const sources = new Map();
const thumbnails = new Map();
const controls = Array.from(document.querySelectorAll('button[data-action]'));
const limit = 50 * 1024 * 1024;
const totalLimit = 150 * 1024 * 1024;
let sequence = 0;
let current = { pages: [], selected: null };
let past = [];
let future = [];
let viewport;
let displayedId;
let renderTask;
let renderVersion = 0;
let zoom = 1;
let tool = null;
let gesture = null;
let dragDepth = 0;
let draggedPage = null;
let busy = false;
let messageTimer;
let validationFont;
const nextId = () => String(++sequence);
const selectedPage = () => current.pages.find(page => page.id === current.selected);

for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);

function notify(message, error = false) {
  clearTimeout(messageTimer);
  status.textContent = message;
  status.dataset.kind = error ? 'error' : 'notice';
  status.hidden = false;
  messageTimer = setTimeout(() => { status.hidden = true; }, error ? 9500 : 4000);
}

function setBusy(value) {
  busy = value;
  updateControls();
}

function updateControls() {
  const index = current.pages.findIndex(page => page.id === current.selected);
  const count = current.pages.length;
  const selected = count > 0 && index >= 0;
  const off = {
    undo: !past.length, redo: !future.length, previous: index < 1, next: !selected || index === count - 1,
    'move-up': index < 1, 'move-down': !selected || index === count - 1, remove: !selected,
    export: !selected, extract: !selected, text: !selected, highlight: !selected, rotate: !selected,
    duplicate: !selected || count >= 180, 'zoom-out': !selected || zoom <= 0.6,
    'zoom-in': !selected || zoom >= 2.4, 'zoom-fit': !selected,
  };
  for (const button of controls) {
    if (button.dataset.action !== 'close-dialog') button.disabled = busy || Boolean(off[button.dataset.action]);
  }
  byId('current-page').textContent = selected ? `${index + 1} / ${count}` : 'No PDF open';
  byId('page-count').textContent = `${count} ${count === 1 ? 'page' : 'pages'}`;
  byId('tool-caption').textContent = selected ? `Page ${index + 1} selected` : 'Open a PDF to get started';
  const zoomLabel = document.querySelector('[data-action="zoom-fit"]');
  zoomLabel.textContent = zoom === 1 ? 'Fit' : `${Math.round(zoom * 100)}%`;
  byId('page-tip').hidden = count < 2;
  document.querySelector('[data-action="highlight"]').setAttribute('aria-pressed', String(tool?.type === 'highlight'));
}

function commit(pages, selected = current.selected) {
  past.push(current);
  if (past.length > 50) past.shift();
  future = [];
  show({ pages, selected });
}

function show(next) {
  current = next;
  stopTool();
  updateControls();
  renderList();
  renderMarkList();
  void renderPage();
}

function select(id) {
  if (id === current.selected) return;
  show({ ...current, selected: id });
  list.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function changePage(updater) {
  commit(current.pages.map(page => page.id === current.selected ? updater(page) : page));
}

function stopTool() {
  tool = null;
  gesture = null;
  byId('tool-hint').hidden = true;
  sheet.classList.remove('marking');
}

function arm(next, text) {
  tool = next;
  byId('hint-copy').textContent = text;
  byId('tool-hint').hidden = false;
  sheet.classList.add('marking');
  sheet.focus({ preventScroll: true });
  updateControls();
}

const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    observer.unobserve(entry.target);
    const page = current.pages.find(item => item.id === entry.target.dataset.page);
    if (!page) continue;
    void thumbnail(page).then(image => {
      if (!entry.target.isConnected) return;
      const target = entry.target;
      const scale = Math.min(target.width / image.width, target.height / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      target.getContext('2d').drawImage(image, (target.width - width) / 2, (target.height - height) / 2, width, height);
    }).catch(() => {});
  }
}, { root: list, rootMargin: '60px' });

function thumbnail(page) {
  const key = `${page.sourceId}:${page.index}:${page.rotation}`;
  if (!thumbnails.has(key)) {
    const task = (async () => {
      const pdfPage = await sources.get(page.sourceId).pdf.getPage(page.index + 1);
      const dimensions = pageViewport(pdfPage, page);
      const view = pageViewport(pdfPage, page, Math.min(100 / dimensions.width, 128 / dimensions.height));
      const canvas = document.createElement('canvas');
      sizeCanvas(canvas, view);
      await pdfPage.render({ canvas, viewport: view }).promise;
      return canvas;
    })();
    thumbnails.set(key, task);
    task.catch(() => thumbnails.delete(key));
    if (thumbnails.size > 240) thumbnails.delete(thumbnails.keys().next().value);
  }
  return thumbnails.get(key);
}

function renderList() {
  observer.disconnect();
  const entries = current.pages.map((page, index) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'page-item';
    button.draggable = true;
    button.dataset.id = page.id;
    button.dataset.action = 'select';
    button.setAttribute('aria-label', `Page ${index + 1}, ${sources.get(page.sourceId).name}`);
    if (page.id === current.selected) button.setAttribute('aria-current', 'page');
    const canvas = document.createElement('canvas');
    canvas.width = 90;
    canvas.height = 112;
    canvas.dataset.page = page.id;
    canvas.setAttribute('aria-hidden', 'true');
    const caption = document.createElement('span');
    caption.className = 'page-label';
    caption.innerHTML = `<strong>Page ${index + 1}</strong><small></small>`;
    caption.querySelector('small').textContent = sources.get(page.sourceId).name;
    button.append(canvas, caption);
    const grip = document.createElement('span');
    grip.className = 'grip';
    grip.innerHTML = icon('grip');
    button.append(grip);
    item.append(button);
    return item;
  });
  list.replaceChildren(...entries);
  for (const canvas of list.querySelectorAll('canvas')) observer.observe(canvas);
}

function renderMarkList() {
  const marks = byId('marks');
  const entries = (selectedPage()?.marks || []).map((mark, index) => {
    const row = document.createElement('div');
    row.className = 'mark-row';
    const label = document.createElement('span');
    label.textContent = mark.type === 'text' ? mark.text : 'Highlight area';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'square';
    remove.dataset.action = 'delete-mark';
    remove.dataset.index = index;
    remove.setAttribute('aria-label', `Remove ${mark.type === 'text' ? mark.text : 'highlight'}`);
    remove.innerHTML = icon('close');
    row.append(label, remove);
    return row;
  });
  marks.replaceChildren(...entries);
  marks.hidden = !entries.length;
}

async function renderPage() {
  const version = ++renderVersion;
  renderTask?.cancel();
  const page = selectedPage();
  viewport = null;
  displayedId = null;
  preview.hidden = !page;
  byId('welcome').hidden = Boolean(page);
  byId('active-file').textContent = page ? sources.get(page.sourceId).name : 'No document selected';
  byId('page-size').textContent = '';
  sheet.setAttribute('aria-busy', String(Boolean(page)));
  if (!page) return;
  try {
    const pdfPage = await sources.get(page.sourceId).pdf.getPage(page.index + 1);
    if (version !== renderVersion) return;
    const size = pageViewport(pdfPage, page);
    const fit = Math.min(1.08, (stage.clientWidth - 42) / size.width);
    const view = pageViewport(pdfPage, page, Math.max(0.2, fit) * zoom);
    const ratio = Math.min(window.devicePixelRatio || 1, 2, 2600 / Math.max(view.width, view.height));
    const canvas = document.createElement('canvas');
    canvas.id = 'document-canvas';
    canvas.setAttribute('aria-label', 'PDF page');
    sizeCanvas(canvas, view, ratio);
    renderTask = pdfPage.render({
      canvas, viewport: view, transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
    });
    await renderTask.promise;
    if (version !== renderVersion) return;
    sheet.style.width = `${view.width}px`;
    sheet.style.height = `${view.height}px`;
    byId('document-canvas').replaceWith(canvas);
    sizeCanvas(markCanvas, view, ratio);
    viewport = view;
    displayedId = page.id;
    byId('page-size').textContent = `${Math.round(size.width)} × ${Math.round(size.height)} pt`;
    drawMarks(markCanvas, viewport, page.marks);
  } catch (error) {
    if (version === renderVersion && error.name !== 'RenderingCancelledException') {
      const canvas = byId('document-canvas');
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      markCanvas.getContext('2d').clearRect(0, 0, markCanvas.width, markCanvas.height);
      notify('This page could not be previewed. You can still try exporting the document.', true);
    }
  } finally {
    if (version === renderVersion) sheet.setAttribute('aria-busy', 'false');
  }
}

async function importFiles(files) {
  if (busy || !files.length) return;
  setBusy(true);
  const added = [];
  const problems = [];
  let size = Array.from(sources.values()).reduce((sum, source) => sum + source.data.byteLength, 0);
  try {
    for (const file of files) {
      if (file.size > limit || size + file.size > totalLimit) {
        problems.push(`${file.name} exceeds the 50 MB file or 150 MB session limit.`);
        continue;
      }
      let task;
      try {
        const data = new Uint8Array(await file.arrayBuffer());
        task = loadPdf(data);
        const pdf = await task.promise;
        if (current.pages.length + added.length + pdf.numPages > 180) {
          problems.push(`${file.name} would exceed the 180-page limit.`);
          await task.destroy();
          continue;
        }
        const sourceId = nextId();
        sources.set(sourceId, { data, pdf, name: file.name });
        added.push(...createPages(sourceId, pdf.numPages, nextId));
        size += file.size;
      } catch (error) {
        await task?.destroy().catch(() => {});
        const reason = error.name === 'PasswordException'
          ? 'Open an unlocked copy first.'
          : 'This file could not be opened as a PDF.';
        problems.push(`${file.name}. ${reason}`);
      }
    }
    if (added.length) {
      commit([...current.pages, ...added], current.selected || added[0].id);
      notify(`${added.length} ${added.length === 1 ? 'page' : 'pages'} added.`);
    }
    if (problems.length) notify(problems.join(' '), true);
  } finally {
    setBusy(false);
    input.value = '';
  }
}

async function download(pages, suffix) {
  if (busy || !pages.length) return;
  setBusy(true);
  notify('Preparing your PDF…');
  try {
    const bytes = await exportDocument(pages, id => sources.get(id).data);
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const link = document.createElement('a');
    const name = sources.get(pages[0].sourceId).name.replace(/\.pdf$/i, '');
    link.href = url;
    link.download = `${name || 'document'}-${suffix}.pdf`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    notify('Your PDF is ready.');
  } catch (error) {
    const message = /encrypt/i.test(error.message)
      ? 'This document is protected. Open an unlocked copy to export it.'
      : 'This PDF could not be exported. Try fewer pages or an unlocked copy.';
    notify(message, true);
  } finally {
    setBusy(false);
  }
}

function placeText(at) {
  const point = viewport.convertToPdfPoint(...at);
  const next = viewport.convertToPdfPoint(at[0] + 1, at[1]);
  const angle = Math.round(Math.atan2(next[1] - point[1], next[0] - point[0]) * 180 / Math.PI);
  const mark = { ...tool, point, angle };
  changePage(page => ({ ...page, marks: [...page.marks, mark] }));
}

function coordinates(event) {
  const bounds = sheet.getBoundingClientRect();
  return [
    Math.max(0, Math.min(viewport.width, (event.clientX - bounds.left) * viewport.width / bounds.width)),
    Math.max(0, Math.min(viewport.height, (event.clientY - bounds.top) * viewport.height / bounds.height)),
  ];
}

sheet.addEventListener('pointerdown', event => {
  if (!tool || !viewport || displayedId !== current.selected || event.button !== 0) return;
  event.preventDefault();
  const at = coordinates(event);
  if (tool.type === 'text') placeText(at);
  else {
    gesture = { pointerId: event.pointerId, start: at };
    sheet.setPointerCapture(event.pointerId);
  }
});

sheet.addEventListener('pointermove', event => {
  if (!gesture || !viewport || event.pointerId !== gesture.pointerId) return;
  drawMarks(markCanvas, viewport, selectedPage().marks, [gesture.start, coordinates(event)]);
});

function finishGesture(event, cancelled) {
  if (!gesture || !viewport || event.pointerId !== gesture.pointerId) return;
  const start = gesture.start;
  gesture = null;
  const end = coordinates(event);
  if (cancelled || Math.abs(start[0] - end[0]) < 5 || Math.abs(start[1] - end[1]) < 5) {
    drawMarks(markCanvas, viewport, selectedPage().marks);
    return;
  }
  const mark = {
    type: 'highlight', color: '#ffce31', corners: [start, end].map(point => viewport.convertToPdfPoint(...point)),
  };
  changePage(page => ({ ...page, marks: [...page.marks, mark] }));
}

sheet.addEventListener('pointerup', event => finishGesture(event, false));
sheet.addEventListener('pointercancel', event => finishGesture(event, true));
sheet.addEventListener('keydown', event => {
  if (event.key === 'Enter' && tool?.type === 'text' && viewport) {
    event.preventDefault();
    placeText([viewport.width * 0.12, viewport.height * 0.18]);
  }
});

byId('text-form').addEventListener('submit', async event => {
  event.preventDefault();
  const textInput = byId('annotation-text');
  const data = new FormData(event.currentTarget);
  const value = textInput.value.trim();
  const error = byId('form-error');
  if (!validationFont) validationFont = PDFDocument.create().then(pdf => pdf.embedFont(StandardFonts.Helvetica));
  if (!value || !canEncodeText(await validationFont, value)) {
    error.textContent = !value ? 'Enter text to add to the page.' : 'This version supports Latin letters and common punctuation.';
    error.hidden = false;
    textInput.focus();
    return;
  }
  dialog.close();
  arm({
    type: 'text', text: value, font: StandardFonts.Helvetica, size: Number(data.get('size')), color: data.get('color'),
  }, 'Click the page to place your text.');
});

function editHistory(undo) {
  const from = undo ? past : future;
  const to = undo ? future : past;
  if (!from.length) return;
  to.push(current);
  show(from.pop());
}

const actions = {
  open: () => input.click(),
  sample: async () => {
    setBusy(true);
    try {
      const bytes = await sampleDocument();
      setBusy(false);
      await importFiles([new File([bytes], 'Studio project brief.pdf', { type: 'application/pdf' })]);
    } catch {
      setBusy(false);
      notify('The sample could not be opened.', true);
    }
  },
  select: button => select(button.dataset.id),
  previous: () => select(current.pages[current.pages.findIndex(page => page.id === current.selected) - 1].id),
  next: () => select(current.pages[current.pages.findIndex(page => page.id === current.selected) + 1].id),
  'zoom-in': () => adjustZoom(Math.min(2.4, zoom + 0.2)),
  'zoom-out': () => adjustZoom(Math.max(0.6, zoom - 0.2)),
  'zoom-fit': () => adjustZoom(1),
  undo: () => editHistory(true),
  redo: () => editHistory(false),
  rotate: () => changePage(page => ({ ...page, rotation: normalizeRotation(page.rotation + 90) })),
  duplicate: () => {
    const index = current.pages.findIndex(page => page.id === current.selected);
    const copy = { ...current.pages[index], id: nextId() };
    const pages = current.pages.slice();
    pages.splice(index + 1, 0, copy);
    commit(pages, copy.id);
  },
  remove: () => {
    const index = current.pages.findIndex(page => page.id === current.selected);
    const pages = current.pages.filter(page => page.id !== current.selected);
    commit(pages, (pages[index] ?? pages.at(-1))?.id ?? null);
    notify('Page removed. Use Undo to restore it.');
  },
  'move-up': () => move(-1),
  'move-down': () => move(1),
  text: () => {
    byId('form-error').hidden = true;
    byId('annotation-text').value = '';
    dialog.showModal();
    byId('annotation-text').focus();
  },
  highlight: () => arm({ type: 'highlight' }, 'Drag over the area you want to highlight.'),
  'delete-mark': button => changePage(page => ({ ...page, marks: page.marks.filter((_, i) => i !== Number(button.dataset.index)) })),
  'close-dialog': () => dialog.close(),
  'cancel-tool': () => {
    stopTool();
    if (viewport) drawMarks(markCanvas, viewport, selectedPage().marks);
    updateControls();
  },
  export: () => download(current.pages, 'edited'),
  extract: () => download([selectedPage()], `page-${current.pages.findIndex(page => page.id === current.selected) + 1}`),
};

function move(offset) {
  const index = current.pages.findIndex(page => page.id === current.selected);
  const pages = movePage(current.pages, current.selected, index + offset);
  if (pages !== current.pages) commit(pages);
}

function adjustZoom(value) {
  zoom = value;
  updateControls();
  void renderPage();
}

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (button && !button.disabled && !busy) void actions[button.dataset.action]?.(button);
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && tool) actions['cancel-tool']();
  if (busy || dialog.open || event.target.matches('input, textarea, select')) return;
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    editHistory(!event.shiftKey);
  }
});

input.addEventListener('change', () => void importFiles(Array.from(input.files)));
document.addEventListener('dragenter', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  dragDepth++;
  byId('drop-layer').hidden = false;
});
document.addEventListener('dragover', event => {
  if (event.dataTransfer.types.includes('Files')) event.preventDefault();
});
document.addEventListener('dragleave', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) byId('drop-layer').hidden = true;
});
document.addEventListener('drop', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  dragDepth = 0;
  byId('drop-layer').hidden = true;
  void importFiles(Array.from(event.dataTransfer.files));
});
list.addEventListener('dragstart', event => {
  const button = event.target.closest('[data-id]');
  if (!button || busy) return;
  draggedPage = button.dataset.id;
  event.dataTransfer.setData('text/plain', draggedPage);
  event.dataTransfer.effectAllowed = 'move';
});
list.addEventListener('dragover', event => {
  if (!draggedPage) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
});
list.addEventListener('drop', event => {
  if (!draggedPage) return;
  event.preventDefault();
  const target = event.target.closest('[data-id]');
  const destination = current.pages.findIndex(page => page.id === target?.dataset.id);
  const next = movePage(current.pages, draggedPage, destination);
  if (next !== current.pages) commit(next, draggedPage);
  draggedPage = null;
});
list.addEventListener('dragend', () => { draggedPage = null; });
new ResizeObserver(() => { if (current.pages.length) void renderPage(); }).observe(stage);
updateControls();
