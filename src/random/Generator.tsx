import { useId, useState, type ReactNode } from "react";
import { Output, Tabs } from "../cipher/components/Fields";
import type { Messages } from "./i18n";
import {
  BIT_SIZES,
  CHARSETS,
  ENCODINGS,
  MAX_BITS,
  MAX_COUNT,
  MAX_PASSWORD_LENGTH,
  passwordBits,
  randomEncoded,
  randomPassword,
  uuidV4,
  type CharsetId,
  type Encoding,
} from "./random";

const ENCODING_LABELS: Record<Encoding, string> = {
  hex: "Hex",
  HEX: "HEX",
  base64: "Base64",
  base64nopad: "Base64 (no padding)",
  base64url: "Base64URL",
  base32: "Base32",
  base58: "Base58",
};

const SET_IDS = Object.keys(CHARSETS) as CharsetId[];

const inRange = (text: string, min: number, max: number) => /^\d+$/.test(text) && Number(text) >= min && Number(text) <= max;

export function Generator({ m }: { m: Messages }) {
  const [tab, setTab] = useState("bytes");
  const tabs = [
    { id: "bytes", label: m.tabBytes, content: <Bytes m={m} /> },
    { id: "uuid", label: m.tabUuid, content: <Uuid m={m} /> },
    { id: "password", label: m.tabPassword, content: <Password m={m} /> },
  ];
  return <Tabs label={m.typeLabel} tabs={tabs} active={tab} onChange={setTab} className="c-modes" />;
}

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  const id = useId();
  return (
    <div className="c-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="r-input" value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </div>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="c-field r-narrow">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="r-input" type="text" inputMode="numeric" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/**
 * The count box, the generate button and the result, shared by the three tabs. `settings` names what the result was
 * made with: once it differs, the result is no longer shown, so it never sits next to settings it does not match.
 */
function Batch({ m, make, settings, error }: { m: Messages; make: () => string; settings: string; error?: string }) {
  const [count, setCount] = useState("1");
  const [result, setResult] = useState({ settings: "", text: "" });
  const problem = error || (inRange(count, 1, MAX_COUNT) ? "" : m.badCount(MAX_COUNT));
  const current = `${settings}/${count}`;
  if (result.text && result.settings !== current) setResult({ settings: "", text: "" });
  const text = result.settings === current ? result.text : "";
  return (
    <>
      <div className="r-controls">
        <NumberField label={m.countLabel} value={count} onChange={setCount} />
      </div>
      {problem && <p role="alert" className="c-error">{problem}</p>}
      <button
        type="button"
        className="c-primary"
        disabled={!!problem}
        onClick={() => setResult({ settings: current, text: Array.from({ length: Number(count) }, make).join("\n") })}
      >
        {m.generate}
      </button>
      <Output label={m.resultLabel} value={text} m={m} rows={Math.min(12, Math.max(3, text.split("\n").length))} />
    </>
  );
}

function Bytes({ m }: { m: Messages }) {
  const [size, setSize] = useState("256");
  const [custom, setCustom] = useState("1024");
  const [encoding, setEncoding] = useState<Encoding>("hex");
  const chosen = size === "custom" ? custom : size;
  const ok = inRange(chosen, 8, MAX_BITS) && Number(chosen) % 8 === 0;
  const bits = Number(chosen);
  return (
    <>
      <div className="r-controls">
        <Select label={m.bitsLabel} value={size} onChange={setSize}>
          {BIT_SIZES.map((b) => (
            <option key={b} value={b}>
              {m.bitsOption(b)}
            </option>
          ))}
          <option value="custom">{m.bitsCustom}</option>
        </Select>
        {size === "custom" && <NumberField label={m.customBitsLabel} value={custom} onChange={setCustom} />}
        <Select label={m.encodingLabel} value={encoding} onChange={(v) => setEncoding(v as Encoding)}>
          {ENCODINGS.map((e) => (
            <option key={e} value={e}>
              {ENCODING_LABELS[e]}
            </option>
          ))}
        </Select>
      </div>
      {ok && bits < 128 && <p className="c-warn">{m.weakEntropy}</p>}
      <Batch m={m} make={() => randomEncoded(bits, encoding)} settings={`${chosen}/${encoding}`} error={ok ? "" : m.badBits(MAX_BITS)} />
    </>
  );
}

function Uuid({ m }: { m: Messages }) {
  return (
    <>
      <p className="c-hint">UUID v4 · {m.entropy(122)}</p>
      <Batch m={m} make={uuidV4} settings="uuid" />
    </>
  );
}

function Password({ m }: { m: Messages }) {
  const [length, setLength] = useState("24");
  const [sets, setSets] = useState<CharsetId[]>(SET_IDS);
  const labels: Record<CharsetId, string> = { lower: m.setLower, upper: m.setUpper, digits: m.setDigits, symbols: m.setSymbols };
  const lengthOk = inRange(length, 1, MAX_PASSWORD_LENGTH);
  const error = !lengthOk ? m.badLength(MAX_PASSWORD_LENGTH) : sets.length === 0 ? m.noSets : "";
  const bits = error ? 0 : passwordBits(Number(length), sets);
  return (
    <>
      <div className="r-controls">
        <NumberField label={m.lengthLabel} value={length} onChange={setLength} />
      </div>
      <div role="group" aria-label={m.setsLabel}>
        {SET_IDS.map((id) => {
          const on = sets.includes(id);
          return (
            <button
              key={id}
              type="button"
              role="checkbox"
              aria-checked={on}
              className="c-switch r-set"
              onClick={() => setSets(SET_IDS.filter((s) => (s === id ? !on : sets.includes(s))))}
            >
              <span className="c-switch-box" aria-hidden="true">{on ? "✓" : ""}</span>
              {labels[id]}
            </button>
          );
        })}
      </div>
      {!error && <p className="c-hint">{m.entropy(bits)}</p>}
      {!error && bits < 128 && <p className="c-warn">{m.weakEntropy}</p>}
      <Batch m={m} make={() => randomPassword(Number(length), sets)} settings={`${length}/${sets.join()}`} error={error} />
    </>
  );
}
