import assert from 'node:assert/strict';
import test from 'node:test';
import { decodePDFRawStream, degrees, PDFDocument, StandardFonts } from 'pdf-lib';
import { canEncodeText, createPages, exportDocument, movePage, normalizeRotation, sampleDocument } from '../src/document.js';

test('export combines and rotates selected pages from separate source files', async () => {
  const first = await PDFDocument.create();
  first.addPage([240, 380]);
  first.addPage([340, 480]);
  const second = await PDFDocument.create();
  second.addPage([640, 780]).setRotation(degrees(270));
  const sources = new Map([['first', await first.save()], ['second', await second.save()]]);
  let counter = 0;
  const nextId = () => String(++counter);
  const [deleted, kept] = createPages('first', 2, nextId);
  const [extra] = createPages('second', 1, nextId);
  const arranged = movePage([deleted, kept, extra], extra.id, 0).filter(page => page !== deleted);
  const marks = [
    { type: 'highlight', color: '#ffce31', corners: [[40, 56], [10, 20]] },
    { type: 'text', color: '#26243a', font: StandardFonts.Helvetica, text: 'Reviewed', size: 15, point: [30, 40], angle: 90 },
  ];
  arranged[0] = { ...arranged[0], rotation: 180, marks };
  const document = await PDFDocument.load(await exportDocument(arranged, id => sources.get(id)));
  assert.equal(document.getPageCount(), 2);
  assert.equal(document.getPage(0).getWidth(), 640);
  assert.equal(document.getPage(0).getRotation().angle, 90);
  assert.equal(document.getPage(1).getWidth(), 340);
  assert(document.getPage(0).node.Contents());
  assert.equal(normalizeRotation(-90), 270);
});

test('the bundled example has three pages and note validation catches unsupported text', async () => {
  const example = await PDFDocument.load(await sampleDocument());
  const font = await example.embedFont(StandardFonts.Helvetica);
  assert.equal(example.getPageCount(), 3);
  assert.equal(canEncodeText(font, 'Résumé — approved'), true);
  assert.equal(canEncodeText(font, 'नमस्ते'), false);
});

test('marks on a duplicate do not change the original page', async () => {
  const source = await sampleDocument();
  const [original] = createPages('sample', 1, () => 'first');
  const duplicate = {
    ...original, id: 'copy',
    marks: [{
      type: 'text', color: '#26243a', font: StandardFonts.Helvetica, text: 'Only on the copy',
      size: 15, point: [102, 98], angle: 0,
    }],
  };
  const exported = await PDFDocument.load(await exportDocument([original, duplicate], () => source));
  const [first, second] = exported.getPages();
  const contents = page => page.node.Contents().asArray().map(ref =>
    Buffer.from(decodePDFRawStream(exported.context.lookup(ref)).decode()).toString('ascii')
  ).join('\n');
  const encoded = Buffer.from('Only on the copy').toString('hex').toUpperCase();
  assert(!contents(first).includes(encoded));
  assert(contents(second).includes(encoded));
});
