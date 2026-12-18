# 易式 Equa 开发交接

本项目原名「公式桥 FormulaBridge 3.2」，1.0 起改名为易式 Equa，开源许可为 MIT。

项目根目录以 `build.sh` 和 `src/` 所在位置为准。先看 [DEVELOPING.md](DEVELOPING.md) 的代码地图与构建方法，再看[用户操作流程](使用说明.md)。调试请用临时副本或下方合成数据，不要提交真实论文或个人文档。

## 优化时先守住的行为

用户在 Mac WPS 中选中一个 MathType 对象，复制到易式，修改 LaTeX，再粘回文档。新建公式也走同一条导出路径。验收的关键是**保存 DOCX、关闭、重新打开后，仍能复制回易式并继续编辑**。只比对截图会漏掉公式数据丢失的问题。

当前基线来自 Mac WPS 12.1.29182。曾用 45 条样本比较两种预览的 MTEF 回读结果，并对三重求和公式做过 WPS 实际粘贴、保存、重开和回读。未做 Mac Microsoft Word、Windows MathType 双击编辑的实机验证。历史样本测试不代表任意 LaTeX 都兼容。

### 1. 构建和运行环境

- 改 `src/` 后重新运行 `./build.sh`，产物在 `build/`（`Equa.app`、`Equa.html`）。不要直接编辑生成的 HTML 或应用包资源。版本号只在 `src/Info.plist` 中维护，构建和打包脚本从中读取。打包走 `./package.sh`。
- 本机 `swiftc` 与 Xcode 自带的新 SDK 可能不匹配，`build.sh` 默认使用 `/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk`，可用环境变量 `SDK` 覆盖。
- HTML 模板中的 `<!--scripts-->` 是构建切点。各 JS 文件按下列顺序作为普通脚本共享全局作用域。添加文件要同步修改 `build.sh`。例如 `palette.js` 会扩展 `math.js` 的 `symbols`，`history.js` 末尾负责启动渲染，只加载编解码文件会遗漏部分符号。

```text
config → mml-svg → jszip.min → mtef → math → doc → encode
       → wmf → roundtrip → clipboard → ui → palette → single → history → cli
```

- `MathJax.startup.promise` 完成后才能渲染。导出依赖 DOM、SVG 变换、Path2D、Canvas。直接在纯 Node 环境导入现有脚本无法运行完整管线。替换 MathJax 时留意 `fontCache: 'none'`、路径命令、定界符和花体。

### 2. 剪贴板与 Swift 桥

| 边界 | 当前约定 |
|---|---|
| JS → Swift | `window.webkit.messageHandlers.bridge.postMessage`。动作有 `dirty`、`paste`、`latex`、`equation`、`save`、`history`（整份历史 JSON，Swift 原子写入 `~/Library/Application Support/Equa/history.json`）。`equation` 传 `target`、RTF 字符串 `rtf`、Base64 字符串 `mt`。 |
| Swift → JS | `window.handleClipboard(kind, text)` 处理 `rtf`、`ole`、`wmf`、`mtef`、文本与操作反馈。文档写盘后调用 `window.saved(ok, msg)`。页面加载完成后 Swift 调用 `window.loadHistory(json)`。菜单通过 `menuOpen()`、`menuSave()`、`toggleSide()` 和 `handleClipboard` 的 `copy`、`tex`、`new` 操作页面。WKWebView 使用非持久数据存储，页面内的 localStorage 在应用中不会保留，只用于浏览器版。 |
| WPS | 发布 `com.trolltech.anymime.text--rtf` 和私有 `io.github.equa.mtef5`（仍可读取旧版的 `local.formulabridge.mtef5`）。写入逻辑在 `Clipboard.writeEquation`，应用和命令行共用。WPS 再次复制公式时会附加自己的大幅预览图，RTF 可超过 8 MB（实测 8.5 MB，其中公式数据仅 7 KB），所以读取时由 `Clipboard.objectOnly` 只截取 `{\*\objdata …}` 交给页面。之前同时发布标准 RTF 时，WPS 曾优先粘贴空文本。修改类型组合前后都要在 WPS 实测。 |
| Word | 发布系统 `.rtf` 和同一私有类型。 |

