import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from '../App';

const pw = () => screen.getByRole('textbox', { name: '密码' }) as HTMLTextAreaElement;
const pw2 = () => screen.getByRole('textbox', { name: '再次输入密码' }) as HTMLTextAreaElement;
const pick = (files: File[]) => {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files } });
};

describe('pack page', () => {
  it('starts on the pack tab with the compression levels and no result', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: '压缩加密工具' })).toBeTruthy();
    const options = Array.from(screen.getByRole('combobox', { name: '压缩级别' }).querySelectorAll('option')).map((o) => o.textContent);
    expect(options).toEqual(['仅存储(不压缩,最快)', '快速', '标准(推荐)', '最大压缩(最慢)']);
    expect((screen.getByRole('combobox', { name: '压缩级别' }) as HTMLSelectElement).value).toBe('6');
    expect(screen.queryByText(/下载加密 zip/)).toBeNull();
  });

  it('keeps the button disabled until there are files, a password and two equal entries', () => {
    render(<App />);
    const btn = () => screen.getByRole('button', { name: '压缩并加密' }) as HTMLButtonElement;
    expect(btn().disabled).toBe(true);
    pick([new File(['x'], 'a.txt')]);
    expect(btn().disabled).toBe(true);
    fireEvent.change(pw(), { target: { value: 'secret one' } });
    fireEvent.change(pw2(), { target: { value: 'secret two' } });
    expect(btn().disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toContain('不一致');
    fireEvent.change(pw2(), { target: { value: 'secret one' } });
    expect(btn().disabled).toBe(false);
  });

  it('advises "store only" when the chosen files are already compressed', () => {
    render(<App />);
    pick([new File(['x'.repeat(100)], 'photo.jpg'), new File(['y'], 'note.txt')]);
    expect(screen.getByText(/已经压缩过/)).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: '压缩级别' }), { target: { value: '0' } });
    expect(screen.queryByText(/已经压缩过/)).toBeNull();
  });

  it('refuses a total over the limit and says so', () => {
    render(<App />);
    const big = new File(['x'], 'big.bin');
    Object.defineProperty(big, 'size', { value: 600 * 1024 * 1024 });
    pick([big]);
    fireEvent.change(pw(), { target: { value: 'a' } });
    fireEvent.change(pw2(), { target: { value: 'a' } });
    expect(screen.getByRole('alert').textContent).toContain('512');
    expect((screen.getByRole('button', { name: '压缩并加密' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('offers unpacking only once a file is chosen', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('tab', { name: '解压' }));
    expect((screen.getByRole('button', { name: '解压' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('lists the chosen files, and files dropped on the page are added to the list', () => {
    render(<App />);
    pick([new File(['x'.repeat(2048)], 'a.txt'), new File(['y'], '说明.md')]);
    expect(screen.getByText(/已选择 2 个文件/)).toBeTruthy();
    expect(screen.getByText('a.txt')).toBeTruthy();
    expect(screen.getByText('说明.md')).toBeTruthy();
    fireEvent.drop(window, { dataTransfer: { types: ['Files'], files: [new File(['z'], 'dropped.csv')] } });
    expect(screen.getByText(/已选择 3 个文件/)).toBeTruthy();
    expect(screen.getByText('dropped.csv')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '移除 a.txt' }));
    expect(screen.queryByText('a.txt')).toBeNull();
    expect(screen.getByText(/已选择 2 个文件/)).toBeTruthy();
  });

  it('encryption is optional: without it no password is asked for and the button works', () => {
    render(<App />);
    const sw = screen.getByRole('switch', { name: '用密码加密' });
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(/不能直接打开/)).toBeTruthy();
    pick([new File(['x'], 'a.txt')]);
    const btn = () => screen.getByRole('button', { name: '压缩并加密' }) as HTMLButtonElement;
    expect(btn().disabled).toBe(true);
    fireEvent.click(sw);
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByRole('textbox', { name: '密码' })).toBeNull();
    expect(screen.getByText(/双击即可打开/)).toBeTruthy();
    expect(btn().disabled).toBe(false);
  });
});
