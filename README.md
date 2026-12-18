<p align="center"><img src="docs/icon.png" width="140" alt="易式 Equa"></p>

<h1 align="center">易式 Equa</h1>

<p align="center">
  <b>用 LaTeX 写 MathType 公式</b><br>
  粘进 WPS / Word，或一条命令把整篇 .docx 的公式转成 MathType
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.0.1-D97757?style=flat-square" alt="version">
  <img src="https://img.shields.io/badge/macOS-13%2B%20·%20Apple%20芯片-1F1E1D?style=flat-square&logo=apple" alt="platform">
  <img src="https://img.shields.io/badge/MathType-Equation.DSMT4-B95A35?style=flat-square" alt="format">
  <img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="license">
</p>

<p align="center">
  <a href="#安装">安装</a> ·
  <a href="#功能">功能</a> ·
  <a href="#用-ai-写带公式的-docx">AI / 命令行</a> ·
  <a href="使用说明.md">使用说明</a> ·
  <a href="DEVELOPING.md">开发</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
    <img src="docs/screenshot.png" width="820" alt="易式的单个公式页面：左侧是历史公式，右侧是实时预览和 LaTeX 编辑框">
  </picture>
</p>

> [!NOTE]
> 易式完全在本机运行：不联网、不需要安装 MathType，只在你粘贴时读取剪贴板。
> 导出的公式是标准的 MathType 对象（`Equation.DSMT4`），保存后可以再复制回易式继续编辑。

## 安装

1. 从 [Releases](../../releases) 下载 `Equa-<版本>.dmg`；
2. 打开安装盘，把「易式」拖进「应用程序」；
3. 第一次打开时，在「应用程序」中**按住 Control 点按「易式」→ 打开**。

> [!IMPORTANT]
> 需要 Apple 芯片的 Mac 和 macOS 13 或更高版本。

## 功能

|              |                                                                                                      |
| ------------ | ---------------------------------------------------------------------------------------------------- |
| **单个公式** | 在 WPS / Word 中复制一个 MathType 公式，粘到易式里用 LaTeX 修改，再粘回去；也可以直接输入 LaTeX 新建 |
| **历史公式** | 复制过的公式自动记在左侧，按日期分组，可搜索、单条删除、一键清除                                     |
| **符号面板** | 结构、希腊字母、运算与关系、字体四组按钮；先选中文字再点「分式」「根号」会自动包裹                   |
| **整篇文档** | 打开 .docx，逐条查看和修改正文中的 MathType 与 Word 公式，导出为全 MathType 或全 Word 公式的副本     |
| **命令行**   | `equa docx` 把正文里的 `$…$` LaTeX 和 Word 公式一次转成 MathType，适合交给 AI 调用                   |
| **预览模式** | Word 默认使用矢量预览，WPS 默认使用高清预览。可手动切换，两种模式都保留 MathType 公式数据                             |

## 快速上手

**修改 WPS 里的公式**

1. 在 WPS 中选中公式，按 <kbd>⌘</kbd> <kbd>C</kbd>；
2. 切到易式，按 <kbd>⌘</kbd> <kbd>V</kbd>，在下方 LaTeX 框中修改，上方实时预览；
3. 按 <kbd>⌘</kbd> <kbd>↩</kbd> 复制为 MathType，回到 WPS 选中旧公式再粘贴。

**新建公式**：按 <kbd>⌘</kbd> <kbd>N</kbd>，输入 LaTeX，例如：

```latex
\mathcal{L} = \frac{1}{N}\sum_{i=1}^{N}{(x_i-y_i)^2}
```

更多操作（Word 目标、整篇文档的导出选项、输入技巧）见 [使用说明](使用说明.md)。

## 用 AI 写带公式的 .docx

写审稿回复、报告时，可以让 AI 照常生成 .docx，再用一条命令把公式转成 MathType。

1. 菜单栏选择 **易式 → 安装命令行工具…**；
2. 让 AI 把公式写成 `$x_i^2$`（行内）或独占一段的 `$$…$$`；
3. 运行：

```bash
equa docx 审稿回复草稿.docx -o 审稿回复.docx
```

正文中的 LaTeX 和已有的 Word 公式都会变成可编辑的 MathType 对象。输出只有一行，写错的公式保留为文字并逐条报告，适合 AI 读取。

| 命令                              | 作用                                         |
| --------------------------------- | -------------------------------------------- |
| `equa docx <输入> [-o 输出] [-f] [--word]` | 转换 .docx 中的 LaTeX 与 Word 公式           |
| `equa check '<LaTeX>' …`          | 只校验，不写文件；`-` 表示从标准输入逐行读取 |
| `equa copy '<LaTeX>' [--word]`    | 把一个公式放到剪贴板，默认供 WPS 粘贴        |
| `equa rtf '<LaTeX>' [-o 文件] [--word]`    | 输出单个公式的 RTF                           |

`copy`、`rtf`、`docx` 默认使用 WPS 高清预览。面向 Word 时加 `--word` 生成矢量预览。

退出码：`0` 全部成功，`2` 已写出但有公式未转换，`1` 失败。默认不覆盖已有文件，覆盖请加 `-f`。

> [!TIP]
> 把 [skills/equa/SKILL.md](skills/equa/SKILL.md) 放进 AI 助手的技能目录（如 Claude Code 的 `~/.claude/skills/equa/`），
> 或在菜单中选择 **复制 AI 使用说明** 粘贴给 AI，它就知道该怎么写公式、怎么调用 `equa`。

## 支持范围

- **LaTeX**：上下标、`\frac`、`\sqrt`、`\hat`、`\tilde`、`\sum` `\prod`、`\int` `\iint` `\iiint` `\oint`、`\left…\right`（可单侧，如 `\left.…\right|`）、
  矩阵 `matrix` `pmatrix` `bmatrix` `Bmatrix` `vmatrix` `Vmatrix`、分段函数 `cases`（也接受 `\left\{\begin{array}{ll}…\end{array}\right.`）、`\mathcal` `\mathbf` `\boldsymbol` `\bm` `\mathbb` `\mathrm`、希腊字母、常用运算与关系符号、函数名；
- **文档**：正文中的 MathType（`Equation.DSMT4` / `Equation.3`）与 Word 原生公式（OMML）；
- **已验证**：Mac WPS 12.1 的复制、粘贴、保存、重开再编辑往返。

