/**
 * Genera un vero file PDF del report viaggi, senza dipendenze.
 * Il report viene disegnato su canvas (font di sistema: funziona in
 * tutte le lingue dell'app, anche arabo/ebraico/hindi/cinese) e
 * incorporato come immagine JPEG in un PDF A4 costruito a mano.
 * Cosi' "Salva PDF" salva/condivide un file, invece di aprire una
 * finestra di stampa da cui nella WebView Android non si torna indietro.
 */

export interface PdfReportData {
  title: string;
  subtitle: string;
  headers: [string, string, string, string];
  rows: [string, string, string, string][];
  totalLine: string;
  note: string;
  rtl: boolean;
}

const W = 992; // A4 a 120 dpi: generazione piu' rapida, stampa comunque nitida
const H = 1403;
const MARGIN = 72;
const BLUE = "#00339c";
const INK = "#0b1f3a";
const MUTED = "#5a6b82";

function drawReport(data: PdfReportData): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = BLUE;
  ctx.fillRect(0, 0, W, 14);
  const x0 = data.rtl ? W - MARGIN : MARGIN;
  ctx.textAlign = data.rtl ? "right" : "left";
  ctx.direction = data.rtl ? "rtl" : "ltr";

  let y = 104;
  ctx.fillStyle = BLUE;
  ctx.font = "800 51px system-ui, sans-serif";
  ctx.fillText(data.title, x0, y);
  y += 45;
  ctx.fillStyle = MUTED;
  ctx.font = "600 30px system-ui, sans-serif";
  ctx.fillText(data.subtitle, x0, y);
  y += 56;

  // Colonne: ingresso, uscita, giorni, nota
  const colW = [240, 240, 112, W - 2 * MARGIN - 592];
  const colX: number[] = [];
  let cx = MARGIN;
  for (const w of colW) {
    colX.push(cx);
    cx += w;
  }
  const cellX = (i: number) =>
    data.rtl ? W - colX[i] - 12 : colX[i] + 12;
  ctx.textAlign = data.rtl ? "right" : "left";

  ctx.font = "700 27px system-ui, sans-serif";
  ctx.fillStyle = BLUE;
  data.headers.forEach((h, i) => ctx.fillText(h, cellX(i), y));
  y += 18;
  ctx.strokeStyle = "#d7e0ee";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(MARGIN, y);
  ctx.lineTo(W - MARGIN, y);
  ctx.stroke();

  ctx.font = "400 27px system-ui, sans-serif";
  ctx.fillStyle = INK;
  for (const row of data.rows) {
    y += 46;
    if (y > H - 208) break; // una pagina: i viaggi oltre restano nell'app
    row.forEach((cell, i) => {
      let text = cell;
      while (text.length > 1 && ctx.measureText(text).width > colW[i] - 24) {
        text = text.slice(0, -2);
      }
      ctx.fillText(text, cellX(i), y);
    });
    ctx.strokeStyle = "#e6ecf5";
    ctx.beginPath();
    ctx.moveTo(MARGIN, y + 14);
    ctx.lineTo(W - MARGIN, y + 14);
    ctx.stroke();
  }

  y += 74;
  ctx.font = "700 30px system-ui, sans-serif";
  ctx.fillStyle = INK;
  wrapText(ctx, data.totalLine, x0, y, W - 2 * MARGIN, 32);
  ctx.font = "400 22px system-ui, sans-serif";
  ctx.fillStyle = MUTED;
  wrapText(ctx, data.note, x0, H - 120, W - 2 * MARGIN, 40);
  return canvas;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) {
  const words = text.split(/\s+/);
  let line = "";
  let cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
}

/** PDF A4 minimo con un'immagine JPEG a tutta pagina. */
function jpegToPdf(jpeg: Uint8Array): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (chunk: Uint8Array | string) => {
    const bytes = typeof chunk === "string" ? enc.encode(chunk) : chunk;
    parts.push(bytes);
    length += bytes.length;
  };
  const obj = (n: number, body: string | Uint8Array, stream?: Uint8Array) => {
    offsets[n] = length;
    push(`${n} 0 obj\n`);
    push(body);
    if (stream) {
      push("\nstream\n");
      push(stream);
      push("\nendstream");
    }
    push("\nendobj\n");
  };

  push("%PDF-1.4\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(
    3,
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] " +
      "/Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>"
  );
  obj(
    4,
    `<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode ` +
      `/Length ${jpeg.length} >>`,
    jpeg
  );
  const content = "q 595 0 0 842 0 0 cm /Im1 Do Q";
  obj(5, `<< /Length ${content.length} >>`, enc.encode(content));

  const xrefAt = length;
  push("xref\n0 6\n0000000000 65535 f \n");
  for (let n = 1; n <= 5; n++) {
    push(`${String(offsets[n]).padStart(10, "0")} 00000 n \n`);
  }
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

export async function buildPdfBlob(data: PdfReportData): Promise<Blob> {
  const canvas = drawReport(data);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85)
  );
  if (!blob) throw new Error("canvas jpeg failed");
  const jpeg = new Uint8Array(await blob.arrayBuffer());
  return jpegToPdf(jpeg);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Salva il PDF. Nell'app Android usa i plugin nativi Capacitor:
 * scrive il file nella cache e apre il foglio di condivisione di
 * sistema (salva in Download/Drive, invia, stampa). La Web Share API
 * nella WebView Android non e' affidabile: canShare puo' dire di si'
 * e poi share() non aprire nulla, lasciando il pulsante bloccato.
 * Sul web: Web Share se disponibile, altrimenti download.
 */
export async function savePdf(data: PdfReportData, filename: string) {
  const blob = await buildPdfBlob(data);
  const { Capacitor } = await import("@capacitor/core");
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([
      import("@capacitor/filesystem"),
      import("@capacitor/share"),
    ]);
    const written = await Filesystem.writeFile({
      path: filename,
      data: await blobToBase64(blob),
      directory: Directory.Cache,
    });
    await Share.share({ title: filename, files: [written.uri] });
    return "shared" as const;
  }
  const file = new File([blob], filename, { type: "application/pdf" });
  const nav = navigator as Navigator & {
    canShare?: (d: { files: File[] }) => boolean;
  };
  if (nav.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: filename });
    return "shared" as const;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "downloaded" as const;
}
