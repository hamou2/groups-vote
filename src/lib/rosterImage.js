import html2canvas from 'html2canvas';

// طباعة أي عنصر من الشاشة كصورة بنفس شكله بالظبط (الألوان والبادجات والأعمدة).
export async function printElementImage({ node, title = '' }) {
  if (!node) return false;
  const width = node.scrollWidth || node.offsetWidth;
  const height = node.scrollHeight || node.offsetHeight;
  const canvas = await html2canvas(node, {
    backgroundColor: '#ffffff',
    scale: 2,
    useCORS: true,
    logging: false,
    width,
    height,
    windowWidth: Math.max(width + 40, 1280),
    windowHeight: Math.max(height + 40, 800),
  });
  const dataUrl = canvas.toDataURL('image/png');
  const win = window.open('', '_blank');
  if (!win) return false;
  win.document.write(
    `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8" /><title>${title}</title>
<style>
  @page { size: A4 landscape; margin: 6mm; }
  html, body { margin: 0; padding: 0; background: #fff; }
  img { display: block; width: 100%; height: auto; }
</style></head><body><img src="${dataUrl}" alt="${title}" onload="window.focus();window.print();" /></body></html>`
  );
  win.document.close();
  return true;
}