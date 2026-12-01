import { ClassKey, DuplicateGroup, ParsedClassDraft, QuestionEntry } from '../types';

export function normaliseRawText(input: string): string {
  return input
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\uFF08/g, '(')
    .replace(/\uFF09/g, ')')
    .replace(/\uFF3B/g, '[')
    .replace(/\uFF3D/g, ']')
    .replace(/\u00A0/g, ' ');
}

const CLASS_REGEX =
  /\b(J\.?S\.?S\.?\s*[1-3]|S\.?S\.?S\.?\s*[1-3]|S\.?S\.?\s*[1-3]|PRIMARY\s*[1-6]|PRY\s*[1-6]|BASIC\s*[1-9]|YEAR\s*[1-9][0-2]?|GRADE\s*[1-9][0-2]?|FORM\s*[1-6])\b/i;

export function normaliseClassLabel(raw: string): string {
  const upper = raw.trim().toUpperCase().replace(/\./g, '').replace(/\s+/g, ' ');
  // JSS 1 -> JSS1, SSS 2 -> SSS2, SS 1 -> SS1
  const jssMatch = upper.match(/^(JSS|SSS|SS)\s*([1-3])$/);
  if (jssMatch) {
    return `${jssMatch[1]}${jssMatch[2]}`;
  }
  const pryMatch = upper.match(/^(?:PRIMARY|PRY)\s*([1-6])$/);
  if (pryMatch) {
    return `Primary ${pryMatch[1]}`;
  }
  const namedMatch = upper.match(/^(BASIC|YEAR|GRADE|FORM)\s*(\d+)$/);
  if (namedMatch) {
    const word = namedMatch[1].charAt(0) + namedMatch[1].slice(1).toLowerCase();
    return `${word} ${namedMatch[2]}`;
  }
  return raw.trim();
}

export function detectClassFromFilename(filename: string): string | null {
  const base = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
  const match = base.match(CLASS_REGEX);
  if (match) {
    return normaliseClassLabel(match[1]);
  }
  return null;
}

