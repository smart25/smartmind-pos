import React, { useEffect, useRef, useState } from 'react';
import { Delete, Keyboard, X, ArrowBigUp, Check } from 'lucide-react';

const EDITABLE_INPUT_TYPES = new Set([
  '',
  'text',
  'email',
  'password',
  'number',
  'search',
  'tel',
  'url',
]);

function isEditableElement(
  el: EventTarget | null
): el is HTMLInputElement | HTMLTextAreaElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLTextAreaElement) {
    return !el.readOnly && !el.disabled;
  }
  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase();
    return EDITABLE_INPUT_TYPES.has(type) && !el.readOnly && !el.disabled;
  }
  return false;
}

function setNativeInputValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  nextValue: string
) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor && descriptor.set) {
    descriptor.set.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

const QWERTY_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', '@', '.'],
];

const SYMBOL_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['!', '@', '#', '$', '%', '^', '&', '*', '(', ')'],
  ['-', '_', '+', '=', '/', ':', ';', '?', ','],
  ['.com', '@gmail.com', '.net', '.', '_'],
];

const NUMPAD_ROWS = [
  ['7', '8', '9'],
  ['4', '5', '6'],
  ['1', '2', '3'],
  ['00', '0', '.'],
];

export const TouchKeyboardOverlay: React.FC = () => {
  const [hasTouchDevice, setHasTouchDevice] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.maxTouchPoints > 0 : false
  );
  const [builtInOpen, setBuiltInOpen] = useState<boolean>(false);
  const [shiftActive, setShiftActive] = useState<boolean>(false);
  const [mode, setMode] = useState<'alpha' | 'symbols' | 'numpad'>('alpha');

  const activeInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(
    null
  );
  const lastNativeTriggerRef = useRef<number>(0);

  useEffect(() => {
    const handlePointerOrTouch = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      setHasTouchDevice(true);

      const target = e.target;
      if (!isEditableElement(target)) return;

      activeInputRef.current = target;
      const inputType =
        target instanceof HTMLInputElement
          ? (target.type || 'text').toLowerCase()
          : 'text';
      if (inputType === 'number' || inputType === 'tel') {
        setMode('numpad');
      } else {
        setMode('alpha');
      }

      // Trigger native Windows Touch Keyboard (TabTip.exe) when running in Electron
      const desktopApi = window.smartmindDesktopApi;
      if (desktopApi?.openTouchKeyboard) {
        const now = Date.now();
        if (now - lastNativeTriggerRef.current < 450) return;
        lastNativeTriggerRef.current = now;

        void desktopApi.openTouchKeyboard().then((res) => {
          // If native TabTip.exe is unavailable or failed to open, fall back to built-in keyboard
          if (!res?.opened) {
            setBuiltInOpen(true);
          }
        });
      }
    };

    const handleFocusIn = (e: FocusEvent) => {
      if (isEditableElement(e.target)) {
        activeInputRef.current = e.target;
        const inputType =
          e.target instanceof HTMLInputElement
            ? (e.target.type || 'text').toLowerCase()
            : 'text';
        if (builtInOpen) {
          setMode(
            inputType === 'number' || inputType === 'tel' ? 'numpad' : 'alpha'
          );
        }
      }
    };

    document.addEventListener('pointerdown', handlePointerOrTouch, true);
    document.addEventListener('focusin', handleFocusIn, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerOrTouch, true);
      document.removeEventListener('focusin', handleFocusIn, true);
    };
  }, [builtInOpen]);

  const insertText = (text: string) => {
    const el = activeInputRef.current;
    if (!el) return;
    el.focus();
    const currentVal = el.value || '';
    const isNumberType =
      el instanceof HTMLInputElement && el.type.toLowerCase() === 'number';

    if (isNumberType) {
      if (text === '.' && currentVal.includes('.')) return;
      setNativeInputValue(el, `${currentVal}${text}`);
      return;
    }

    const start = el.selectionStart ?? currentVal.length;
    const end = el.selectionEnd ?? currentVal.length;
    const next =
      currentVal.slice(0, start) + text + currentVal.slice(end);
    setNativeInputValue(el, next);
    try {
      const caret = start + text.length;
      el.setSelectionRange(caret, caret);
    } catch {
      // Ignore selectionRange errors on email/number inputs
    }
    if (shiftActive) setShiftActive(false);
  };

  const handleBackspace = () => {
    const el = activeInputRef.current;
    if (!el) return;
    el.focus();
    const currentVal = el.value || '';
    if (!currentVal) return;

    const isNumberType =
      el instanceof HTMLInputElement && el.type.toLowerCase() === 'number';
    if (isNumberType) {
      setNativeInputValue(el, currentVal.slice(0, -1));
      return;
    }

    const start = el.selectionStart ?? currentVal.length;
    const end = el.selectionEnd ?? currentVal.length;
    if (start !== end) {
      const next = currentVal.slice(0, start) + currentVal.slice(end);
      setNativeInputValue(el, next);
      try {
        el.setSelectionRange(start, start);
      } catch {
        // ignore
      }
    } else if (start > 0) {
      const next = currentVal.slice(0, start - 1) + currentVal.slice(start);
      setNativeInputValue(el, next);
      try {
        el.setSelectionRange(start - 1, start - 1);
      } catch {
        // ignore
      }
    }
  };

  const handleClear = () => {
    const el = activeInputRef.current;
    if (!el) return;
    el.focus();
    setNativeInputValue(el, '');
  };

  const keepFocus = (e: React.SyntheticEvent) => {
    e.preventDefault();
  };

  const isElectronDesktop = Boolean(window.smartmindDesktopApi?.isElectron);
  if (!hasTouchDevice && !isElectronDesktop && !builtInOpen) {
    return null;
  }

  return (
    <>
      {/* Subtle bottom-right Touch Keyboard toggle button (visible on touch / Electron POS terminals) */}
      {!builtInOpen && (hasTouchDevice || isElectronDesktop) && (
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => {
            if (window.smartmindDesktopApi?.openTouchKeyboard && !builtInOpen) {
              setBuiltInOpen(true);
            } else {
              setBuiltInOpen(true);
            }
          }}
          title="Open On-Screen Touch Keyboard"
          aria-label="Open On-Screen Touch Keyboard"
          className="fixed bottom-4 right-4 z-[70] p-3 rounded-full bg-slate-900/90 hover:bg-emerald-600 text-white shadow-lg border border-slate-700 transition-colors cursor-pointer"
        >
          <Keyboard className="w-5 h-5" />
        </button>
      )}

      {/* Built-in On-Screen Touch Keyboard Overlay */}
      {builtInOpen && (
        <div
          onMouseDown={keepFocus}
          className="fixed inset-x-0 bottom-0 z-[80] bg-slate-900/98 border-t border-slate-700 shadow-2xl p-2.5 sm:p-3 select-none"
        >
          <div className="max-w-3xl mx-auto space-y-1.5">
            <div className="flex items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={() => setMode('alpha')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                    mode === 'alpha'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  ABC
                </button>
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={() => setMode('symbols')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                    mode === 'symbols'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  #+=
                </button>
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={() => setMode('numpad')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                    mode === 'numpad'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  123
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={handleClear}
                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={() => setBuiltInOpen(false)}
                  className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Done</span>
                </button>
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={() => setBuiltInOpen(false)}
                  aria-label="Close keyboard"
                  className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {mode === 'numpad' ? (
              <div className="max-w-xs mx-auto space-y-1.5">
                {NUMPAD_ROWS.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-3 gap-1.5">
                    {row.map((key) => (
                      <button
                        key={key}
                        type="button"
                        onMouseDown={keepFocus}
                        onClick={() => insertText(key)}
                        className="py-3 rounded-lg bg-slate-800 hover:bg-slate-700 active:bg-emerald-600 text-white font-mono font-bold text-base cursor-pointer"
                      >
                        {key}
                      </button>
                    ))}
                  </div>
                ))}
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={handleBackspace}
                  className="w-full py-2.5 rounded-lg bg-rose-900/70 hover:bg-rose-800 text-rose-100 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Delete className="w-4 h-4" />
                  <span>Backspace</span>
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                {(mode === 'alpha' ? QWERTY_ROWS : SYMBOL_ROWS).map(
                  (row, rIdx) => (
                    <div
                      key={rIdx}
                      className="flex items-center justify-center gap-1 sm:gap-1.5"
                    >
                      {mode === 'alpha' && rIdx === 3 && (
                        <button
                          type="button"
                          onMouseDown={keepFocus}
                          onClick={() => setShiftActive((s) => !s)}
                          className={`px-3 py-2.5 rounded-lg font-bold text-xs flex items-center justify-center cursor-pointer ${
                            shiftActive
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-700 text-slate-200'
                          }`}
                          title="Shift"
                        >
                          <ArrowBigUp className="w-4 h-4" />
                        </button>
                      )}
                      {row.map((rawKey) => {
                        const label =
                          mode === 'alpha' && shiftActive && rawKey.length === 1
                            ? rawKey.toUpperCase()
                            : rawKey;
                        return (
                          <button
                            key={rawKey}
                            type="button"
                            onMouseDown={keepFocus}
                            onClick={() => insertText(label)}
                            className="flex-1 min-w-[28px] max-w-[78px] py-2.5 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 active:bg-emerald-600 text-white font-semibold text-sm cursor-pointer"
                          >
                            {label}
                          </button>
                        );
                      })}
                      {rIdx === 3 && (
                        <button
                          type="button"
                          onMouseDown={keepFocus}
                          onClick={handleBackspace}
                          className="px-3 py-2.5 rounded-lg bg-rose-900/70 hover:bg-rose-800 text-rose-100 font-semibold text-xs flex items-center justify-center cursor-pointer"
                          title="Backspace"
                        >
                          <Delete className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )
                )}

                <div className="flex items-center justify-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onMouseDown={keepFocus}
                    onClick={() => insertText('@gmail.com')}
                    className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 font-mono text-xs font-semibold cursor-pointer"
                  >
                    @gmail.com
                  </button>
                  <button
                    type="button"
                    onMouseDown={keepFocus}
                    onClick={() => insertText(' ')}
                    className="flex-1 max-w-sm py-2 rounded-lg bg-slate-800 hover:bg-slate-700 active:bg-emerald-600 text-slate-300 text-xs font-semibold cursor-pointer"
                  >
                    Space
                  </button>
                  <button
                    type="button"
                    onMouseDown={keepFocus}
                    onClick={() => insertText('.com')}
                    className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-xs font-semibold cursor-pointer"
                  >
                    .com
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
