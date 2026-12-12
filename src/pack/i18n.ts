import { messages as cipherMessages, type Lang } from "../cipher/i18n";

export type { Lang };

/** This page always starts in Chinese; the language toggle is never persisted. */
export const getDefaultLang = (): Lang => "zh";

const zh = {
  packTitle: "压缩加密工具",
  packTagline: "把文件压缩成 zip,可选用密码加密(AES-256)。页面不联网、不存储,关闭即清空。",
  packNotice:
    "加密时生成标准的 AES-256 加密 zip,7-Zip、WinZip、Keka 等软件输入密码即可打开;不加密则是普通 zip。zip 格式不加密文件名,只加密内容。剪贴板历史、浏览器扩展、录屏等不在本页面的控制范围内。",
  packIntro: "选择或拖入文件,设置压缩级别,生成 zip。可以选择是否用密码加密;加密时文件先压缩再加密。",
  unpackIntro: "打开 zip:AES 加密的,或 Windows、macOS 自带压缩出来的普通 zip,查看里面的文件并逐个下载,不会再打成压缩包。不支持旧式 ZipCrypto 加密,也不支持 rar。",
  encryptSwitch: "用密码加密",
  encryptOn: "已加密:Windows 资源管理器和 macOS 访达不能直接打开,需要 7-Zip、Keka 等软件。",
  encryptOff: "不加密:生成普通 zip,Windows 和 macOS 双击即可打开,但任何人都能看到里面的内容。",
  dropHint: "也可以把文件拖到页面上,或直接粘贴文件。",
  downloadPlainZip: "下载 zip",
  tabPack: "压缩并加密",
  tabUnpack: "解压",
  packModule: "压缩加密",
  levelLabel: "压缩级别",
  levelStore: "仅存储(不压缩,最快)",
  levelFast: "快速",
  levelNormal: "标准(推荐)",
  levelBest: "最大压缩(最慢)",
  levelHint: "文本、文档、代码压缩效果好;图片、视频、已经是 zip 的文件几乎压不小。没有变小的文件会自动改为仅存储。",
  precompressed: "所选文件大多已经压缩过(图片、视频、压缩包等),再压缩几乎没有效果,建议选“仅存储”。",
  packBtn: "压缩并加密",
  unpackBtn: "解压",
  packSelected: (n: number, size: string) => `已选择 ${n} 个文件,共 ${size}`,
  packNoFile: "尚未选择文件。",
  zipSelected: (name: string, size: string) => `已选择:${name}(${size})`,
  tooBig: (limit: string) => `文件总大小超过 ${limit}:内容全部在浏览器内存中处理,请分批处理。`,
  packWorking: (pct: number) => `处理中……${pct}%`,
  packDone: (files: number, size: string, saved: number) =>
    `已生成:${files} 个文件,加密 zip 共 ${size}${saved > 0 ? `,比原文件小 ${saved}%` : ""}。`,
  downloadZip: "下载加密 zip(请妥善保存)",
  keepNames: "文件名不会被加密。如果文件名本身是秘密,请先把文件放进一个文件夹再压缩,或改名。",
  unpackResult: (n: number) => `压缩包内共 ${n} 个文件`,
  unpackEmpty: "压缩包里没有文件。",
  unpackNeedPw: "如果压缩包没有加密,密码可以留空。",
  pathShown: "路径",
  downloadEntry: "下载",
  zipTooMany: "文件数量过多。",
};

const en: typeof zh = {
  packTitle: "Pack and encrypt",
  packTagline: "Compresses files into a zip, optionally password-protected (AES-256). No network, no storage; closing the page clears everything.",
  packNotice:
    "With encryption on, the result is a standard AES-256 encrypted zip: 7-Zip, WinZip, Keka and similar tools open it with the password. With it off it is an ordinary zip. The zip format does not encrypt file names, only contents. Clipboard history, extensions and screen recorders are outside this page's control.",
  packIntro: "Choose or drop files, set a compression level and get a zip. Encrypting with a password is optional; when it is on, files are compressed first, then encrypted.",
  unpackIntro: "Open a zip: an AES-encrypted one, or a plain zip made by Windows or macOS. Look at what is inside and download the files one by one; they are not packed into an archive again. Old ZipCrypto encryption and rar are not supported.",
  encryptSwitch: "Encrypt with a password",
  encryptOn: "Encrypted: the Windows Explorer and the macOS Finder cannot open it directly; use 7-Zip, Keka or similar.",
  encryptOff: "Not encrypted: an ordinary zip that opens with a double click on Windows and macOS, but anyone can read what is inside.",
  dropHint: "You can also drop files on the page or paste them.",
  downloadPlainZip: "Download the zip",
  tabPack: "Pack and encrypt",
  tabUnpack: "Unpack",
  packModule: "Pack and encrypt",
  levelLabel: "Compression level",
  levelStore: "Store only (no compression, fastest)",
  levelFast: "Fast",
  levelNormal: "Normal (recommended)",
  levelBest: "Maximum (slowest)",
  levelHint: "Text, documents and code compress well; pictures, videos and files that are already zips barely shrink. A file that does not get smaller is stored instead.",
  precompressed: "Most of the chosen files are already compressed (pictures, videos, archives), so compressing again does almost nothing. \"Store only\" is the better choice.",
  packBtn: "Pack and encrypt",
  unpackBtn: "Unpack",
  packSelected: (n: number, size: string) => `${n} ${n === 1 ? "file" : "files"} selected, ${size} in total`,
  packNoFile: "No files selected.",
  zipSelected: (name: string, size: string) => `Selected: ${name} (${size})`,
  tooBig: (limit: string) => `The files add up to more than ${limit}: everything is handled in browser memory, so please do it in batches.`,
  packWorking: (pct: number) => `Working… ${pct}%`,
  packDone: (files: number, size: string, saved: number) =>
    `Done: ${files} ${files === 1 ? "file" : "files"}, encrypted zip of ${size}${saved > 0 ? `, ${saved}% smaller than the originals` : ""}.`,
  downloadZip: "Download the encrypted zip (keep it safe)",
  keepNames: "File names are not encrypted. If a name is itself a secret, rename the file or put it in a folder first.",
  unpackResult: (n: number) => `${n} ${n === 1 ? "file" : "files"} in the archive`,
  unpackEmpty: "The archive has no files.",
  unpackNeedPw: "If the archive is not encrypted, the password can stay empty.",
  pathShown: "Path",
  downloadEntry: "Download",
  zipTooMany: "Too many files.",
};

const own: Record<Lang, typeof zh> = { zh, en };

/** The page's own texts, with the shared file-picker texts reworded for zip. */
const extra = {
  zh: {
    noFile: zh.packNoFile,
    selectedFile: zh.zipSelected,
    selectedFiles: zh.packSelected,
    chooseFiles: "选择文件(可多选,也可拖入)",
  },
  en: {
    noFile: en.packNoFile,
    selectedFile: en.zipSelected,
    selectedFiles: en.packSelected,
    chooseFiles: "Choose files (several allowed, or drop them here)",
  },
};

export const messages = {
  zh: { ...cipherMessages.zh, ...extra.zh, ...own.zh, title: own.zh.packTitle, tagline: own.zh.packTagline, notice: own.zh.packNotice },
  en: { ...cipherMessages.en, ...extra.en, ...own.en, title: own.en.packTitle, tagline: own.en.packTagline, notice: own.en.packNotice },
};
export type Messages = (typeof messages)["zh"];