function detectClassLine(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  // Explicit "Class: ..."
  const explicit = trimmed.match(/^(?:#+\s*)?class\s*[:\-=]\s*(.+)$/i);
  if (explicit) {
    const inner = explicit[1].trim();
    const m = inner.match(CLASS_REGEX);
    return m ? normaliseClassLabel(m[1]) : inner;
  }

  // Heading or standalone class banner line (must not look like a question line)
  const strippedHeading = trimmed.replace(/^#+\s*/, '').replace(/[*_`]/g, '').trim();
  const startsLikeQuestion = /^(?:Q\.?\s*\d+|No\.?\s*\d+|\(?\d{1,3}\s*[.):\-\]])/i.test(strippedHeading);
  if (!startsLikeQuestion && strippedHeading.length <= 60) {
    const m = strippedHeading.match(CLASS_REGEX);
    if (m) {
      return normaliseClassLabel(m[1]);
    }
  }
  return null;
}

function detectSubjectLine(line: string): string | null {
  const trimmed = line.trim().replace(/^#+\s*/, '').replace(/[*_`]/g, '');
  const m = trimmed.match(/^subject\s*[:\-=]\s*(.+)$/i);
  if (m) {
    return m[1].trim();
  }
  return null;
}

export function parseAnswerSegment(segment: string): string[] | null {
  const upper = segment
    .toUpperCase()
    .replace(/\b(?:ANS(?:WER)?|OPT(?:ION)?|CORRECT)\b/g, ' ')
    .replace(/[:=\-→.>)]+/g, ' ')
    .trim();

  if (!upper) return null;

  if (/\b(?:ANY|ALL|BONUS)\b/.test(upper)) {
    return ['ANY'];
  }

  // Replace connectors with spaces so we only extract valid option tokens
  const tokenised = upper
    .replace(/\b(?:OR|AND|EITHER)\b/g, ' ')
    .replace(/[/,&|]+/g, ' ')
    .trim();

  if (!tokenised) return null;

  const words = tokenised.split(/\s+/).filter(Boolean);
  const letters: string[] = [];

  for (const w of words) {
    // Strip wrapping parentheses/brackets around single letter like (B) or [C]
    const clean = w.replace(/^[(\[]+|[)\]]+$/g, '');
    if (/^[A-E]$/.test(clean)) {
      if (!letters.includes(clean)) {
        letters.push(clean);
      }
    } else if (/^[F-Z]$/.test(clean)) {
      // Invalid option letter (out of A-E range) -> treat segment as invalid so line isn't misread
      return null;
    } else {
      // Non-option word inside answer segment -> ignore filler or fail if nothing valid
      return null;
    }
  }

  return letters.length > 0 ? letters : null;
}

interface RawParsedItem {
  number: number;
  answer: string[];
  rawLine: string;
}

function parseLineQuestions(rawLine: string): { items: RawParsedItem[]; unreadable: boolean } {
  const trimmed = rawLine.trim();
  if (!trimmed) return { items: [], unreadable: false };

  // Ignore markdown table separator rows like |---:|---|
  if (/^\|?[\s:\-|]+\|?$/.test(trimmed)) {
    return { items: [], unreadable: false };
  }

  // Handle markdown/pipe table row: | 1 | B or C |
  if (trimmed.includes('|')) {
    const cells = trimmed
      .split('|')
      .map((c) => c.trim())
      .filter((c, idx, arr) => {
        if (idx === 0 && c === '') return false;
        if (idx === arr.length - 1 && c === '') return false;
        return true;
      });

    // Skip table header rows like | Question | Correct Option(s) |
    if (
      cells.length >= 2 &&
      /^(?:question|q|no\.?|number|s\/n)$/i.test(cells[0].replace(/[:.]/g, '').trim())
    ) {
      return { items: [], unreadable: false };
    }

    if (cells.length >= 2) {
      // Could be multi-pair table or single pair | 1 | B or C |
      const items: RawParsedItem[] = [];
      let i = 0;
      let anyAttempt = false;
      while (i < cells.length - 1) {
        const numMatch = cells[i].match(/^(?:Q\.?\s*|NO\.?\s*)?(\d{1,4})\.?$/i);
        if (numMatch) {
          anyAttempt = true;
          const qNum = parseInt(numMatch[1], 10);
          const ans = parseAnswerSegment(cells[i + 1]);
          if (ans) {
            items.push({ number: qNum, answer: ans, rawLine: trimmed });
            i += 2;
            continue;
          }
        }
        i += 1;
      }
      if (items.length > 0) {
        return { items, unreadable: false };
      }
      if (anyAttempt) {
        return { items: [], unreadable: true };
      }
    }
  }

  // General line tokeniser supporting single or multiple questions per line:
  // e.g. "1. A", "(2) B", "Q3: B or C", "4 - C", "1-A 2-B 3-C", "1.A, 2.B, 3.C"
  // Question marker pattern:
  // Note: avoid matching inside words. Require start of string or whitespace/comma/semicolon before marker.
  const markerRegex =
    /(?:^|[\s,;])(?:(?:Q\.?|NO\.?)\s*(\d{1,4})|(?:\(|\[)(\d{1,4})(?:\)|\])|(\d{1,4})(?=\s*(?:[.):\-=→]|\s+(?:[A-E]\b|ANY\b|ALL\b|BONUS\b|ANS|OPT))))/gi;

  const matches: { index: number; end: number; num: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = markerRegex.exec(trimmed)) !== null) {
    const numStr = m[1] ?? m[2] ?? m[3];
    if (!numStr) continue;
    const num = parseInt(numStr, 10);
    if (num >= 1 && num <= 2000) {
      matches.push({
        index: m.index,
        end: m.index + m[0].length,
        num,
      });
    }
  }

  if (matches.length === 0) {
    // Check if line looks like an attempted question line (starts with number or Q+number)
    const looksLikeQuestion = /^(?:Q\.?\s*\d+|No\.?\s*\d+|\(?\d{1,4}\s*[.):\-=])/i.test(trimmed);
    return { items: [], unreadable: looksLikeQuestion };
  }

  const items: RawParsedItem[] = [];
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].end;
    const end = i + 1 < matches.length ? matches[i + 1].index : trimmed.length;
    const segment = trimmed.slice(start, end).trim();
    const ans = parseAnswerSegment(segment);
    if (ans) {
      items.push({
        number: matches[i].num,
        answer: ans,
        rawLine: trimmed,
      });
    }
  }

  if (items.length === 0) {
    return { items: [], unreadable: true };
  }
  return { items, unreadable: false };
}

