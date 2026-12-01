import { formatUnits } from "viem";

/** Decimal amount input with a unit and a MAX shortcut. The parent holds the
 * raw string (parseAmount turns it into a 6-decimals bigint). */
export function AmountInput({
  value,
  onChange,
  unit,
  max,
  placeholder = "0.00",
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  unit: string;
  max?: bigint;
  placeholder?: string;
  label?: string;
}) {
  return (
    <div className="amount">
      <input
        aria-label={label ?? `Amount in ${unit}`}
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className="amount-unit">{unit}</span>
      {max !== undefined && max > 0n && (
        <button type="button" className="max-btn" onClick={() => onChange(formatUnits(max, 6))}>
          Max
        </button>
      )}
    </div>
  );
}
