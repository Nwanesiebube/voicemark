import React from 'react';
import { Keyboard, Volume2, X } from 'lucide-react';

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { key: 'Space', action: 'Play / Pause (or advance in Step mode)' },
  { key: '→', action: 'Next question' },
  { key: '←', action: 'Previous question' },
  { key: 'R', action: 'Repeat current question' },
  { key: 'S', action: 'Stop & reset to start of range' },
  { key: '↑ / ↓', action: 'Increase / decrease voice speed' },
  { key: 'G', action: 'Jump to question number' },
  { key: 'T', action: 'Toggle Light / Dark theme' },
  { key: 'F', action: 'Toggle full screen' },
  { key: 'I', action: 'Toggle immersive view' },
  { key: '?', action: 'Open / close this Help & Shortcuts guide' },
];

export const HelpModal: React.FC<HelpModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vm-help-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-[min(60rem,96vw)] flex-col overflow-hidden rounded-2xl border shadow-xl"
        style={{ backgroundColor: 'var(--vm-bg)', borderColor: 'var(--vm-border)', color: 'var(--vm-text)' }}
      >
        <div
          className="flex items-center justify-between gap-4 border-b px-5 py-3.5"
          style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
        >
          <h2 id="vm-help-title" className="font-display text-lg font-bold sm:text-xl">
            About VoiceMark &amp; Help
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border"
            style={{ borderColor: 'var(--vm-border)', backgroundColor: 'var(--vm-surface-2)' }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5 text-sm">
          {/* Privacy note */}
          <section
            className="rounded-xl border p-4"
            style={{ backgroundColor: 'var(--vm-primary-soft)', borderColor: 'var(--vm-primary)' }}
          >
            <h3 className="font-display text-base font-bold">100% On-Device &amp; Private</h3>
            <p className="mt-1 leading-relaxed">
              VoiceMark runs entirely inside your browser using your device’s built-in speech synthesiser. Your answer keys, classes, and settings are stored locally on your device and are never uploaded anywhere.
            </p>
          </section>

          {/* Keyboard Shortcuts */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Keyboard className="h-4 w-4" style={{ color: 'var(--vm-primary)' }} />
              <h3 className="font-display text-base font-bold">Keyboard shortcuts</h3>
            </div>
            <div
              className="grid gap-2 rounded-xl border p-3 sm:grid-cols-2"
              style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
            >
              {SHORTCUTS.map((s) => (
                <div key={s.key} className="flex items-center justify-between gap-3 py-1">
                  <span style={{ color: 'var(--vm-text-muted)' }}>{s.action}</span>
                  <kbd
                    className="shrink-0 rounded-md border px-2 py-0.5 font-mono-num text-xs font-bold"
                    style={{ backgroundColor: 'var(--vm-surface-2)', borderColor: 'var(--vm-border)' }}
                  >
                    {s.key}
                  </kbd>
                </div>
              ))}
            </div>
          </section>

          {/* Supported Formats & Multi-options */}
          <section className="space-y-2.5">
            <h3 className="font-display text-base font-bold">Supported file formats &amp; multiple correct options</h3>
            <div
              className="space-y-2.5 rounded-xl border p-4 leading-relaxed"
              style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)' }}
            >
              <p>
                <strong>Files accepted:</strong> Markdown (<code className="font-mono-num">.md</code>), plain text (<code className="font-mono-num">.txt</code>), spreadsheets (<code className="font-mono-num">.csv</code>, <code className="font-mono-num">.tsv</code>), JSON (<code className="font-mono-num">.json</code>), Word documents (<code className="font-mono-num">.docx</code>), and text-based PDFs (<code className="font-mono-num">.pdf</code>). Scanned PDF images cannot be read directly — paste or type the answers instead.
              </p>
              <p>
                <strong>Two or more correct answers:</strong> Answers like <code className="font-mono-num">B or C</code>, <code className="font-mono-num">B/C</code>, <code className="font-mono-num">B, C</code>, or <code className="font-mono-num">B &amp; C</code> are stored as multiple accepted options and spoken aloud as <em>"Bee or See"</em> (you can customise the connector word in Settings).
              </p>
              <p>
                <strong>Bonus / Any option:</strong> Writing <code className="font-mono-num">ANY</code>, <code className="font-mono-num">ALL</code>, or <code className="font-mono-num">BONUS</code> marks the question so any option selected by the student is accepted, and speaks <em>"any option is accepted"</em>.
              </p>
            </div>
          </section>

          {/* Getting more voices */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Volume2 className="h-4 w-4" style={{ color: 'var(--vm-primary)' }} />
              <h3 className="font-display text-base font-bold">How to get more voices</h3>
            </div>
            <div
              className="space-y-2 rounded-xl border p-4 text-xs leading-relaxed sm:text-sm"
              style={{ backgroundColor: 'var(--vm-surface)', borderColor: 'var(--vm-border)', color: 'var(--vm-text-muted)' }}
            >
              <p>
                VoiceMark uses the voices installed on your operating system and browser:
              </p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  <strong>Windows:</strong> Open <em>Settings → Time &amp; language → Speech</em> and add extra English voice packs (e.g. UK, US, Nigeria, India), then restart your browser.
                </li>
                <li>
                  <strong>macOS:</strong> Open <em>System Settings → Accessibility → Spoken Content → System Voice → Manage Voices</em> to download enhanced voices.
                </li>
                <li>
                  <strong>Android:</strong> Open <em>Settings → Accessibility → Text-to-speech output</em> and install additional voice data under Google Speech Services.
                </li>
                <li>
                  <strong>iPhone / iPad:</strong> Open <em>Settings → Accessibility → Spoken Content → Voices → English</em> and download enhanced voices.
                </li>
              </ul>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
