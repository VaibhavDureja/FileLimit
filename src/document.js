import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib';

export const normalizeRotation = angle => ((angle % 360) + 360) % 360;

export function createPages(sourceId, count, nextId) {
  return Array.from({ length: count }, (_, index) => ({
    id: nextId(), sourceId, index, rotation: 0, marks: [],
  }));
}

export function movePage(pages, id, destination) {
  const from = pages.findIndex(page => page.id === id);
  if (from < 0 || destination < 0 || destination >= pages.length || from === destination) return pages;
  const next = pages.slice();
  const [page] = next.splice(from, 1);
  next.splice(destination, 0, page);
  return next;
}

export function colorChannels(hex) {
  return [1, 3, 5].map(start => Number.parseInt(hex.slice(start, start + 2), 16) / 255);
}

export function canEncodeText(font, text) {
  try {
    font.encodeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function exportDocument(pages, getSource) {
  const output = await PDFDocument.create();
  const fonts = new Map();
  const copies = new Map();
  for (const sourceId of new Set(pages.map(page => page.sourceId))) {
    const original = await PDFDocument.load(getSource(sourceId), { updateMetadata: false });
    const form = original.getForm();
    if (form.getFields().length) form.flatten({ updateFieldAppearances: false });
    const firstOfEachPage = new Map();
    const duplicates = [];
    for (const page of pages.filter(item => item.sourceId === sourceId)) {
      if (firstOfEachPage.has(page.index)) duplicates.push(page);
      else firstOfEachPage.set(page.index, page.id);
    }
    const sourceCopies = await output.copyPages(original, Array.from(firstOfEachPage.keys()));
    Array.from(firstOfEachPage.values()).forEach((id, index) => copies.set(id, sourceCopies[index]));
    // Copy duplicates separately so appending a mark cannot mutate a shared content array.
    for (const page of duplicates) {
      const [copy] = await output.copyPages(original, [page.index]);
      copies.set(page.id, copy);
    }
  }
  for (const draft of pages) {
    const page = output.addPage(copies.get(draft.id));
    page.setRotation(degrees(normalizeRotation(page.getRotation().angle + draft.rotation)));
    for (const mark of draft.marks) {
      const color = rgb(...colorChannels(mark.color));
      if (mark.type === 'highlight') {
        const [start, end] = mark.corners;
        page.drawRectangle({
          x: Math.min(start[0], end[0]), y: Math.min(start[1], end[1]),
          width: Math.abs(start[0] - end[0]), height: Math.abs(start[1] - end[1]),
          color, opacity: 0.32,
        });
      } else {
        if (!fonts.has(mark.font)) fonts.set(mark.font, await output.embedFont(mark.font));
        page.drawText(mark.text, {
          x: mark.point[0], y: mark.point[1], size: mark.size, color,
          font: fonts.get(mark.font), rotate: degrees(mark.angle),
        });
      }
    }
  }
  return output.save();
}

export async function sampleDocument() {
  const pdf = await PDFDocument.create();
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const dark = rgb(0.13, 0.15, 0.2);
  const muted = rgb(0.33, 0.36, 0.44);
  const violet = rgb(0.38, 0.26, 0.78);
  const pages = [
    {
      title: 'Studio project brief',
      intro: 'A working example to try in PDF Workbench.',
      sections: [
        ['Overview', 'Create a clear, practical workspace for a small design team.\nThe first phase covers the brief, a prototype, and a review.'],
        ['Deliverables', '01  A one-page project summary\n02  A working prototype for the team\n03  A short handover with next steps'],
        ['Review', 'Review the draft with the team and mark what needs a decision.'],
      ],
    },
    {
      title: 'Review notes',
      intro: 'Use this page to practise highlighting and adding text.',
      sections: [
        ['Decisions', 'Confirm the proposed scope before developing the prototype.'],
        ['Open questions', 'Who owns the review?\nWhich date works for the handover?'],
      ],
    },
    {
      title: 'Next steps',
      intro: 'Move this page, remove it, or export it on its own.',
      sections: [
        ['This week', 'Share the brief and collect feedback.'],
        ['Next week', 'Work through the feedback and schedule the review.'],
      ],
    },
  ];
  for (const [index, entry] of pages.entries()) {
    const page = pdf.addPage([595, 842]);
    const { title, intro, sections } = entry;
    page.drawRectangle({ x: 54, y: 757, width: 42, height: 5, color: violet });
    page.drawText(title, { x: 54, y: 711, size: 35, font: bold, color: dark });
    page.drawText(intro, { x: 56, y: 679, size: 13, font: sans, color: muted });
    let y = 609;
    for (const [label, body] of sections) {
      page.drawText(label, { x: 56, y, size: 16, font: bold, color: dark });
      page.drawText(body, { x: 56, y: y - 24, size: 13, lineHeight: 21, font: sans, color: muted });
      y -= 63 + body.split('\n').length * 21;
    }
    page.drawLine({ start: { x: 56, y: 82 }, end: { x: 539, y: 82 }, color: rgb(0.87, 0.87, 0.91) });
    page.drawText('PDF Workbench sample', { x: 56, y: 57, size: 10, font: sans, color: muted });
    page.drawText(String(index + 1), { x: 531, y: 57, size: 10, font: bold, color: violet });
  }
  return pdf.save();
}
