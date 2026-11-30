import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { base32, base58, base64, base64nopad, base64urlnopad, hex } from '@scure/base';
import { App } from '../App';
import { CHARSETS, ENCODINGS, passwordBits, randomEncoded, randomPassword, uuidV4 } from '../random';

const decode = {
  hex: (s: string) => hex.decode(s),
  HEX: (s: string) => hex.decode(s.toLowerCase()),
  base64: (s: string) => base64.decode(s),
  base64nopad: (s: string) => base64nopad.decode(s),
  base64url: (s: string) => base64urlnopad.decode(s),
  base32: (s: string) => base32.decode(s),
  base58: (s: string) => base58.decode(s),
};

describe('random generators', () => {
  it('encodes exactly the requested number of bytes in every encoding', () => {
    for (const e of ENCODINGS)
      for (const bits of [128, 192, 256, 512]) expect(decode[e](randomEncoded(bits, e)).length, `${e} ${bits}`).toBe(bits / 8);
  });

  it('rejects sizes that are not whole bytes or out of range', () => {
    for (const bits of [0, 7, 12, 8200, NaN]) expect(() => randomEncoded(bits, 'hex'), String(bits)).toThrow();
  });

  it('makes version 4 UUIDs', () => {
    expect(uuidV4()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(uuidV4()).not.toBe(uuidV4());
  });

  it('draws passwords from the chosen sets only, and eventually from all of each', () => {
    expect(randomPassword(256, ['digits'])).toMatch(/^[0-9]{256}$/);
    const seen = new Set(Array.from({ length: 20 }, () => randomPassword(256, ['lower', 'symbols'])).join(''));
    expect([...seen].sort()).toEqual([...(CHARSETS.lower + CHARSETS.symbols)].sort());
    expect(() => randomPassword(8, [])).toThrow();
    expect(passwordBits(20, ['digits'])).toBe(66);
  });
});

describe('random page', () => {
  const button = () => screen.getByRole('button', { name: '生成' }) as HTMLButtonElement;
  const result = () => (screen.queryByRole('textbox', { name: '结果(每行一个)' }) as HTMLTextAreaElement | null)?.value;
  const select = (name: string, value: string) => fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
  const type = (name: string, value: string) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });

  it('generates a batch with the chosen size and encoding, and drops it when settings change', () => {
    render(<App />);
    fireEvent.click(button());
    expect(result()).toMatch(/^[0-9a-f]{64}$/);
    select('长度', '192');
    expect(result()).toBeUndefined();
    // going back to the old settings must not bring the old result back
    select('长度', '256');
    expect(result()).toBeUndefined();
    select('长度', '192');
    select('编码', 'base64');
    type('数量', '3');
    fireEvent.click(button());
    const lines = result()!.split('\n');
    expect(lines).toHaveLength(3);
    for (const l of lines) expect(base64.decode(l)).toHaveLength(24);
  });

  it('blocks an invalid custom size or count', () => {
    render(<App />);
    select('长度', 'custom');
    type('位数(8 的倍数)', '100');
    expect(screen.getByRole('alert').textContent).toMatch(/8 的倍数/);
    expect(button().disabled).toBe(true);
    type('位数(8 的倍数)', '1024');
    type('数量', '101');
    expect(screen.getByRole('alert').textContent).toMatch(/数量/);
  });

  it('generates passwords and requires a character set', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('tab', { name: '密码' }));
    for (const name of ['小写字母', '大写字母', '符号']) fireEvent.click(screen.getByRole('checkbox', { name }));
    fireEvent.click(button());
    expect(result()).toMatch(/^\d{24}$/);
    fireEvent.click(screen.getByRole('checkbox', { name: '数字' }));
    expect(screen.getByRole('alert').textContent).toMatch(/字符集/);
    expect(result()).toBeUndefined();
  });

  it('clears results with the clear button', () => {
    const { container } = render(<App />);
    fireEvent.click(button());
    fireEvent.click(container.querySelector('.c-header-actions button')!);
    expect(result()).toBeUndefined();
  });
});
