// This format is produced by render-markdown; other HTML remains untouched.
export function galleryParts(html) {
  const parts = [];
  const pattern =
    /<div class="media-gallery" data-gallery="([^"]+)"[^>]*>[\s\S]*?<\/div>/g;
  let offset = 0;
  for (const match of html.matchAll(pattern)) {
    if (match.index > offset)
      parts.push({ html: html.slice(offset, match.index) });
    const data = match[1]
      .replaceAll('&quot;', '"')
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&amp;', '&');
    parts.push({ images: JSON.parse(data) });
    offset = match.index + match[0].length;
  }
  if (offset < html.length) parts.push({ html: html.slice(offset) });
  return parts;
}

// A chart or screenshot is still an original. Preserve the entire frame for
// information-dense artwork, and keep gallery order within each priority.
const coverLabel = /封面|主视觉|宣传图|宣传画|海报|\bcover (?:art|image)\b/i;
const detail =
  /截图|帖文|推文|图表|图解|结构图|示意图|柱状图|条形图|折线图|饼图|散点图|曲线图|结构表|评测表|费率表|对比表|价格表|统计表|分布图|流程图|架构图|拓扑图|性能曲线|吞吐量曲线|走势图|分位数|速度分布|\bchart\b|\bgraph\b|diagram|screenshot/i;
const branding = /标志|二维码|水印|\blogo\b/i;

export function galleryCover(html) {
  if (!html?.includes('data-gallery=')) return;
  let best;
  let bestRank = -1;
  for (const part of galleryParts(html)) {
    for (const image of part.images ?? []) {
      const { src, alt, caption } = image;
      if (!src) continue;
      const label = alt + ' ' + caption;
      const logo = branding.test(alt);
      const contain =
        logo || (detail.test(alt) && !/实机截图|游戏截图/.test(alt));
      let rank = 0;
      if (!logo) {
        if (coverLabel.test(label)) rank = 4;
        else if (!contain) rank = 3;
        else if (/主题图/.test(label)) rank = 2;
        else rank = 1;
      }
      if (rank > bestRank) {
        best = { src, alt, contain };
        bestRank = rank;
      }
    }
  }
  return best;
}
