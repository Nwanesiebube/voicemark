export interface ExtractedFileResult {
  filename: string;
  text: string;
  error?: string;
}

export async function extractTextFromFile(file: File): Promise<ExtractedFileResult> {
  const name = file.name;
  const lower = name.toLowerCase();

  try {
    if (lower.endsWith('.docx')) {
      const mammoth = await import('mammoth');
      const buffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer: buffer });
      return { filename: name, text: result.value ?? '' };
    }

    if (lower.endsWith('.pdf')) {
      const pdfjsLib = await import('pdfjs-dist');
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url,
      ).toString();

      const data = new Uint8Array(await file.arrayBuffer());
      const loadingTask = pdfjsLib.getDocument({ data });
      const pdf = await loadingTask.promise;

      const pagesText: string[] = [];
      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const content = await page.getTextContent();
        // Reconstruct lines by Y position so tables and rows stay aligned
        const lineBuckets = new Map<number, { x: number; str: string }[]>();

        for (const item of content.items) {
          if ('str' in item && item.str.trim()) {
            const transform = item.transform as number[];
            const x = Math.round(transform[4] ?? 0);
            const y = Math.round((transform[5] ?? 0) / 4) * 4;
            const row = lineBuckets.get(y) ?? [];
            row.push({ x, str: item.str });
            lineBuckets.set(y, row);
          }
        }

        const sortedYs = Array.from(lineBuckets.keys()).sort((a, b) => b - a);
        for (const y of sortedYs) {
          const items = lineBuckets.get(y)!.sort((a, b) => a.x - b.x);
          pagesText.push(items.map((it) => it.str).join(' '));
        }
      }

      const fullText = pagesText.join('\n').trim();
      if (fullText.replace(/\s+/g, '').length < 6) {
        return {
          filename: name,
          text: '',
          error:
            'This looks like a scanned image. Please type or paste the answers, or use a text-based file.',
        };
      }
      return { filename: name, text: fullText };
    }

    // Default text-based formats (.md, .txt, .csv, .tsv, .json, etc.)
    const text = await file.text();
    return { filename: name, text };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to read this file.';
    return {
      filename: name,
      text: '',
      error: `Could not read ${name}: ${message}`,
    };
  }
}