`formulaPayload` 和 `exportMathType` 接受 `hd` 或 `vector`。选择 Word 时默认使用矢量预览，WPS 默认使用高清预览。`copy`、`rtf` 和 `docx` 传 `--word` 时走矢量路径。应用内部互相复制会优先读私有 MTEF，所以应用内回读不能替代 WPS 往返测试。

### 3. 编解码与绘制

- 单公式、文档编辑和命令行输入都经过 `texInput`。`cleanPastedTeX` 处理常见的 Markdown 转义，注意保留矩阵行分隔符。引入语法时两处都要测。求和 `\sum_{i=1}^{n}{x_i}` 的最后一组是求和项，漏写分组可能改变上下标归属。
- 语法树用 `k` 区分节点。`row.a` 是子节点数组，`r.t/style` 表示文字和样式，`s`、`sum`、`prod` 使用 `x/l/h` 表示主体和上下标，`int` 另有 `op`（`int` `iint` `iiint` `oint`），`frac.x/y` 表示分子分母，`d.a/b` 表示左右定界符（单侧时另一侧为空串），`mat.rows` 是单元格二维数组（空单元格为 `null`）。`cases` 解析为左花括号包着一个 `mat`，`casesBlock` 据此识别并左对齐。增加结构时一起检查解析、MathML、OMML 双向转换、MTEF 双向转换和 `verifyMTEF` 的结构比较。
- `verifyMTEF` 会合并冗余分组并忽略部分样式差异。结构通过后仍需检查字体和排版。`\mathcal{L}` 在 `preview` 中用原始大写字母和 `-tex-calligraphic`，直接替换成 Unicode ℒ 曾导致 MathJax 选择另一种花体。MTEF 的字符与字体映射另见 `encode.js`。`\boldsymbol` 与 `\bm` 使用粗斜体，`\mathbf` 使用粗体。动态字体表遵循 [MTEF 5](https://rtf2latex2e.sourceforge.net/MTEF5.html) 的 FONT_STYLE_DEF 记录。
- `vectorPreview` 计算共享边界与基线。矢量模式将字形离散成 WMF 多边形。高清模式由 `smoothPreview` 双倍采样，再由 `stretchDIB` 把白底灰度位图装入 WMF，RTF 保留矢量后备。独立 PNG 在 WPS 另存时曾被降采样。渲染调整后请比较保存前后的小下标、斜线、基线及彩色背景。
- 1.0 起删除了复用旧 WMF 的 `replaceDigit`，导出时按所选模式重绘预览。保留 OLE 和 WMF 回读校验。遇到未知结构应保留原对象或提示错误，避免静默删掉公式或仅交付图片。

### 4. 文档和输入限制

`readDoc` 只处理 DOCX 主文档中的支持结构。输入文件上限 80 MiB，拒绝检测到的宏和数字签名。当前未提供完整的解压资源预算。另有输入表达式长度小于 8192、编码正文小于 30000 字节、导出 RTF 小于 8000000 字节等限制，详见对应函数。提高清晰度时建议先记录最大对象体积和内存占用。

`exportMathType` 需要已有节点及关系信息。原对象的关系 ID 和媒体可能共享。删除旧资源前要检查其他引用，写完重读文件确认位置和公式内容。保留 `NSSavePanel` 的另存副本行为和 `.withoutOverwriting` 保护。

## 可复现的快速测试

运行 `./build.sh`，用浏览器打开生成的 `build/Equa.html`。在这个本地页面的开发者控制台执行下段 JavaScript。它只用内存构造最小测试输入，不读论文、不写剪贴板。成功时返回 `PASS`。最小 ZIP 仅供内部解析器测试，未包含供 Office 打开的完整文档部件。

```js
(async () => {
  await MathJax.startup.promise
  const samples = ['M+2', String.raw`\mathcal{L}=\frac{1}{N}\sum_{i=1}^{N}{(x_i-y_i)^2}`]
  for (const s of samples) {
    const v = formulaPayload(s, 'vector')
    const h = formulaPayload(s)
    check(v.mt === h.mt && v.rtf !== h.rtf, '两种模式的结构或预览异常')
    for (const p of [v, h]) {
      check(p.rtf.includes('Equation.DSMT4'), '缺少对象标识')
      check(sameBytes(decodeRTF(p.rtf), fromBase64(p.mt)), 'RTF 回读失败')
    }
  }
  const z = new JSZip()
  z.file(mainPath, `<w:document xmlns:w="${W}"><w:body><w:p>${wrapper('M+1')}</w:p></w:body></w:document>`)
  z.file(relPath, '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>')
  z.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>')
  const before = await readDoc(await z.generateAsync({type:'uint8array'}))
  check(before.items[0].src === 'M+1', '读取 OMML 失败')
  before.items[0].value = 'M+2'
  const after = await readDoc(await exportMathType(before, true))
  check(after.items[0].isMT && after.items[0].src === 'M+2', '写回 MathType 失败')
  const back = await readDoc(await exportDoc(after, false))
  check(!back.items[0].isMT && back.items[0].src === 'M+2', '转回 OMML 失败')
  return 'PASS'
})()
```

## 发布前手动验收

1. 用开发版新建 `M+1`，复制为 MathType，粘到 WPS 空白文档，保存并重开。复制对象回易式，将 1 改成 2 再粘回。确认显示、保存和二次识别都正确。
2. 对上面带花体的例子比较常规缩放和 200% 以上的显示。用 `unzip -l 测试副本.docx` 确认存在嵌入文件和预览，结合 XML 关系及回读结果判断可编辑性。
3. 用含原始 MathType、OMML、普通文字的混合副本验证「仅修改处」。未修改的对象、正文和其他图片应保留。试一下不闭合的分式和 `\begin{array}{c|c}`，检查有明确提示、无法错误导出。
   矩阵、分段函数和积分只做过编解码往返、OMML 往返和 MathType 5 样本回读，尚未在 WPS 实机粘贴、保存、重开和双击编辑。改动这三类结构后请按第 1 步实测。
4. 若改动打包逻辑，请从 DMG 拖到临时目录，推出镜像后再启动，并检查图标和签名。记录实测系统、宿主软件版本和未覆盖平台。

## 命令行 equa

`Equa` 可执行文件带子命令启动时（`docx`、`check`、`copy`、`rtf`、`help`、`version`）不显示窗口，而是在隐藏的 WKWebView 中加载同一个 `index.html`，调用 `window.equaCLI`（[cli.js](src/cli.js)），结果以 JSON 字符串返回给 [Headless.swift](src/Headless.swift)。菜单「安装命令行工具…」写一个 `exec` 到应用内可执行文件的 shell 脚本到 `/usr/local/bin/equa` 或 `~/.local/bin/equa`。

`equa docx` 分两步：`latexTextToOMML` 把每个段落中只含文字的 run 展开成字符，其他子节点当作不可分割单元，用正则找 `$…$`、`$$…$$`、`\(…\)`、`\[…\]`，先完整校验（解析、MTEF 编码、回读），通过的替换为 OMML，失败的保留文字并报告；然后 `readDoc` 加 `exportMathType(model, false)`。行内 `$` 采用 pandoc 规则，`$5 和 $10` 不会被当作公式。

验证命令行可以用：

```bash
E=build/Equa.app/Contents/MacOS/Equa
$E check '\frac{a}{b}' '\frac{1}'          # 第二条应报错，退出码 1
python3 tests/compatibility.py
printf '<p>Loss $\\alpha+\\beta$ and $5.</p>' > t.html && textutil -convert docx t.html -output t.docx
$E docx t.docx -o t-mt.docx -f            # 应报告 LaTeX 1 处
```

不要在测试中运行 `equa copy`，它会覆盖用户的剪贴板。

## 可选的后续优化

这些是备选方向，尚未实现，按用户实际任务选取。

- **WPS 旧版公式编辑器**。其对象 ProgID 尚未确认（可能是 `Equation.KSEE3`），需要样本后再扩展 `doc.js` 的 `equations`。
- **兼容性**。矩阵、分段函数和积分已按 MathType 5+ 真实样本（jure/mathtype 的 `spec/fixtures`）的字节布局实现：积分模板 15 的变体低两位是积分号个数、`0x4` 是围道，`0x10/0x20/0x40` 是下限、上限和求和式位置；矩阵是 MATRIX 记录加按行排列的 LINE。尚未支持带分隔线的矩阵、根指数、其他大型运算符模板（19–23）和顺逆时针围道积分。补充时先准备正反向样例和拒绝用例。能预览的字符未必能写入 MTEF。
- **测试和性能**。把合成样本加入自动化测试，分开测结构、显示和真实宿主往返。测量高清 WMF、RTF 十六进制编码和大文档解压的峰值内存后再优化。
