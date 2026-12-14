// The signed consent form as a PDF (jsPDF, vendored, loaded only when needed).
import { CONSENT } from './questionnaire.js';

let loading = null;

function loadJsPdf() {
  loading ??= new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement('script'), { src: 'vendor/jspdf.umd.min.js' });
    script.onload = () => resolve(window.jspdf.jsPDF);
    script.onerror = () => {
      loading = null;
      reject(new Error('jsPDF could not be loaded'));
    };
    document.head.append(script);
  });
  return loading;
}

// The standard PDF fonts know Latin-1 (ä ö ü ß é …), not typographic quotes, dashes or arrows.
const plain = (s) => s.replace(/[„“”]/g, '"').replace(/[‚‘’]/g, '\'').replace(/[–—]/g, '-').replace(/…/g, '...')
  .replace(/[^\n\x20-\x7e\xa0-\xff]/g, '?');

/** Returns {base64, blob} of the signed form. */
export async function consentPdf({ lang, name, date, participant, session }) {
  const JsPdf = await loadJsPdf();
  const c = CONSENT[lang];
  const doc = new JsPdf({ unit: 'mm', format: 'a4' });
  const left = 20;
  const width = 170;
  const bottom = 280;
  let y = 22;

  const space = (h) => {
    if (y + h > bottom) {
      doc.addPage();
      y = 20;
    }
  };
  const text = (s, { size = 10.5, bold = false, indent = 0, gap = 1.5 } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const lines = doc.splitTextToSize(plain(s), width - indent);
    const lh = size * 0.42;
    for (const line of lines) {
      space(lh);
      doc.text(line, left + indent, y);
      y += lh;
    }
    y += gap;
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(plain(c.title), 105, y, { align: 'center' });
  y += 12;
  for (const block of c.blocks) {
    if (block.h) {
      y += 2;
      text(block.h, { size: 13, bold: true, gap: 2 });
    } else if (block.p) text(block.p, { gap: 3 });
    else if (block.table) {
      doc.setFontSize(10.5);
      for (const [k, v] of block.table) {
        doc.setFont('helvetica', 'bold');
        const keyLines = doc.splitTextToSize(plain(k), 42);
        doc.setFont('helvetica', 'normal');
        const valueLines = doc.splitTextToSize(plain(v), width - 45);
        const h = Math.max(keyLines.length, valueLines.length) * 4.4;
        space(h);
        doc.setFont('helvetica', 'bold');
        doc.text(keyLines, left, y);
        doc.setFont('helvetica', 'normal');
        doc.text(valueLines, left + 45, y);
        y += h + 1.5;
      }
      y += 2;
    } else {
      const items = block.ol ?? block.ul;
      items.forEach((item, i) => text(`${block.ol ? `${i + 1}.` : '-'}  ${item}`, { indent: 5, gap: 0.8 }));
      y += 2;
    }
  }
  for (const check of c.checks) text(`[X]  ${check}`, { indent: 5, gap: 2 });
  y += 6;
  space(34);
  text(`${c.name}: ${name}`, { size: 12, bold: true, gap: 2 });
  text(`${c.date}: ${date}`, { gap: 1 });
  text(`${c.code}: ${participant}    ${c.session}: ${session}`, { gap: 1 });
  text(c.signedBy, { size: 9, gap: 0 });

  const base64 = doc.output('datauristring').split(',')[1];
  return { base64, blob: doc.output('blob') };
}
