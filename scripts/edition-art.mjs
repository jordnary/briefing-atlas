import { createHash } from 'node:crypto';
import { galleryCover } from '../lib/gallery-content.mjs';

// Specific events and subjects outrank generic AI and vendor references.
// An optional motif pattern breaks ties between images of the same subject.
export const themes = [
  {
    match:
      /游戏|玩家|关卡|试玩|电竞|主机版|DLC|PS[45]|Xbox|Steam|Switch|Gaming|《.+》.*(?:发售|上线|发行|续作)/i,
    art: {
      arcade: /街机|像素/,
      handheld: /掌机|Switch|移动/i,
      controller: /主机|PS[45]|Xbox/i,
    },
  },
  {
    match:
      /监管|政府|法案|立法|参议院|众议院|国会|白宫|政策|诉讼|法院|裁决|伦理治理|反垄断|特朗普/,
    art: {
      scales: /监管|伦理|反垄断/,
      gavel: /诉讼|法院|裁决/,
      law: /法案|立法|政策/,
      capitol: /美国|国会|白宫|参议院|众议院|特朗普/,
    },
  },
  {
    match:
      /融资|收购|并购|投资|营收|财报|上市|股价|估值|峰会|开发者大会|\bIPO\b/i,
    art: {
      coins: /融资|营收|财报/,
      handshake: /收购|并购|合作/,
      market: /股价|上市|IPO/i,
      skyline: /峰会|大会/,
    },
  },
  {
    match:
      /科学研究|科研|数学|证明|论文|生物|分子|蛋白质|物理学|量子|天文|Formal Papers/i,
    art: {
      microscope: /生物|分子|蛋白质/,
      atom: /物理|量子|天文/,
      geometry: /数学|证明|论文|Formal Papers/i,
    },
  },
  {
    match: /搜索|搜图|检索|(?<!神经)网络|通信|宽带|数据库|数据传输|\bSearch\b/i,
    art: {
      magnifier: /搜索|搜图|检索|\bSearch\b/i,
      dish: /通信|宽带/,
      network: /网络|数据库|数据传输/,
    },
  },
  {
    match: /手机|移动设备|iPhone|Android|\biOS\b/i,
    art: { mobile: /软件|应用|iOS|Android/i, phone: /芯片|硬件/ },
  },
  {
    match:
      /芯片|半导体|处理器|RISC-V|晶圆|光刻|显卡|内存|服务器|算力|数据中心|\b(?:GPU|CPU|HBM|SSD)\b/i,
    art: {
      chip: /芯片|处理器|RISC-V|显卡|内存|GPU|CPU/i,
      wafer: /晶圆|半导体|光刻/,
      servers: /服务器|算力|数据中心/,
    },
  },
  {
    match:
      /开发工具|编程|代码|编译器|运行时|软件包|漏洞|调试|开源库|GitHub|Copilot|Codex|Claude Code|\b(?:curl|Ruby|Python|JavaScript|TypeScript|Rust|JIT|ZJIT|YJIT|IDE)\b/i,
    art: {
      typewriter: /代码|编程/,
      terminal: /编译|运行时|JIT/i,
      tools: /工具|漏洞|调试|IDE\b/i,
    },
  },
  {
    match:
      /人工智能|模型|机器学习|智能体|机器人|神经网络|推理|权重|转录|GPT|OpenAI|Anthropic|Claude|Gemini|DeepSeek|\b(?:AI|Agents?|LLM)\b/i,
    art: {
      head: /学习|推理|记忆/,
      pages: /文档|文本|翻译|转录/,
      nodes: /机器人|智能体|神经网络|Agents?/i,
    },
  },
];

function candidates(story) {
  if (story.image?.available || galleryCover(story.html)) return [];
  const summary = (story.summary || '')
    .replace(/^配图归档说明[：:].*$/gm, '')
    .slice(0, 180);
  const context = [story.title, (story.tags || []).join(' '), summary];
  for (const text of context) {
    const theme = themes.find(({ match }) => match.test(text));
    if (theme) return Object.entries(theme.art);
  }
  return [];
}

// Allocate oldest first, so publishing a new issue never reshuffles the archive.
// Keep decoration on the issue, outside story data and search records.
export function assignIllustrations(issues) {
  const ordered = [...issues].sort((a, b) =>
    a.briefingDate.localeCompare(b.briefingDate),
  );
  const lastUsed = new Map();
  for (const [index, issue] of ordered.entries()) {
    issue.illustrations = {};
    for (const story of issue.stories) {
      const options = candidates(story)
        .filter(
          ([name, motif]) => name !== 'capitol' || motif.test(story.title),
        )
        .filter(([name]) => (lastUsed.get(name) ?? -Infinity) < index - 1)
        .map(([name, motif]) => ({
          name,
          match: Number(motif.test(story.title)),
          last: lastUsed.get(name) ?? -1,
          seed: createHash('sha256')
            .update(story.id + ':' + name)
            .digest()
            .readUInt32BE(),
        }));
      options.sort(
        (a, b) => b.match - a.match || a.last - b.last || a.seed - b.seed,
      );
      if (!options.length) continue;
      const { name } = options[0];
      issue.illustrations[story.id] = name;
      lastUsed.set(name, index);
    }
  }
}
