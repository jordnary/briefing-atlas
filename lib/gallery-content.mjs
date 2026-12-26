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

// Prefer an existing editorial photo over an illustration on an issue page.
// Leave charts and screenshots uncropped in the original article gallery.
export function galleryCover(html, { fallbackToFirst = false } = {}) {
  if (!html?.includes('data-gallery=')) return;
  const images = galleryParts(html).flatMap((part) =>
    'images' in part ? part.images : [],
  );
  return (
    images.find(
      (item) =>
        !/(?:截图|帖文|推文|图表|图解|标志|结构图|示意图|柱状图|条形图|折线图|饼图|散点图|曲线图|结构表|评测表|费率表|对比表|价格表|统计表|分布图|流程图|架构图|拓扑图|性能曲线|吞吐量曲线|走势图|二维码|水印|\bchart\b|\bgraph\b|分位数|速度分布|logo|diagram|screenshot)/i.test(
          item.alt,
        ),
    ) ?? (fallbackToFirst ? images[0] : undefined)
  );
}
