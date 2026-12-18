# 开发说明

易式由两部分组成：Swift（AppKit）负责窗口、菜单、系统剪贴板、文件面板和命令行；界面与所有公式处理都在一个 WKWebView 页面里用 JavaScript 完成。运行时不需要 Node、Python 或网络。

兼容性约束、剪贴板约定和手动验收清单见 [CLAUDE.md](CLAUDE.md)。

## 构建

需要 Xcode Command Line Tools，目标为 macOS 13+、arm64。

```bash
./build.sh                       # build/Equa.app 与 build/Equa.html
./build.sh /自选路径/Equa.app     # 指定输出位置（必须以 .app 结尾）
```

本机 `swiftc` 与 Xcode 自带的新 SDK 可能不匹配，脚本默认使用 `/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk`，可用环境变量 `SDK` 覆盖。版本号只在 `src/Info.plist` 中维护。

## 打包 DMG

需要 dmgbuild（Python 3.10 用 1.6.7，Python 3.11+ 可用 2.0.0）：

```bash
python3 -m venv .venv-dmg
.venv-dmg/bin/pip install 'dmgbuild==1.6.7'
PYTHON="$PWD/.venv-dmg/bin/python" ./package.sh    # 输出 dist/Equa-<版本>.dmg
```

`package.sh` 在临时目录构建应用，用 [Artwork.swift](packaging/Artwork.swift) 绘制安装窗口背景，校验签名后由 [dmg.py](packaging/dmg.py) 生成 DMG。应用使用 ad hoc 签名，未经 Apple 公证。

## 代码地图

| 文件 | 内容 |
|---|---|
| [src/main.swift](src/main.swift) | 窗口、菜单、文件面板、历史记录存储、安装命令行工具 |
| [src/Pasteboard.swift](src/Pasteboard.swift) | 读写系统剪贴板中的 MathType 对象（WPS 与 Word 两种格式） |
| [src/Headless.swift](src/Headless.swift) | `equa` 命令行：在隐藏的 WKWebView 中运行同一套转换代码 |
| [src/index.html](src/index.html) | 界面结构与样式（含深色模式） |
| [src/ui.js](src/ui.js) | 公共工具与整篇文档页面 |
| [src/single.js](src/single.js) | 单个公式页面：粘贴、编辑、复制 |
| [src/history.js](src/history.js) | 历史公式；文件末尾负责启动 |
| [src/palette.js](src/palette.js) | 符号面板与 LaTeX 语法着色 |
| [src/math.js](src/math.js) | LaTeX 解析、MathML 预览、OMML 互转 |
| [src/encode.js](src/encode.js)、[src/mtef.js](src/mtef.js) | MTEF 5 编码与解码、OLE 复合文件 |
| [src/wmf.js](src/wmf.js)、[src/clipboard.js](src/clipboard.js) | WMF 高清或矢量预览、RTF 对象 |
| [src/doc.js](src/doc.js)、[src/roundtrip.js](src/roundtrip.js) | .docx 读取与 MathType / Word 公式回写 |
| [src/cli.js](src/cli.js) | 命令行接口、正文 LaTeX 转公式 |
| [skills/equa/SKILL.md](skills/equa/SKILL.md) | 给 AI 助手的使用说明，也会打进应用包 |

JS 文件由 `build.sh` 按固定顺序拼进同一个 HTML，共享全局作用域：

```text
config → mml-svg → jszip.min → mtef → math → doc → encode
       → wmf → roundtrip → clipboard → ui → palette → single → history → cli
```

## 数据流

```text
WPS / Word 复制的对象
  → Pasteboard.readFormula → handleClipboard
  → RTF 内的 OLE / WMF 注释 / 原始 MTEF → decodeMTEF → LaTeX

LaTeX
  → texInput → parseFormula → 语法树
      ├─ preview → MathJax SVG 实时预览
      └─ formulaPayload
           ├─ encodeMTEF → verifyMTEF → OLE（Equation Native）
           ├─ vectorPreview → WMF 高清或矢量预览
           └─ rtfEquation → 回读校验 → 系统剪贴板
```

公式结构（MTEF）与显示预览（WMF）分开保存。界面中预览正常只说明渲染成功；可编辑性要靠保存、重开、再复制回易式来验证。

## 测试

- **回归测试**：在浏览器打开 `build/Equa.html`，在控制台运行 [CLAUDE.md](CLAUDE.md) 中的「可复现的快速测试」，应返回 `PASS`。
- **命令行**：

  ```bash
  E=build/Equa.app/Contents/MacOS/Equa
  $E check '\frac{a}{b}' '\frac{1}'            # 第二条应报错，退出码 1
  python3 tests/compatibility.py
  printf '<p>Loss $\\alpha+\\beta$ and $5.</p>' > t.html
  textutil -convert docx t.html -output t.docx
  $E docx t.docx -o t-mt.docx -f              # 应报告 LaTeX 1 处
  ```

- **分段函数**。兼容性测试会检查五行和九行分段函数的高清与矢量 WMF，确认大括号连续、尖端无多余笔画。修改定界符渲染时还要检查含分式的两行分段函数。
- **实机往返**：新建 `M+1` → 复制到 WPS → 保存并重开 → 复制回易式改成 `M+2` → 粘回。发布前务必手动走一遍。
