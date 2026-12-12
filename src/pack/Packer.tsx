import { useEffect, useRef, useState } from "react";
import type { Messages } from "./i18n";
import { COMPRESSION_LEVELS, MAX_TOTAL_BYTES, packZip, unpackZip, type CompressionLevel, type UnpackedEntry } from "./crypto/zipAes";
import { Field, Tabs } from "../cipher/components/Fields";
import { FilePicker } from "../cipher/components/FileCrypto";
import { formatBytes } from "../cipher/formatBytes";
import { errorText } from "../cipher/components/errorText";
import { estimateBits, isWeak } from "../cipher/crypto/strength";
import { downloadBlob } from "../cipher/output";
import { useFileDrop } from "../cipher/useFileDrop";
import { ACTIVITY_EVENT } from "../cipher/wipe";

type Tab = "pack" | "unpack";

export function Packer({ m }: { m: Messages }) {
  const [tab, setTab] = useState<Tab>("pack");
  const tabs = [
    { id: "pack", label: m.tabPack, content: <PackTab m={m} /> },
    { id: "unpack", label: m.tabUnpack, content: <UnpackTab m={m} /> },
  ];
  return (
    <section>
      <Tabs label={m.packModule} tabs={tabs} active={tab} onChange={(t) => setTab(t as Tab)} />
    </section>
  );
}

/** Busy flag, progress and error of one operation; a running one is stopped when the tab goes away. */
function useJob(m: Messages) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const run = async (work: (o: { signal: AbortSignal; onProgress: (done: number, total: number) => void }) => Promise<void>) => {
    controller.current?.abort();
    const ctl = new AbortController();
    controller.current = ctl;
    setError("");
    setProgress(0);
    setBusy(true);
    window.dispatchEvent(new Event(ACTIVITY_EVENT));
    try {
      await work({
        signal: ctl.signal,
        onProgress: (done, total) => {
          setProgress(total > 0 ? Math.floor((done / total) * 100) : 100);
          window.dispatchEvent(new Event(ACTIVITY_EVENT));
        },
      });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError(errorText(e, m));
    } finally {
      if (controller.current === ctl) setBusy(false);
    }
  };
  return { busy, progress, error, run };
}

function Status({ m, busy, progress, error }: { m: Messages; busy: boolean; progress: number; error: string }) {
  return (
    <>
      {busy && (
        <p role="status" className="c-hint">
          {m.packWorking(progress)}
        </p>
      )}
      {error && (
        <p role="alert" className="c-error">
          {error}
        </p>
      )}
    </>
  );
}

const ALREADY_COMPRESSED = /\.(zip|rar|7z|gz|bz2|xz|zst|jpe?g|png|gif|webp|avif|heic|mp3|m4a|aac|ogg|opus|flac|mp4|m4v|mov|mkv|webm|avi|pdf|docx|xlsx|pptx|epub|apk|jar)$/i;

function mostlyCompressed(files: File[]): boolean {
  const total = files.reduce((n, f) => n + f.size, 0);
  if (total === 0) return false;
  const packed = files.filter((f) => ALREADY_COMPRESSED.test(f.name)).reduce((n, f) => n + f.size, 0);
  return packed / total >= 0.8;
}

function levelName(m: Messages, level: CompressionLevel): string {
  return level === 0 ? m.levelStore : level === 1 ? m.levelFast : level === 6 ? m.levelNormal : m.levelBest;
}

