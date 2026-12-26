# 杂志插画素材

使用内置 ImageGen 生成三张拼版，按下列顺序逐格裁切，去掉边界后导出 WebP。网站按需加载 `public/images/editorial/<name>.webp`。旧拼版拆分为 `servers`、`capitol`、`mobile`、`skyline`，沿用原画。

## 生成提示词

每次使用以下公共提示词，再追加对应一组的八行描述。

```text
Use case: stylized-concept. Asset: one SQUARE full-bleed editorial illustration sprite sheet for a Chinese technology newspaper. Exactly TWO EQUAL COLUMNS and FOUR EQUAL ROWS (8 separate panoramic 2:1 horizontal pictures). Edge-to-edge grid, boundaries exactly at x=50% and y=25%, 50%, 75%. NO gutters, padding, outlines, frames, captions, text, letters, numerals, watermarks or logos. No object crosses between cells. Each cell is a self-contained bold mid-century retro newspaper photomontage, crisply cut black-and-ivory engraved photographs with visible halftone, coarse paper grain, flat limited screenprint colors (muted teal, cornflower blue, vermilion, mustard, navy and cream), geometric shapes, surreal changes of scale. Alternate background color across scenes. One large recognizable central motif per panel readable even cropped square. Strict order left to right top to bottom:
```

### 第 1 组

文件名依次为 `typewriter`、`head`、`magnifier`、`arcade`、`scales`、`coins`、`chip`、`microscope`。

```text
1. Software development: mechanical typewriter feeding paper made of circuit traces
2. AI neural networks: classical engraved human head in profile filled with connected points
3. Information search: magnifier over a fan of tiny photo prints
4. Video games: oversized arcade joystick and small pixel landscape
5. Regulation: brass scales balanced above circuit boards
6. Business: columns of stacked coins in a financial district
7. Computing: microprocessor with gold pins on etched motherboard
8. Research: antique microscope examining a spiral of molecules
```

### 第 2 组

文件名依次为 `terminal`、`pages`、`dish`、`handheld`、`gavel`、`handshake`、`wafer`、`atom`。

```text
1. Programming: hands operating an old computer keyboard with punched tape loops
2. AI models: folded pages flowing into a glowing mesh brain
3. Network search: small radio telescope scanning an orbit of file folders
4. Video games: hand-held console showing a mountain sunset
5. Policy: wooden judges gavel striking a stack of government papers
6. Business: two giant hands shaking over a bank building
7. Hardware: wafer discs held up by a tiny factory worker
8. Scientific research: a giant atom over university observatory domes
```

### 第 3 组

文件名依次为 `tools`、`nodes`、`network`、`controller`、`law`、`market`、`phone`、`geometry`。

```text
1. Coding tools: vintage computer terminal with a spanner and gears emerging from its screen
2. Machine learning: mechanical hand adjusting a web of connected glowing nodes
3. Network and data: globe connected to a central file cabinet by fine cables
4. Gaming: classic twin-stick controller floating in a pixel sky
5. Governance: fountain pen signing an unlettered legal scroll in front of classical pillars
6. Finance: bull statue emerging from a jagged climbing graph amid office blocks
7. Digital devices: tilted modern smartphone with floating silicon chips
8. Research: open textbook with a luminous geometric crystal rising out of it
```
