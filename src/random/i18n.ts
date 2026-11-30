import { messages as cipherMessages, type Lang } from "../cipher/i18n";

export type { Lang };

/** This page always starts in Chinese; the language toggle is never persisted. */
export const getDefaultLang = (): Lang => "zh";

const zh = {
  randomTitle: "随机数生成",
  randomTagline: "在本地生成随机密钥、令牌、UUID 和密码。页面不联网、不存储,关闭即清空。",
  randomNotice: "随机数来自浏览器的密码学安全生成器(crypto.getRandomValues)。结果不会保存,清空或关闭页面后无法找回,请自行妥善保管。",
  typeLabel: "类型",
  tabBytes: "随机数 / 密钥",
  tabUuid: "UUID",
  tabPassword: "密码",
  bitsLabel: "长度",
  bitsOption: (bits: number) => `${bits} bit(${bits / 8} 字节)`,
  bitsCustom: "自定义",
  customBitsLabel: "位数(8 的倍数)",
  encodingLabel: "编码",
  countLabel: "数量",
  lengthLabel: "密码长度",
  setsLabel: "字符集",
  setLower: "小写字母",
  setUpper: "大写字母",
  setDigits: "数字",
  setSymbols: "符号",
  entropy: (bits: number) => `每个约 ${bits} bit 熵`,
  weakEntropy: "低于 128 bit,不适合做长期密钥,也不适合可被离线破解的密码。",
  badBits: (max: number) => `位数必须是 8 到 ${max} 之间的 8 的倍数。`,
  badCount: (max: number) => `数量必须是 1 到 ${max} 之间的整数。`,
  badLength: (max: number) => `长度必须是 1 到 ${max} 之间的整数。`,
  noSets: "请至少选择一种字符集。",
  generate: "生成",
  resultLabel: "结果(每行一个)",
};

const en: typeof zh = {
  randomTitle: "Random generator",
  randomTagline: "Generates random keys, tokens, UUIDs and passwords locally. No network, no storage; closing the page clears everything.",
  randomNotice:
    "Randomness comes from the browser's cryptographically secure generator (crypto.getRandomValues). Results are not saved and cannot be recovered after clearing or closing the page, so keep them safe yourself.",
  typeLabel: "Type",
  tabBytes: "Random bytes / keys",
  tabUuid: "UUID",
  tabPassword: "Password",
  bitsLabel: "Size",
  bitsOption: (bits: number) => `${bits} bit (${bits / 8} bytes)`,
  bitsCustom: "Custom",
  customBitsLabel: "Bits (multiple of 8)",
  encodingLabel: "Encoding",
  countLabel: "How many",
  lengthLabel: "Password length",
  setsLabel: "Character sets",
  setLower: "Lowercase",
  setUpper: "Uppercase",
  setDigits: "Digits",
  setSymbols: "Symbols",
  entropy: (bits: number) => `About ${bits} bits of entropy each`,
  weakEntropy: "Below 128 bits: not suitable for long-term keys or passwords that can be attacked offline.",
  badBits: (max: number) => `Bits must be a multiple of 8 from 8 to ${max}.`,
  badCount: (max: number) => `The count must be a whole number from 1 to ${max}.`,
  badLength: (max: number) => `The length must be a whole number from 1 to ${max}.`,
  noSets: "Choose at least one character set.",
  generate: "Generate",
  resultLabel: "Result (one per line)",
};

const own: Record<Lang, typeof zh> = { zh, en };

export const messages = {
  zh: { ...cipherMessages.zh, ...own.zh, title: own.zh.randomTitle, tagline: own.zh.randomTagline, notice: own.zh.randomNotice },
  en: { ...cipherMessages.en, ...own.en, title: own.en.randomTitle, tagline: own.en.randomTagline, notice: own.en.randomNotice },
};
export type Messages = (typeof messages)["zh"];
