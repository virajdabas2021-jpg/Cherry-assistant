import { useState, useRef, useEffect } from 'react';
import { Delete, X } from 'lucide-react';

interface CalculatorWidgetProps {
  open: boolean;
  onClose: () => void;
}

export function CalculatorWidget({ open, onClose }: CalculatorWidgetProps) {
  const [display, setDisplay] = useState('0');
  const [storedValue, setStoredValue] = useState<number | null>(null);
  const [operator, setOperator] = useState<'+' | '-' | '×' | '÷' | null>(null);
  const [resetNext, setResetNext] = useState(false);
  const [expression, setExpression] = useState('');
  const [pos, setPos] = useState({ x: 36, y: 88 });
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      setPos({
        x: Math.max(12, Math.min(window.innerWidth - 296, dragRef.current.originX + dx)),
        y: Math.max(68, Math.min(window.innerHeight - 390, dragRef.current.originY + dy)),
      });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [open]);

  if (!open) return null;

  const inputDigit = (digit: string) => {
    if (resetNext || display === '0') {
      setDisplay(digit);
      setResetNext(false);
    } else if (display.length < 12) {
      setDisplay(display + digit);
    }
  };

  const inputDot = () => {
    if (resetNext) {
      setDisplay('0.');
      setResetNext(false);
      return;
    }
    if (!display.includes('.')) {
      setDisplay(display + '.');
    }
  };

  const compute = (a: number, b: number, op: '+' | '-' | '×' | '÷'): number => {
    if (op === '+') return a + b;
    if (op === '-') return a - b;
    if (op === '×') return a * b;
    return b === 0 ? NaN : a / b;
  };

  const formatNum = (val: number): string => {
    if (!Number.isFinite(val)) return 'Error';
    return String(Number(val.toPrecision(10)));
  };

  const chooseOperator = (nextOp: '+' | '-' | '×' | '÷') => {
    const current = parseFloat(display);
    if (storedValue !== null && operator && !resetNext) {
      const result = compute(storedValue, current, operator);
      setStoredValue(result);
      setDisplay(formatNum(result));
      setExpression(`${formatNum(result)} ${nextOp}`);
    } else {
      setStoredValue(current);
      setExpression(`${formatNum(current)} ${nextOp}`);
    }
    setOperator(nextOp);
    setResetNext(true);
  };

  const evaluate = () => {
    if (storedValue === null || !operator) return;
    const current = parseFloat(display);
    const result = compute(storedValue, current, operator);
    setExpression(`${formatNum(storedValue)} ${operator} ${formatNum(current)} =`);
    setDisplay(formatNum(result));
    setStoredValue(null);
    setOperator(null);
    setResetNext(true);
  };

  const clearAll = () => {
    setDisplay('0');
    setStoredValue(null);
    setOperator(null);
    setExpression('');
    setResetNext(false);
  };

  const backspace = () => {
    if (resetNext || display.length <= 1 || display === 'Error') {
      setDisplay('0');
      setResetNext(false);
    } else {
      setDisplay(display.slice(0, -1));
    }
  };

  const negate = () => {
    const n = parseFloat(display);
    if (!Number.isNaN(n) && n !== 0) {
      setDisplay(formatNum(-n));
    }
  };

  return (
    <div
      className="fixed z-40 w-[280px] rounded-xl bg-white border border-[#D8DCE3] shadow-[0_20px_50px_-16px_rgba(15,23,42,0.22)] overflow-hidden select-none"
      style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}
      role="dialog"
      aria-label="Calculator"
    >
      <div
        className="flex items-center justify-between px-4 py-2.5 bg-[#F8F9FB] border-b border-[#E6E9EF] cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => {
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            originX: pos.x,
            originY: pos.y,
          };
        }}
      >
        <span className="text-xs font-semibold text-[#111827] tracking-tight">Calculator</span>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md text-[#64748B] hover:text-[#111827] hover:bg-[#EAEDF2] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D12649]"
          aria-label="Close calculator"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-4 pt-4 pb-3 text-right bg-white">
        <div className="h-4 text-xs text-[#64748B] font-mono tabular-nums truncate">{expression}</div>
        <div className="text-3xl font-semibold text-[#111827] font-mono tabular-nums tracking-tight truncate mt-1">
          {display}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1.5 p-3 bg-[#F8F9FB] border-t border-[#E6E9EF]">
        <button type="button" onClick={clearAll} className="h-11 rounded-lg bg-white border border-[#E2E6ED] text-xs font-semibold text-[#B31D3D] hover:bg-[#FDF2F4] transition-colors">
          C
        </button>
        <button type="button" onClick={negate} className="h-11 rounded-lg bg-white border border-[#E2E6ED] text-sm font-medium text-[#334155] hover:bg-[#F1F5F9] transition-colors">
          ±
        </button>
        <button type="button" onClick={backspace} className="h-11 rounded-lg bg-white border border-[#E2E6ED] flex items-center justify-center text-[#334155] hover:bg-[#F1F5F9] transition-colors" aria-label="Backspace">
          <Delete className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => chooseOperator('÷')} className="h-11 rounded-lg bg-[#EFF2F6] text-base font-medium text-[#111827] hover:bg-[#E2E7EE] transition-colors">
          ÷
        </button>

        {['7', '8', '9'].map((d) => (
          <button key={d} type="button" onClick={() => inputDigit(d)} className="h-11 rounded-lg bg-white border border-[#E2E6ED] text-sm font-semibold text-[#111827] font-mono tabular-nums hover:bg-[#F1F5F9] transition-colors">
            {d}
          </button>
        ))}
        <button type="button" onClick={() => chooseOperator('×')} className="h-11 rounded-lg bg-[#EFF2F6] text-base font-medium text-[#111827] hover:bg-[#E2E7EE] transition-colors">
          ×
        </button>

        {['4', '5', '6'].map((d) => (
          <button key={d} type="button" onClick={() => inputDigit(d)} className="h-11 rounded-lg bg-white border border-[#E2E6ED] text-sm font-semibold text-[#111827] font-mono tabular-nums hover:bg-[#F1F5F9] transition-colors">
            {d}
          </button>
        ))}
        <button type="button" onClick={() => chooseOperator('-')} className="h-11 rounded-lg bg-[#EFF2F6] text-base font-medium text-[#111827] hover:bg-[#E2E7EE] transition-colors">
          −
        </button>

        {['1', '2', '3'].map((d) => (
          <button key={d} type="button" onClick={() => inputDigit(d)} className="h-11 rounded-lg bg-white border border-[#E2E6ED] text-sm font-semibold text-[#111827] font-mono tabular-nums hover:bg-[#F1F5F9] transition-colors">
            {d}
          </button>
        ))}
        <button type="button" onClick={() => chooseOperator('+')} className="h-11 rounded-lg bg-[#EFF2F6] text-base font-medium text-[#111827] hover:bg-[#E2E7EE] transition-colors">
          +
        </button>

        <button type="button" onClick={() => inputDigit('0')} className="col-span-2 h-11 rounded-lg bg-white border border-[#E2E6ED] text-sm font-semibold text-[#111827] font-mono tabular-nums hover:bg-[#F1F5F9] transition-colors">
          0
        </button>
        <button type="button" onClick={inputDot} className="h-11 rounded-lg bg-white border border-[#E2E6ED] text-sm font-semibold text-[#111827] font-mono hover:bg-[#F1F5F9] transition-colors">
          .
        </button>
        <button type="button" onClick={evaluate} className="h-11 rounded-lg bg-[#D12649] text-base font-semibold text-white hover:bg-[#B31D3D] transition-colors">
          =
        </button>
      </div>
    </div>
  );
}
