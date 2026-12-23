// 파일 → 글자(+ 글자가 없는 스캔 페이지는 사진)
const Extract = (() => {
  let pdfReady;
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(Error('PDF 읽기 도구를 불러오지 못했어요')); document.head.append(s); });
  const inline = id => { const e = document.getElementById(id); return e && URL.createObjectURL(new Blob([e.textContent], { type: 'text/javascript' })); };
  async function pdfjs() {
    pdfReady ??= script(inline('pdf-main') || 'pdf.min.js').then(() => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = inline('pdf-worker') || 'pdf.worker.min.js'; });
    try { await pdfReady; } catch (e) { pdfReady = null; throw e; }
    return window.pdfjsLib;
  }
  const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  class CMaps { async fetch({ name }) { const m = window.KCMAPS[name]; if (!m) throw Error('cmap ' + name); return { cMapData: bytes(m), compressionType: 1 }; } }

  async function open(file) {
    const lib = await pdfjs(); return lib.getDocument({ data: await file.arrayBuffer(), CMapReaderFactory: CMaps, cMapUrl: 'x/', cMapPacked: true, useWorkerFetch: false, isEvalSupported: false }).promise;
  }
  async function page(doc, n, max) {     // 한 쪽을 그림으로
    const p = await doc.getPage(n), v = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: Math.min(4, max / Math.max(v.width, v.height)) });
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
    await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; p.cleanup(); return c;
  }
  async function pdf(file, tell) {
    const lib = await pdfjs();
    const doc = await open(file);
    let text = ''; const images = [];
    for (let n = 1; n <= doc.numPages; n++) {
      tell(`${n}/${doc.numPages}쪽 읽는 중`);
      const page = await doc.getPage(n);
      const t = (await page.getTextContent()).items.map(i => (i.str || '') + (i.hasEOL ? '\n' : '')).join('').replace(/[ \t]+/g, ' ').trim();
      if (t.replace(/\s/g, '').length >= 30) text += `\n\n[p.${n}]\n${t}`;
      else {
        const v = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: Math.min(3, 1400 / Math.max(v.width, v.height)) });
        const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .85));
        if (blob) images.push(blob);
        c.width = c.height = 0;
      }
      page.cleanup();
    }
    doc.destroy();
    return { text: text.trim(), images };
  }

  async function unzip(file, want) {
    const buf = await file.arrayBuffer(), v = new DataView(buf), out = {};
    let e = buf.byteLength - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw Error('파일이 손상된 것 같아요');
    let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i--;) {
      const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
      const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nl));
      if (want.test(name)) {
        const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
        const raw = new Blob([new Uint8Array(buf, from, size)]);
        out[name] = await new Response(how ? raw.stream().pipeThrough(new DecompressionStream('deflate-raw')) : raw).text();
      }
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return out;
  }
  const xml = (s, ns) => {
    const plain = s.replace(new RegExp(`</${ns}:p>|<${ns}:br\\s*/>`, 'g'), '\n').replace(new RegExp(`<${ns}:tab\\s*/>`, 'g'), ' ').replace(/<[^>]+>/g, '');
    return new DOMParser().parseFromString(plain.replace(/\n/g, '&#10;'), 'text/html').body.textContent.replace(/\n{3,}/g, '\n\n').trim();
  };
  async function plain(file) {
    const b = await file.arrayBuffer(), t = new TextDecoder().decode(b);
    return t.includes('\ufffd') ? new TextDecoder('euc-kr').decode(b) : t;
  }

  return Object.assign(async function (file, tell = () => {}) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext === 'pdf' || file.type === 'application/pdf') return pdf(file, tell);
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return { text: '', images: [file] };
    if (ext === 'pptx') {
      const z = await unzip(file, /^ppt\/slides\/slide\d+\.xml$/), no = s => +s.match(/(\d+)\.xml/)[1];
      return { text: Object.keys(z).sort((a, b) => no(a) - no(b)).map(k => `[p.${no(k)}]\n${xml(z[k], 'a')}`).join('\n\n'), images: [] };
    }
    if (ext === 'docx') return { text: xml(Object.values(await unzip(file, /^word\/document\.xml$/))[0] || '', 'w'), images: [] };
    if (/^(txt|md|csv|tsv)$/.test(ext) || file.type.startsWith('text/')) return { text: await plain(file), images: [] };
    throw Error('PDF, PPTX, DOCX, TXT, 사진만 읽을 수 있어요. 한글(HWP) 파일은 PDF로 저장해서 넣어 주세요');
  }, { open, page });
})();