function PackTab({ m }: { m: Messages }) {
  const [encrypt, setEncrypt] = useState(true);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [level, setLevel] = useState<CompressionLevel>(6);
  const [out, setOut] = useState<{ blob: Blob; count: number; saved: number; encrypted: boolean } | null>(null);
  const revision = useRef(0);
  const job = useJob(m);
  const root = useRef<HTMLDivElement>(null);
  const touch = () => {
    revision.current++;
    setOut(null);
  };
  const dragging = useFileDrop(root, (f) => {
    touch();
    setFiles((prev) => [...prev, ...f]);
  });
  const total = files.reduce((n, f) => n + f.size, 0);
  const tooBig = total > MAX_TOTAL_BYTES;
  const mismatch = encrypt && pw !== pw2;
  const go = () => {
    if (files.length === 0 || mismatch || tooBig || (encrypt && pw === "")) return;
    const startedAt = revision.current;
    setOut(null);
    return job.run(async (o) => {
      const blob = await packZip(files, encrypt ? pw : null, { level, ...o });
      if (revision.current === startedAt) {
        setOut({ blob, count: files.length, saved: total > 0 ? Math.max(0, Math.floor((1 - blob.size / total) * 100)) : 0, encrypted: encrypt });
      }
    });
  };
  const sizeId = "pack-level";
  return (
    <div ref={root} className={dragging ? "c-drop c-dragging p-pane" : "c-drop p-pane"}>
      <p className="c-intro">{m.packIntro}</p>
      <div className="p-block">
        <button
          type="button"
          role="switch"
          aria-checked={encrypt}
          className="c-switch"
          onClick={() => {
            touch();
            setEncrypt((v) => !v);
          }}
        >
          <span className="c-switch-box" aria-hidden="true">{encrypt ? "✓" : ""}</span>
          {m.encryptSwitch}
        </button>
        <div className="c-hint">{encrypt ? m.encryptOn : m.encryptOff}</div>
      </div>
      {encrypt && (
        <>
          <Field label={m.password} value={pw} onChange={(v) => { touch(); setPw(v); }} m={m} secret singleLine />
          {pw && (
            <p role="status" className={isWeak(pw) ? "c-error" : "c-hint"}>
              {isWeak(pw) ? m.strengthWeak(estimateBits(pw)) : m.strengthOk(estimateBits(pw))}
            </p>
          )}
          <Field label={m.passwordRepeat} value={pw2} onChange={(v) => { touch(); setPw2(v); }} m={m} secret singleLine />
        </>
      )}
      <div className="p-dropzone">
        <FilePicker m={m} files={files} multiple onPick={(f) => { touch(); setFiles(f); }} />
        <div className="c-hint">{m.dropHint}</div>
      </div>
      {tooBig && (
        <p role="alert" className="c-error">
          {m.tooBig(formatBytes(MAX_TOTAL_BYTES))}
        </p>
      )}
      <div className="c-field p-block p-level">
        <label htmlFor={sizeId}>{m.levelLabel}</label>
        <select
          id={sizeId}
          className="c-select"
          value={level}
          onChange={(e) => {
            touch();
            setLevel(Number(e.target.value) as CompressionLevel);
          }}
        >
          {COMPRESSION_LEVELS.map((l) => (
            <option key={l} value={l}>
              {levelName(m, l)}
            </option>
          ))}
        </select>
        <div className="c-hint">{m.levelHint}</div>
        {level !== 0 && mostlyCompressed(files) && (
          <p role="note" className="c-warn">
            {m.precompressed}
          </p>
        )}
      </div>
      <button type="button" className="c-primary p-go" disabled={job.busy || files.length === 0 || (encrypt && pw === "") || mismatch || tooBig} onClick={go}>
        {m.packBtn}
      </button>
      {mismatch && pw2 !== "" && (
        <p role="alert" className="c-error">
          {m.mismatch}
        </p>
      )}
      <Status m={m} busy={job.busy} progress={job.progress} error={job.error} />
      {out && (
        <div className="c-field c-output p-result">
          <p role="status" className="c-hint">
            {m.packDone(out.count, formatBytes(out.blob.size), out.saved)}
          </p>
          <div className="c-actions">
            <button type="button" onClick={() => downloadBlob(out.encrypted ? "encrypted.zip" : "files.zip", out.blob)}>
              {out.encrypted ? m.downloadZip : m.downloadPlainZip}
            </button>
          </div>
          {out.encrypted && <div className="c-hint">{m.keepNames}</div>}
        </div>
      )}
    </div>
  );
}

function UnpackTab({ m }: { m: Messages }) {
  const [pw, setPw] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [out, setOut] = useState<UnpackedEntry[] | null>(null);
  const revision = useRef(0);
  const job = useJob(m);
  const root = useRef<HTMLDivElement>(null);
  const touch = () => {
    revision.current++;
    setOut(null);
  };
  const dragging = useFileDrop(root, (f) => {
    touch();
    setFile(f[0]);
  });
  const go = () => {
    if (!file) return;
    const startedAt = revision.current;
    setOut(null);
    return job.run(async (o) => {
      const entries = await unpackZip(file, pw, o);
      if (revision.current === startedAt) setOut(entries);
    });
  };
  return (
    <div ref={root} className={dragging ? "c-drop c-dragging p-pane" : "c-drop p-pane"}>
      <p className="c-intro">{m.unpackIntro}</p>
      <div className="p-block">
        <Field label={m.password} value={pw} onChange={(v) => { touch(); setPw(v); }} m={m} secret singleLine />
        <div className="c-hint">{m.unpackNeedPw}</div>
      </div>
      <div className="p-dropzone">
        <FilePicker m={m} files={file ? [file] : []} onPick={(f) => { touch(); setFile(f[0] ?? null); }} />
      </div>
      <button type="button" className="c-primary p-go" disabled={job.busy || !file} onClick={go}>
        {m.unpackBtn}
      </button>
      <Status m={m} busy={job.busy} progress={job.progress} error={job.error} />
      {out && (
        <div className="c-field c-output">
          <div className="c-field-head">
            <label>{m.unpackResult(out.length)}</label>
          </div>
          {out.length === 0 && <p className="c-hint">{m.unpackEmpty}</p>}
          {out.map((e, i) => (
            <div className="p-entry" key={i}>
              <span className="p-entry-name">
                {e.path}
                <span className="c-hint"> ({formatBytes(e.size)})</span>
              </span>
              <button type="button" onClick={() => downloadBlob(e.name, e.blob)}>
                {m.downloadEntry}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
