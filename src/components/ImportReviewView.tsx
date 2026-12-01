import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  FileText,
  FolderPlus,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ClassKey, ParsedClassDraft, QuestionEntry } from '../types';
import { extractTextFromFile } from '../utils/fileExtractors';
import {
  computeMissingNumbers,
  exportClassToJson,
  exportClassToMarkdown,
  formatAnswerDisplay,
  normaliseClassLabel,
  parseAnswerKeyText,
  parseAnswerSegment,
} from '../utils/parser';
import { SAMPLE_ANSWER_KEY } from '../utils/sampleKey';

export type ConflictResolution = 'replace' | 'merge' | 'cancel';

interface ImportReviewViewProps {
  existingClasses: ClassKey[];
  onSaveDrafts: (
    drafts: { draft: ParsedClassDraft; conflictAction: ConflictResolution }[],
  ) => void;
  onCancel?: () => void;
  isModal?: boolean;
}

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const ImportReviewView: React.FC<ImportReviewViewProps> = ({
  existingClasses,
  onSaveDrafts,
  onCancel,
  isModal = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractMessages, setExtractMessages] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<ParsedClassDraft[]>([]);
  const [activeDraftIdx, setActiveDraftIdx] = useState(0);
  const [conflicts, setConflicts] = useState<Record<string, ConflictResolution>>({});

  // Inline editor state
  const [editingNum, setEditingNum] = useState<number | null>(null);
  const [editingAnswerText, setEditingAnswerText] = useState('');
  const [editError, setEditError] = useState('');

  // Add question form
  const [newQNum, setNewQNum] = useState('');
  const [newQAns, setNewQAns] = useState('');
  const [addError, setAddError] = useState('');

  const registerDrafts = (incoming: ParsedClassDraft[]) => {
    if (incoming.length === 0) return;
    setDrafts((prev) => {
      const combined = [...prev, ...incoming];
      return combined;
    });
    setConflicts((prev) => {
      const next = { ...prev };
      for (const d of incoming) {
        const exists = existingClasses.some(
          (c) => c.className.toLowerCase() === d.className.toLowerCase(),
        );
        if (exists && !next[d.draftId]) {
          next[d.draftId] = 'replace';
        }
      }
      return next;
    });
    setActiveDraftIdx((prev) => (drafts.length === 0 ? 0 : prev));
  };

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setIsExtracting(true);
    setExtractMessages([]);
    const messages: string[] = [];
    const parsedAll: ParsedClassDraft[] = [];

    for (const file of files) {
      const res = await extractTextFromFile(file);
      if (res.error) {
        messages.push(`${file.name}: ${res.error}`);
      } else if (res.text.trim()) {
        const parsed = parseAnswerKeyText(res.text, file.name);
        parsedAll.push(...parsed);
      } else {
        messages.push(`${file.name}: No text found in file.`);
      }
    }

    setExtractMessages(messages);
    setIsExtracting(false);
    if (parsedAll.length > 0) {
      registerDrafts(parsedAll);
    }
  };

  const handleParsePaste = () => {
    if (!pastedText.trim()) return;
    setExtractMessages([]);
    const parsed = parseAnswerKeyText(pastedText, 'Pasted text');
    registerDrafts(parsed);
    setPastedText('');
  };

  const handleLoadSample = () => {
    setExtractMessages([]);
    const parsed = parseAnswerKeyText(SAMPLE_ANSWER_KEY, 'Sample_Mathematics_Key.md');
    registerDrafts(parsed);
  };

  const activeDraft = drafts[activeDraftIdx];

  const updateActiveDraft = (updater: (draft: ParsedClassDraft) => ParsedClassDraft) => {
    setDrafts((prev) =>
      prev.map((d, idx) => (idx === activeDraftIdx ? updater(d) : d)),
    );
  };

  const handleClassNameChange = (val: string) => {
    const cleaned = val;
    updateActiveDraft((d) => ({
      ...d,
      className: cleaned,
      needsClassName: !cleaned.trim(),
    }));
    if (activeDraft) {
      const normalised = normaliseClassLabel(cleaned);
      const exists = existingClasses.some(
        (c) => c.className.toLowerCase() === normalised.toLowerCase(),
      );
      setConflicts((prev) => {
        const next = { ...prev };
        if (exists) {
          next[activeDraft.draftId] = next[activeDraft.draftId] ?? 'replace';
        } else {
          delete next[activeDraft.draftId];
        }
        return next;
      });
    }
  };

  const handleSelectDuplicate = (qNum: number, occIdx: number) => {
    updateActiveDraft((d) => {
      const nextDuplicates = d.duplicates.map((grp) =>
        grp.number === qNum ? { ...grp, selectedIndex: occIdx } : grp,
      );
      const targetGroup = nextDuplicates.find((g) => g.number === qNum);
      const chosen = targetGroup?.occurrences[occIdx];
      const nextQuestions = d.questions.map((q) =>
        q.number === qNum && chosen ? { ...q, answer: chosen.answer, raw: chosen.rawLine } : q,
      );
      return {
        ...d,
        duplicates: nextDuplicates,
        questions: nextQuestions,
      };
    });
  };

  const startEditQuestion = (q: QuestionEntry) => {
    setEditingNum(q.number);
    setEditingAnswerText(formatAnswerDisplay(q.answer, 'or'));
    setEditError('');
  };

  const commitEditQuestion = (qNum: number) => {
    const parsed = parseAnswerSegment(editingAnswerText);
    if (!parsed) {
      setEditError('Enter option A–E (e.g. B or C) or ANY.');
      return;
    }
    updateActiveDraft((d) => ({
      ...d,
      questions: d.questions.map((q) => (q.number === qNum ? { ...q, answer: parsed } : q)),
    }));
    setEditingNum(null);
    setEditError('');
  };

  const deleteQuestion = (qNum: number) => {
    updateActiveDraft((d) => {
      const nextQuestions = d.questions.filter((q) => q.number !== qNum);
      return {
        ...d,
        questions: nextQuestions,
        missingNumbers: computeMissingNumbers(nextQuestions),
      };
    });
  };

  const handleAddQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    setAddError('');
    const num = parseInt(newQNum.trim(), 10);
    if (!Number.isInteger(num) || num < 1 || num > 2000) {
      setAddError('Enter a valid question number.');
      return;
    }
    const ans = parseAnswerSegment(newQAns);
    if (!ans) {
      setAddError('Enter A–E (e.g. B or C) or ANY.');
      return;
    }
    updateActiveDraft((d) => {
      const filtered = d.questions.filter((q) => q.number !== num);
      const nextQuestions = [...filtered, { number: num, answer: ans }].sort(
        (a, b) => a.number - b.number,
      );
      return {
        ...d,
        questions: nextQuestions,
        missingNumbers: computeMissingNumbers(nextQuestions),
      };
    });
    setNewQNum('');
    setNewQAns('');
  };

  const removeDraft = (idx: number) => {
    setDrafts((prev) => prev.filter((_, i) => i !== idx));
    setActiveDraftIdx((prev) => Math.max(0, prev > idx ? prev - 1 : Math.min(prev, drafts.length - 2)));
  };

  const handleSaveSingle = () => {
    if (!activeDraft) return;
    if (!activeDraft.className.trim()) return;
    const conflictAction = conflicts[activeDraft.draftId] ?? 'replace';
    if (conflictAction === 'cancel') {
      removeDraft(activeDraftIdx);
      return;
    }
    const prepared: ParsedClassDraft = {
      ...activeDraft,
      className: normaliseClassLabel(activeDraft.className),
    };
    onSaveDrafts([{ draft: prepared, conflictAction }]);
    if (drafts.length > 1) {
      removeDraft(activeDraftIdx);
    } else {
      setDrafts([]);
    }
  };

  const handleSaveAll = () => {
    const valid = drafts
      .filter((d) => d.className.trim() && d.questions.length > 0)
      .map((d) => ({
        draft: { ...d, className: normaliseClassLabel(d.className) },
        conflictAction: conflicts[d.draftId] ?? ('replace' as ConflictResolution),
      }));
    if (valid.length === 0) return;
    onSaveDrafts(valid);
    setDrafts([]);
  };

  const hasExistingConflict = (d: ParsedClassDraft) =>
    existingClasses.some(
      (c) => c.className.toLowerCase() === normaliseClassLabel(d.className).toLowerCase(),
    );

  // REVIEW SCREEN
  if (drafts.length > 0 && activeDraft) {
    const nums = activeDraft.questions.map((q) => q.number);
    const minQ = nums.length > 0 ? Math.min(...nums) : 0;
    const maxQ = nums.length > 0 ? Math.max(...nums) : 0;
    const isConflict = activeDraft.className.trim() !== '' && hasExistingConflict(activeDraft);
    const conflictChoice = conflicts[activeDraft.draftId] ?? 'replace';

    const tempClassKey: ClassKey = {
      id: activeDraft.draftId,
      className: normaliseClassLabel(activeDraft.className || 'Class'),
      subject: activeDraft.subject || undefined,
      questions: activeDraft.questions,
      updatedAt: Date.now(),
    };

    return (
      <div className={isModal ? 'space-y-5' : 'mx-auto w-full max-w-[min(60rem,100%)] space-y-5 py-2'}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--vm-border)' }}>
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight">Review Imported Answer Key</h2>
            <p className="text-sm" style={{ color: 'var(--vm-text-muted)' }}>
              Check questions, resolve any gaps or duplicates, and edit answers before saving.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDrafts([]);
                setExtractMessages([]);
              }}
              className="min-h-[44px] rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors"
              style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
            >
              Import another file
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[44px] rounded-lg border px-3.5 py-2 text-sm font-medium"
                style={{ borderColor: 'var(--vm-border)' }}
              >
                Close
              </button>
            )}
          </div>
        </div>

        {/* Multi-class tabs */}
        {drafts.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {drafts.map((d, idx) => (
              <button
                key={d.draftId}
                type="button"
                onClick={() => {
                  setActiveDraftIdx(idx);
                  setEditingNum(null);
                }}
                className={`min-h-[44px] rounded-lg border px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${
                  idx === activeDraftIdx ? 'vm-chip-active' : ''
                }`}
                style={
                  idx === activeDraftIdx
                    ? undefined
                    : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }
                }
              >
                {d.className || 'Unnamed class'} ({d.questions.length})
              </button>
            ))}
          </div>
        )}

        {/* Metadata & Summary */}
        <div
          className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-4"
          style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
        >
          <div>
            <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--vm-text-muted)' }}>
              Class name {activeDraft.needsClassName ? '(required)' : ''}
            </label>
            <input
              type="text"
              value={activeDraft.className}
              onChange={(e) => handleClassNameChange(e.target.value)}
              placeholder="e.g. JSS1"
              className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm font-semibold"
              style={{
                backgroundColor: 'var(--vm-surface-2)',
                borderColor: !activeDraft.className.trim() ? '#dc2626' : 'var(--vm-border)',
                color: 'var(--vm-text)',
              }}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--vm-text-muted)' }}>
              Subject (optional)
            </label>
            <input
              type="text"
              value={activeDraft.subject}
              onChange={(e) => updateActiveDraft((d) => ({ ...d, subject: e.target.value }))}
              placeholder="e.g. Mathematics"
              className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm"
              style={{
                backgroundColor: 'var(--vm-surface-2)',
                borderColor: 'var(--vm-border)',
                color: 'var(--vm-text)',
              }}
            />
          </div>
          <div className="flex flex-col justify-center">
            <span className="text-xs font-semibold" style={{ color: 'var(--vm-text-muted)' }}>
              Questions found
            </span>
            <span className="font-mono-num text-xl font-bold">
              {activeDraft.questions.length}{' '}
              <span className="text-sm font-normal" style={{ color: 'var(--vm-text-muted)' }}>
                {nums.length > 0 ? `(Q${minQ} – Q${maxQ})` : '(none)'}
              </span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  `${tempClassKey.className || 'answer-key'}.md`,
                  exportClassToMarkdown(tempClassKey),
                  'text/markdown;charset=utf-8',
                )
              }
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold"
              style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
            >
              <Download className="h-4 w-4" />
              .md
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  `${tempClassKey.className || 'answer-key'}.json`,
                  exportClassToJson(tempClassKey),
                  'application/json;charset=utf-8',
                )
              }
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold"
              style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
            >
              <Download className="h-4 w-4" />
              .json
            </button>
          </div>
        </div>

        {/* Conflict resolution when class already exists */}
        {isConflict && (
          <div
            className="rounded-xl border p-4"
            style={{ backgroundColor: 'var(--vm-primary-soft)', borderColor: 'var(--vm-primary)' }}
          >
            <div className="mb-2 flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                "{normaliseClassLabel(activeDraft.className)}" already exists in your saved classes.
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {(['replace', 'merge', 'cancel'] as ConflictResolution[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() =>
                    setConflicts((prev) => ({ ...prev, [activeDraft.draftId]: opt }))
                  }
                  className={`min-h-[44px] rounded-lg border px-3.5 py-2 text-sm font-semibold capitalize ${
                    conflictChoice === opt ? 'vm-chip-active' : ''
                  }`}
                  style={
                    conflictChoice === opt
                      ? undefined
                      : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface)' }
                  }
                >
                  {opt === 'replace' ? 'Replace existing' : opt === 'merge' ? 'Merge questions' : 'Cancel import'}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Warnings: Missing numbers, Duplicates, Unreadable lines */}
        {(activeDraft.missingNumbers.length > 0 ||
          activeDraft.duplicates.length > 0 ||
          activeDraft.unreadableLines.length > 0) && (
          <div className="space-y-3">
            {activeDraft.missingNumbers.length > 0 && (
              <div
                className="rounded-xl border p-3.5 text-sm"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: '#d97706' }}
              >
                <div className="flex items-center gap-2 font-semibold text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Missing question numbers ({activeDraft.missingNumbers.length}):{' '}
                    <span className="font-mono-num">
                      {activeDraft.missingNumbers.slice(0, 20).join(', ')}
                      {activeDraft.missingNumbers.length > 20 ? '…' : ''}
                    </span>
                  </span>
                </div>
              </div>
            )}

            {activeDraft.duplicates.length > 0 && (
              <div
                className="rounded-xl border p-3.5 text-sm"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: '#d97706' }}
              >
                <div className="mb-2 flex items-center gap-2 font-semibold text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Duplicate question numbers found — choose which answer to keep:</span>
                </div>
                <div className="space-y-2">
                  {activeDraft.duplicates.map((dup) => (
                    <div
                      key={dup.number}
                      className="flex flex-wrap items-center gap-2 rounded-lg border p-2.5"
                      style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                    >
                      <span className="font-mono-num font-bold">Q{dup.number}:</span>
                      {dup.occurrences.map((occ, idx) => (
                        <button
                          key={occ.id}
                          type="button"
                          onClick={() => handleSelectDuplicate(dup.number, idx)}
                          className={`min-h-[40px] rounded-md border px-3 py-1.5 text-xs font-semibold ${
                            dup.selectedIndex === idx ? 'vm-chip-active' : ''
                          }`}
                          style={
                            dup.selectedIndex === idx
                              ? undefined
                              : { borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface)' }
                          }
                        >
                          Keep {formatAnswerDisplay(occ.answer)} (line #{idx + 1})
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeDraft.unreadableLines.length > 0 && (
              <div
                className="rounded-xl border p-3.5 text-sm"
                style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
              >
                <p className="mb-1.5 font-semibold" style={{ color: 'var(--vm-text-muted)' }}>
                  Lines the parser could not understand ({activeDraft.unreadableLines.length}):
                </p>
                <ul className="max-h-32 space-y-1 overflow-y-auto font-mono-num text-xs" style={{ color: 'var(--vm-text-muted)' }}>
                  {activeDraft.unreadableLines.map((line, i) => (
                    <li key={i} className="truncate rounded px-2 py-1" style={{ backgroundColor: 'var(--vm-surface-2)' }}>
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Add question row */}
        <form
          onSubmit={handleAddQuestion}
          className="flex flex-wrap items-end gap-3 rounded-xl border p-3.5"
          style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
        >
          <div className="w-28">
            <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--vm-text-muted)' }}>
              Question no.
            </label>
            <input
              type="number"
              min={1}
              value={newQNum}
              onChange={(e) => setNewQNum(e.target.value)}
              placeholder="e.g. 6"
              className="min-h-[44px] w-full rounded-lg border px-3 py-2 font-mono-num text-sm"
              style={{ backgroundColor: 'var(--vm-surface-2)', borderColor: 'var(--vm-border)', color: 'var(--vm-text)' }}
            />
          </div>
          <div className="min-w-[160px] flex-1">
            <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--vm-text-muted)' }}>
              Correct option(s)
            </label>
            <input
              type="text"
              value={newQAns}
              onChange={(e) => setNewQAns(e.target.value)}
              placeholder="e.g. A, B or C, ANY"
              className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm"
              style={{ backgroundColor: 'var(--vm-surface-2)', borderColor: 'var(--vm-border)', color: 'var(--vm-text)' }}
            />
          </div>
          <button
            type="submit"
            className="vm-btn-primary inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold"
          >
            <Plus className="h-4 w-4" />
            Add / Update
          </button>
          {addError && <p className="w-full text-xs font-medium text-red-600 dark:text-red-400">{addError}</p>}
        </form>

        {/* Editable Question List */}
        <div
          className="rounded-xl border"
          style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
        >
          <div className="max-h-[320px] overflow-y-auto p-3">
            {activeDraft.questions.length === 0 ? (
              <p className="py-6 text-center text-sm" style={{ color: 'var(--vm-text-muted)' }}>
                No questions parsed yet. Add questions above or try pasting plain text.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {activeDraft.questions.map((q) => {
                  const isEditing = editingNum === q.number;
                  return (
                    <div
                      key={q.number}
                      className="flex flex-col justify-between rounded-lg border p-2.5"
                      style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
                    >
                      {isEditing ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-bold">
                            <span className="font-mono-num">Q{q.number}</span>
                            <button
                              type="button"
                              onClick={() => setEditingNum(null)}
                              aria-label="Cancel edit"
                              className="p-1"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={editingAnswerText}
                            onChange={(e) => setEditingAnswerText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitEditQuestion(q.number);
                            }}
                            autoFocus
                            className="w-full rounded border px-2 py-1 text-xs font-semibold"
                            style={{
                              backgroundColor: 'var(--vm-surface)',
                              borderColor: 'var(--vm-primary)',
                              color: 'var(--vm-text)',
                            }}
                          />
                          {editError && <p className="text-[11px] text-red-500">{editError}</p>}
                          <button
                            type="button"
                            onClick={() => commitEditQuestion(q.number)}
                            className="vm-btn-primary flex w-full items-center justify-center gap-1 rounded py-1 text-xs font-semibold"
                          >
                            <Check className="h-3 w-3" /> Apply
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono-num text-xs font-semibold" style={{ color: 'var(--vm-text-muted)' }}>
                              Q{q.number}
                            </span>
                            <button
                              type="button"
                              onClick={() => deleteQuestion(q.number)}
                              aria-label={`Delete question ${q.number}`}
                              className="rounded p-1 opacity-70 hover:opacity-100"
                              title="Delete question"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => startEditQuestion(q)}
                            className="mt-1 min-h-[36px] w-full rounded px-2 py-1 text-left font-display text-base font-bold hover:underline"
                            title="Click to edit answer"
                          >
                            {formatAnswerDisplay(q.answer)}
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Save Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
            Source: {activeDraft.sourceName}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {drafts.length > 1 && (
              <button
                type="button"
                onClick={handleSaveAll}
                className="min-h-[44px] rounded-lg border px-4 py-2 text-sm font-semibold"
                style={{ borderColor: 'var(--vm-primary)', color: 'var(--vm-primary)' }}
              >
                Save all valid classes ({drafts.filter((d) => d.className.trim() && d.questions.length > 0).length})
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveSingle}
              disabled={!activeDraft.className.trim() || (activeDraft.questions.length === 0 && conflictChoice !== 'cancel')}
              className="vm-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold disabled:opacity-45"
            >
              <Check className="h-4 w-4" />
              {conflictChoice === 'cancel' ? 'Skip this class' : 'Save class'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // IMPORT / EMPTY STATE SCREEN
  return (
    <div className={isModal ? 'space-y-5' : 'mx-auto w-full max-w-[min(60rem,100%)] space-y-5 py-2'}>
      {!isModal && (
        <div className="space-y-2 text-center">
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl" style={{ textWrap: 'balance' }}>
            Mark objective scripts hands-free
          </h1>
          <p className="mx-auto max-w-2xl text-base" style={{ color: 'var(--vm-text-muted)' }}>
            Import your answer key, choose a class, and hear every correct option spoken aloud at your pace. Everything stays private on your device.
          </p>
        </div>
      )}

      {extractMessages.length > 0 && (
        <div
          className="rounded-xl border p-4 text-sm"
          style={{ backgroundColor: 'var(--vm-surface)', borderColor: '#d97706' }}
        >
          {extractMessages.map((msg, i) => (
            <div key={i} className="flex items-start gap-2 text-amber-700 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{msg}</span>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files?.length) {
              void handleFiles(e.dataTransfer.files);
            }
          }}
          className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition-colors"
          style={{
            borderColor: isDragging ? 'var(--vm-primary)' : 'var(--vm-border)',
            backgroundColor: isDragging ? 'var(--vm-primary-soft)' : 'var(--vm-surface)',
          }}
        >
          <div
            className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl"
            style={{ backgroundColor: 'var(--vm-primary-soft)', color: 'var(--vm-primary)' }}
          >
            <Upload className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-bold">Drop answer key files here</h2>
          <p className="mt-1 text-sm" style={{ color: 'var(--vm-text-muted)' }}>
            Supports multiple files at once (.md, .txt, .csv, .tsv, .json, .docx, text .pdf)
          </p>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".md,.txt,.csv,.tsv,.json,.docx,.pdf,text/plain,text/markdown,text/csv,application/json"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                void handleFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isExtracting}
              onClick={() => fileInputRef.current?.click()}
              className="vm-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold"
            >
              <FolderPlus className="h-4 w-4" />
              {isExtracting ? 'Reading files…' : 'Choose file(s)'}
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors"
              style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
            >
              <Sparkles className="h-4 w-4" />
              Load sample key
            </button>
          </div>
        </div>

        {/* Paste Text Box */}
        <div
          className="flex flex-col rounded-2xl border p-5"
          style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <label htmlFor="vm-paste-box" className="font-display text-base font-bold">
              Or paste answer key text
            </label>
            <span className="text-xs" style={{ color: 'var(--vm-text-muted)' }}>
              Any layout
            </span>
          </div>
          <textarea
            id="vm-paste-box"
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            rows={6}
            placeholder={`Example:\n## JSS1\n1. A\n(2) B\nQ3: B or C\n4 - C\n1-A 2-B 3-C`}
            className="w-full flex-1 rounded-xl border p-3 font-mono-num text-sm"
            style={{
              backgroundColor: 'var(--vm-surface-2)',
              borderColor: 'var(--vm-border)',
              color: 'var(--vm-text)',
            }}
          />
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              disabled={!pastedText.trim()}
              onClick={handleParsePaste}
              className="vm-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-45"
            >
              <FileText className="h-4 w-4" />
              Parse pasted text
            </button>
          </div>
        </div>
      </div>

      {/* Supported Formats Guide */}
      <div
        className="rounded-xl border p-4 text-sm"
        style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
      >
        <h3 className="mb-2 font-display font-bold">Supported formats &amp; tips</h3>
        <div className="grid gap-3 text-xs sm:grid-cols-3" style={{ color: 'var(--vm-text-muted)' }}>
          <div>
            <p className="font-semibold" style={{ color: 'var(--vm-text)' }}>
              Text, Markdown, Word &amp; PDF
            </p>
            <p className="mt-0.5">
              Handles <code className="font-mono-num">1. A</code>, <code className="font-mono-num">(2) B</code>,{' '}
              <code className="font-mono-num">Q3: B or C</code>, tables, and multiple answers per line (<code className="font-mono-num">1-A 2-B 3-C</code>).
            </p>
          </div>
          <div>
            <p className="font-semibold" style={{ color: 'var(--vm-text)' }}>
              Spreadsheets &amp; JSON
            </p>
            <p className="mt-0.5">
              Reads <code className="font-mono-num">.csv</code>, <code className="font-mono-num">.tsv</code> columns (Class, Question, Answer) and <code className="font-mono-num">.json</code> objects or arrays.
            </p>
          </div>
          <div>
            <p className="font-semibold" style={{ color: 'var(--vm-text)' }}>
              Multi-option &amp; Bonus
            </p>
            <p className="mt-0.5">
              Use <code className="font-mono-num">B or C</code>, <code className="font-mono-num">B/C</code>, or <code className="font-mono-num">B &amp; C</code> for two valid options, and <code className="font-mono-num">ANY</code> / <code className="font-mono-num">BONUS</code> when all options are accepted.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