function buildDraftFromItems(
  className: string,
  needsClassName: boolean,
  subject: string,
  rawItems: RawParsedItem[],
  unreadableLines: string[],
  sourceName: string,
): ParsedClassDraft {
  const byNumber = new Map<number, { id: string; answer: string[]; rawLine: string }[]>();

  rawItems.forEach((item, idx) => {
    const list = byNumber.get(item.number) ?? [];
    list.push({
      id: `${item.number}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      answer: item.answer,
      rawLine: item.rawLine,
    });
    byNumber.set(item.number, list);
  });

  const duplicates: DuplicateGroup[] = [];
  const questions: QuestionEntry[] = [];

  const sortedNumbers = Array.from(byNumber.keys()).sort((a, b) => a - b);
  for (const num of sortedNumbers) {
    const occs = byNumber.get(num)!;
    if (occs.length > 1) {
      duplicates.push({
        number: num,
        occurrences: occs,
        selectedIndex: occs.length - 1, // default to last occurrence, user can pick in Review
      });
      questions.push({
        number: num,
        answer: occs[occs.length - 1].answer,
        raw: occs[occs.length - 1].rawLine,
      });
    } else {
      questions.push({
        number: num,
        answer: occs[0].answer,
        raw: occs[0].rawLine,
      });
    }
  }

  const missingNumbers = computeMissingNumbers(questions);

  return {
    draftId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    className,
    needsClassName,
    subject,
    questions,
    missingNumbers,
    duplicates,
    unreadableLines,
    sourceName,
  };
}

export function computeMissingNumbers(questions: QuestionEntry[]): number[] {
  if (questions.length === 0) return [];
  const numbers = questions.map((q) => q.number);
  const min = Math.min(...numbers);
  const max = Math.max(...numbers);
  const set = new Set(numbers);
  const missing: number[] = [];
  for (let i = min; i <= max; i++) {
    if (!set.has(i)) missing.push(i);
  }
  return missing;
}

function tryParseJsonInput(text: string, sourceName: string): ParsedClassDraft[] | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;

  try {
    const data = JSON.parse(trimmed);
    const filenameClass = detectClassFromFilename(sourceName);

    // Format 3: [{"class":"JSS1","question":1,"answer":"A"}]
    if (Array.isArray(data)) {
      const buckets = new Map<string, { subject: string; items: RawParsedItem[]; unreadable: string[] }>();
      for (const row of data) {
        if (!row || typeof row !== 'object') continue;
        const r = row as Record<string, unknown>;
        const rawClass = String(r.class ?? r.className ?? filenameClass ?? 'Imported Class');
        const cls = normaliseClassLabel(rawClass);
        const subj = r.subject ? String(r.subject) : '';
        const qNum = Number(r.question ?? r.questionNumber ?? r.no ?? r.number ?? r.q);
        const ansRaw = r.answer ?? r.ans ?? r.correct ?? r.options;
        const ansArr = Array.isArray(ansRaw)
          ? parseAnswerSegment(ansRaw.join(' '))
          : parseAnswerSegment(String(ansRaw ?? ''));

        if (!buckets.has(cls)) {
          buckets.set(cls, { subject: subj, items: [], unreadable: [] });
        }
        const bucket = buckets.get(cls)!;
        if (subj && !bucket.subject) bucket.subject = subj;
        if (Number.isInteger(qNum) && qNum > 0 && ansArr) {
          bucket.items.push({ number: qNum, answer: ansArr, rawLine: JSON.stringify(row) });
        } else {
          bucket.unreadable.push(JSON.stringify(row));
        }
      }

      return Array.from(buckets.entries()).map(([cls, b]) =>
        buildDraftFromItems(
          cls,
          cls === 'Imported Class' && !filenameClass,
          b.subject,
          b.items,
          b.unreadable,
          sourceName,
        ),
      );
    }

    // Object formats:
    // 1) {"JSS1": {"1":"A","3":"B or C"}}
    // 2) {"JSS1": ["A","B"]}
    // 3) Also handle exported ClassKey JSON {"className": "JSS1", "questions": [...]}
    if (data && typeof data === 'object') {
      const obj = data as Record<string, unknown>;

      // Single exported ClassKey format
      if (typeof obj.className === 'string' && Array.isArray(obj.questions)) {
        const items: RawParsedItem[] = [];
        const unreadable: string[] = [];
        for (const q of obj.questions) {
          if (q && typeof q === 'object') {
            const qObj = q as Record<string, unknown>;
            const num = Number(qObj.number ?? qObj.question);
            const ansRaw = Array.isArray(qObj.answer) ? qObj.answer.join(' ') : String(qObj.answer ?? '');
            const ans = parseAnswerSegment(ansRaw);
            if (Number.isInteger(num) && num > 0 && ans) {
              items.push({ number: num, answer: ans, rawLine: JSON.stringify(q) });
            } else {
              unreadable.push(JSON.stringify(q));
            }
          }
        }
        return [
          buildDraftFromItems(
            normaliseClassLabel(obj.className),
            false,
            typeof obj.subject === 'string' ? obj.subject : '',
            items,
            unreadable,
            sourceName,
          ),
        ];
      }

      const drafts: ParsedClassDraft[] = [];
      for (const [key, val] of Object.entries(obj)) {
        const cls = normaliseClassLabel(key);
        const items: RawParsedItem[] = [];
        const unreadable: string[] = [];

        if (Array.isArray(val)) {
          val.forEach((ansVal, idx) => {
            const ansStr = Array.isArray(ansVal) ? ansVal.join(' ') : String(ansVal ?? '');
            const ans = parseAnswerSegment(ansStr);
            if (ans) {
              items.push({ number: idx + 1, answer: ans, rawLine: `${idx + 1}: ${ansStr}` });
            } else {
              unreadable.push(`${idx + 1}: ${ansStr}`);
            }
          });
        } else if (val && typeof val === 'object') {
          for (const [qKey, ansVal] of Object.entries(val as Record<string, unknown>)) {
            const qNum = parseInt(qKey.replace(/\D/g, ''), 10);
            const ansStr = Array.isArray(ansVal) ? ansVal.join(' ') : String(ansVal ?? '');
            const ans = parseAnswerSegment(ansStr);
            if (!Number.isNaN(qNum) && qNum > 0 && ans) {
              items.push({ number: qNum, answer: ans, rawLine: `${qKey}: ${ansStr}` });
            } else {
              unreadable.push(`${qKey}: ${ansStr}`);
            }
          }
        }
        if (items.length > 0 || unreadable.length > 0) {
          drafts.push(buildDraftFromItems(cls, false, '', items, unreadable, sourceName));
        }
      }
      if (drafts.length > 0) return drafts;
    }
  } catch {
    return null;
  }
  return null;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function tryParseCsvOrTsv(text: string, sourceName: string): ParsedClassDraft[] | null {
  const isExplicitCsv = /\.(csv|tsv)$/i.test(sourceName);
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return null;

  const firstLine = lines[0];
  const hasTabs = firstLine.includes('\t');
  const delimiter = hasTabs ? '\t' : firstLine.includes(',') ? ',' : firstLine.includes(';') ? ';' : '';
  if (!delimiter) return null;
  if (!isExplicitCsv && !hasTabs) {
    // Only auto-detect comma CSV if header clearly looks like CSV columns
    const headerTest = firstLine.toLowerCase();
    if (!/\b(question|number|no|answer|ans|correct|class)\b/.test(headerTest)) {
      return null;
    }
  }

  const rows = lines.map((l) => splitCsvLine(l, delimiter));
  const header = rows[0].map((c) => c.toLowerCase().replace(/[^a-z0-9]/g, ''));
  let classIdx = header.findIndex((h) => h === 'class' || h === 'classname' || h === 'level' || h === 'grade');
  let subjectIdx = header.findIndex((h) => h === 'subject' || h === 'course');
  let qIdx = header.findIndex((h) => ['question', 'no', 'number', 'q', 'qno', 'item'].includes(h));
  let ansIdx = header.findIndex((h) => ['answer', 'ans', 'correct', 'option', 'options', 'key'].includes(h));

  const hasHeader = qIdx !== -1 || ansIdx !== -1 || classIdx !== -1;
  const startRow = hasHeader ? 1 : 0;

  if (!hasHeader) {
    if (rows[0].length >= 3) {
      classIdx = 0;
      qIdx = 1;
      ansIdx = 2;
    } else if (rows[0].length === 2) {
      qIdx = 0;
      ansIdx = 1;
    } else {
      return null;
    }
  }

  if (qIdx === -1) qIdx = 0;
  if (ansIdx === -1) ansIdx = rows[0].length > 1 ? 1 : 0;

  const filenameClass = detectClassFromFilename(sourceName);
  const buckets = new Map<string, { subject: string; items: RawParsedItem[]; unreadable: string[] }>();

  for (let i = startRow; i < rows.length; i++) {
    const row = rows[i];
    if (row.every((c) => !c)) continue;

    const rawClass = classIdx !== -1 && row[classIdx] ? normaliseClassLabel(row[classIdx]) : filenameClass ?? '';
    const classKey = rawClass || '__UNNAMED__';
    const subj = subjectIdx !== -1 && row[subjectIdx] ? row[subjectIdx].trim() : '';

    const qCell = row[qIdx] ?? '';
    const qMatch = qCell.match(/(\d{1,4})/);
    const ansCell = row[ansIdx] ?? '';
    const ans = parseAnswerSegment(ansCell);

    if (!buckets.has(classKey)) {
      buckets.set(classKey, { subject: subj, items: [], unreadable: [] });
    }
    const bucket = buckets.get(classKey)!;
    if (subj && !bucket.subject) bucket.subject = subj;

    if (qMatch && ans) {
      bucket.items.push({
        number: parseInt(qMatch[1], 10),
        answer: ans,
        rawLine: lines[i],
      });
    } else {
      bucket.unreadable.push(lines[i]);
    }
  }

  if (buckets.size === 0) return null;

  return Array.from(buckets.entries()).map(([cls, b]) =>
    buildDraftFromItems(
      cls === '__UNNAMED__' ? '' : cls,
      cls === '__UNNAMED__',
      b.subject,
      b.items,
      b.unreadable,
      sourceName,
    ),
  );
}

export function parseAnswerKeyText(rawText: string, sourceName = 'Pasted text'): ParsedClassDraft[] {
  const text = normaliseRawText(rawText);
  if (!text.trim()) return [];

  // 1. JSON check
  const jsonDrafts = tryParseJsonInput(text, sourceName);
  if (jsonDrafts) return jsonDrafts;

  // 2. CSV/TSV check
  const csvDrafts = tryParseCsvOrTsv(text, sourceName);
  if (csvDrafts) return csvDrafts;

  // 3. Universal line-by-line parser
  const lines = text.split('\n');
  const filenameClass = detectClassFromFilename(sourceName);

  let globalSubject = '';
  let currentClass = '';
  let currentSubject = '';
  let currentItems: RawParsedItem[] = [];
  let currentUnreadable: string[] = [];

  const drafts: ParsedClassDraft[] = [];

  const flushCurrent = () => {
    if (currentItems.length === 0 && currentUnreadable.length === 0) return;
    const resolvedClass = currentClass || filenameClass || '';
    drafts.push(
      buildDraftFromItems(
        resolvedClass,
        !resolvedClass,
        currentSubject || globalSubject,
        currentItems,
        currentUnreadable,
        sourceName,
      ),
    );
    currentItems = [];
    currentUnreadable = [];
    currentSubject = '';
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Subject line?
    const detectedSubject = detectSubjectLine(trimmed);
    if (detectedSubject) {
      if (!currentClass && currentItems.length === 0) {
        globalSubject = detectedSubject;
      } else {
        currentSubject = detectedSubject;
      }
      continue;
    }

    // Class heading / marker?
    const detectedClass = detectClassLine(trimmed);
    if (detectedClass) {
      // If we already collected items for a different class, flush first
      if (currentItems.length > 0 || currentUnreadable.length > 0) {
        if (currentClass && currentClass !== detectedClass) {
          flushCurrent();
        } else if (!currentClass) {
          flushCurrent();
        }
      }
      currentClass = detectedClass;
      continue;
    }

    // Question(s) on this line?
    const { items, unreadable } = parseLineQuestions(trimmed);
    if (items.length > 0) {
      currentItems.push(...items);
    } else if (unreadable) {
      currentUnreadable.push(trimmed);
    }
    // Otherwise ignore headings/notes/total lines cleanly
  }

  flushCurrent();

  // If nothing parsed into drafts at all, return one empty draft with unreadable info if text wasn't empty
  if (drafts.length === 0) {
    return [
      buildDraftFromItems(
        filenameClass || '',
        !filenameClass,
        globalSubject,
        [],
        lines.map((l) => l.trim()).filter(Boolean).slice(0, 15),
        sourceName,
      ),
    ];
  }

  return drafts;
}

export function formatAnswerDisplay(answer: string[], connector = 'or'): string {
  if (answer.length === 0) return '—';
  if (answer[0] === 'ANY') return 'ANY';
  if (answer.length === 1) return answer[0];
  if (answer.length === 2) return `${answer[0]} ${connector} ${answer[1]}`;
  return `${answer.slice(0, -1).join(', ')} ${connector} ${answer[answer.length - 1]}`;
}

export function exportClassToMarkdown(cls: ClassKey): string {
  const lines: string[] = [];
  if (cls.subject) {
    lines.push(`# ${cls.subject} Objective Answer Key`);
    lines.push(`Subject: ${cls.subject}`);
    lines.push('');
  } else {
    lines.push(`# Objective Answer Key`);
    lines.push('');
  }
  lines.push(`## ${cls.className}`);
  lines.push(`Class: ${cls.className}`);
  lines.push(`Total questions: ${cls.questions.length}`);
  lines.push('');
  lines.push('| Question | Correct Option(s) |');
  lines.push('|---:|---|');
  const sorted = [...cls.questions].sort((a, b) => a.number - b.number);
  for (const q of sorted) {
    lines.push(`| ${q.number} | ${formatAnswerDisplay(q.answer, 'or')} |`);
  }
  lines.push('');
  return lines.join('\n');
}

export function exportClassToJson(cls: ClassKey): string {
  const sorted = [...cls.questions].sort((a, b) => a.number - b.number);
  const map: Record<string, string> = {};
  for (const q of sorted) {
    map[String(q.number)] = formatAnswerDisplay(q.answer, 'or');
  }
  return JSON.stringify(
    {
      [cls.className]: map,
    },
    null,
    2,
  );
}
