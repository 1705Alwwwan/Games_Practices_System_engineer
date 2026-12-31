import React, { useRef } from 'react';
import { Trash2, X } from 'lucide-react';

export const SHELL_QUICK_KEYS = [
  '-',
  '--',
  '/',
  '|',
  '\\',
  ':',
  '=',
  '_',
  '"',
  "'",
  '~',
  '*',
  '$',
];

export interface ShellCommandInputProps {
  commands: string[];
  draft: string;
  onChangeCommands: (next: string[]) => void;
  onChangeDraft: (next: string) => void;
  promptSymbol?: string;
  disabled?: boolean;
  hideInputWhenDisabled?: boolean;
  clearAllOnClear?: boolean;
  inputId?: string;
  placeholderFirst?: string;
  placeholderNext?: string;
  helperText?: React.ReactNode;
  onCtrlEnter?: () => void;
  showQuickKeys?: boolean;
}

export const ShellCommandInput: React.FC<ShellCommandInputProps> = ({
  commands,
  draft,
  onChangeCommands,
  onChangeDraft,
  promptSymbol = '$',
  disabled = false,
  hideInputWhenDisabled = false,
  clearAllOnClear = false,
  inputId,
  placeholderFirst = 'Ketik perintah lalu tekan Enter untuk baris baru...',
  placeholderNext = 'Ketik perintah berikutnya lalu tekan Enter...',
  helperText,
  onCtrlEnter,
  showQuickKeys = true,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const insertQuickKey = (token: string) => {
    const el = inputRef.current;
    if (!el) {
      onChangeDraft(draft + token);
      return;
    }
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    const nextVal = draft.slice(0, start) + token + draft.slice(end);
    onChangeDraft(nextVal);
    requestAnimationFrame(() => {
      el.focus();
      const caret = start + token.length;
      el.setSelectionRange(caret, caret);
    });
  };

  const commitLine = () => {
    if (disabled) return;
    const line = draft.trim();
    if (!line) {
      inputRef.current?.focus();
      return;
    }
    onChangeCommands([...commands, line]);
    onChangeDraft('');
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const removeLine = (index: number) => {
    if (disabled) return;
    onChangeCommands(commands.filter((_, idx) => idx !== index));
    inputRef.current?.focus();
  };

  const editLine = (index: number) => {
    if (disabled) return;
    const target = commands[index];
    if (target === undefined) return;
    const next = commands.filter((_, idx) => idx !== index);
    if (draft.trim()) {
      next.push(draft.trim());
    }
    onChangeCommands(next);
    onChangeDraft(target);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    const pasted = e.clipboardData.getData('text');
    if (!pasted.includes('\n') && !pasted.includes('\r')) return;

    const rawLines = pasted
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (rawLines.length <= 1) return;

    e.preventDefault();
    const el = inputRef.current;
    const start = el?.selectionStart ?? draft.length;
    const end = el?.selectionEnd ?? draft.length;
    const before = draft.slice(0, start).trim();
    const after = draft.slice(end).trim();

    const mergedFirst = before ? `${before} ${rawLines[0]}` : rawLines[0];
    const committed = [
      ...commands,
      mergedFirst,
      ...rawLines.slice(1, rawLines.length - 1),
    ];
    const lastLine = after
      ? `${rawLines[rawLines.length - 1]} ${after}`
      : rawLines[rawLines.length - 1];

    onChangeCommands(committed);
    onChangeDraft(lastLine);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const handleClear = () => {
    onChangeCommands([]);
    if (clearAllOnClear) {
      onChangeDraft('');
    }
    inputRef.current?.focus();
  };

  const canClear =
    !disabled && (commands.length > 0 || (clearAllOnClear && draft.length > 0));
  const shouldShowInput =
    !hideInputWhenDisabled || !disabled || draft.trim().length > 0 || commands.length === 0;

  return (
    <div className="space-y-3">
      {showQuickKeys && (
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs text-slate-400">Tombol Simbol Cepat (Quick-Keys)</span>
            {canClear && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-300 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Bersihkan
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SHELL_QUICK_KEYS.map((keyChar) => (
              <button
                key={keyChar}
                type="button"
                disabled={disabled}
                onClick={() => insertQuickKey(keyChar)}
                className="min-h-[44px] min-w-[42px] px-2.5 rounded-lg border border-slate-700/90 bg-[#151d2c] hover:bg-slate-800 active:scale-95 font-mono text-sm font-semibold text-emerald-300 transition-transform disabled:opacity-40"
              >
                {keyChar}
              </button>
            ))}
            <button
              type="button"
              disabled={disabled || !draft.trim()}
              onClick={commitLine}
              className="min-h-[44px] px-3.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 active:scale-95 font-mono text-xs font-semibold text-emerald-200 transition-transform disabled:opacity-40"
              title="Masukkan perintah ke shell (baris baru)"
            >
              Enter ↵
            </button>
          </div>
        </div>
      )}

      {/* Interactive Multi-Line Shell Buffer */}
      <div
        className="rounded-xl border border-slate-700 bg-[#080b11] p-3 sm:p-3.5 space-y-2 focus-within:border-emerald-500 transition-colors"
        onClick={() => {
          if (!disabled) inputRef.current?.focus();
        }}
      >
        {commands.length > 0 && (
          <div className="space-y-1.5 pb-1.5 border-b border-slate-800/80">
            {commands.map((cmd, idx) => (
              <div
                key={`${idx}-${cmd}`}
                className="group flex items-start justify-between gap-2 font-mono text-sm"
              >
                <button
                  type="button"
                  disabled={disabled}
                  onClick={(e) => {
                    e.stopPropagation();
                    editLine(idx);
                  }}
                  title={disabled ? undefined : 'Klik untuk mengedit baris ini'}
                  className="flex items-start gap-2.5 text-left min-w-0 flex-1 text-slate-200 hover:text-white disabled:hover:text-slate-200"
                >
                  <span className="font-bold text-emerald-500/80 select-none shrink-0">
                    {promptSymbol}
                  </span>
                  <span className="break-all">{cmd}</span>
                </button>
                {!disabled && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeLine(idx);
                    }}
                    className="text-slate-500 hover:text-rose-400 p-1 shrink-0"
                    aria-label="Hapus baris perintah"
                    title="Hapus baris ini"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {shouldShowInput && (
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-sm font-bold text-emerald-400 select-none shrink-0">
              {promptSymbol}
            </span>
            <input
              ref={inputRef}
              id={inputId}
              type="text"
              value={draft}
              onChange={(e) => onChangeDraft(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (e.ctrlKey || e.metaKey) {
                    onCtrlEnter?.();
                  } else {
                    commitLine();
                  }
                }
              }}
              disabled={disabled}
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="enter"
              placeholder={commands.length > 0 ? placeholderNext : placeholderFirst}
              className="w-full min-h-[40px] bg-transparent font-mono text-sm sm:text-base text-slate-100 placeholder:text-slate-600 focus:outline-none"
            />
          </div>
        )}
      </div>

      {!disabled && helperText && <p className="text-xs text-slate-500">{helperText}</p>}
    </div>
  );
};
