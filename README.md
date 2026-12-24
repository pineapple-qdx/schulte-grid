# 舒尔特方格 · 冬日版

**[在线玩舒尔特方格](https://pineapple-qdx.github.io/schulte-grid/)**

一款可以直接在浏览器里玩的舒尔特表格游戏。15 关，从 3×3 到 7×7。不限时、不评星，可以自由选关，完成一局就会记录用时。

![冬日版游戏界面，雪山松林前的 3×3 舒尔特方格和计时面板](docs/desktop.png)

## 开始游戏

下载或解压后，用浏览器打开根目录的 `index.html`。这个文件内置了全部样式、脚本和插画，可以单独复制到电脑上离线使用。在手机上，推荐用浏览器打开部署后的网页链接。

1. 点击 **1** 开始计时，再按从小到大的顺序点完所有数字。点错只会短暂提示。
2. 可在开始前点「换一盘」重新打乱数字。练习中点「暂停」可以休息或重新开始。切到后台时也会暂停。
3. 完成后可进入推荐的下一关、重玩或自由选关。第 15 关结束时可以回到第 1 关。

| 方格 | 点过的数字淡出 | 点过的数字略微变淡 | 点过的数字保持原样 |
| --- | --- | --- | --- |
| 3×3 | 第 1 关 | 第 2 关 | 第 3 关 |
| 4×4 | 第 4 关 | 第 5 关 | 第 6 关 |
| 5×5 | 第 7 关 | 第 8 关 | 第 9 关 |
| 6×6 | 第 10 关 | 第 11 关 | 第 12 关 |
| 7×7 | 第 13 关 | 第 14 关 | 第 15 关 |

| 自由选关 | 第 7 关进行中 | 第 15 关 |
| :---: | :---: | :---: |
| ![关卡选择](docs/levels.png) | ![5×5 数字淡出](docs/mobile.png) | ![7×7 方格](docs/advanced.png) |

### 操作和记录

- 右上角的雪花按钮可以开关飘雪，偏好保存在当前浏览器里。点中 1 后，雪花会停下来。系统开启「减少动态效果」时只显示静态雪花。
- 支持触屏和鼠标。在方格中可用方向键移动焦点，回车或空格确认，按 `P` 暂停或继续。
- 计时从点中 1 到点中最后一个数字，精确显示到百分之一秒。暂停、查看记录和阅读玩法的时间不计入本局。未完成的练习不会写入记录。
- 「用时记录」可查看每次完成的日期、关卡和用时，支持按关卡筛选。打开页面默认从第 1 关开始，已完成的关卡会在选关页显示对勾。
- 游戏不需要账号，不加载第三方资源。记录仅保存在当前浏览器的本地存储中，不上传或跨设备同步。隐私模式、浏览器禁用存储或清理站点数据都可能令记录无法保留。若无法写入本地存储，游戏会提示并在本页临时保留记录。

## 发布到 GitHub Pages

1. 解压源码包，将解压后的文件提交到 GitHub 仓库。确认 `index.html` 位于仓库根目录。若只想发布游戏，单独上传这个文件也可以。
2. 打开仓库的 **Settings → Pages**。在 **Build and deployment** 下将 **Source** 设为 **Deploy from a branch**。
3. 选择实际提交文件的分支（通常是 `main`）和 **/ (root)**，点击 **Save**。
4. 等待部署完成，在 Pages 页面打开生成的链接。可以用手机和电脑访问同一个网址。

发布设置参见 [GitHub Pages 官方指南](https://docs.github.com/zh/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。

## 修改和测试

游戏运行、发布都无需安装依赖。要修改代码，请编辑 `src/` 中的源文件，再用 Node.js 运行以下命令。根目录的 `index.html` 会被重新生成。

```sh
node build.mjs
node --test tests/core.test.cjs
```

| 文件 | 作用 |
| --- | --- |
| `src/template.html` | 页面结构 |
| `src/style.css`、`src/winter.css` | 游戏布局、横竖屏适配、冬日配色和飘雪动效 |
| `src/core.js` | 15 关规则、随机排列、计时和数据校验 |
| `src/ui.js` | 点击与键盘操作、弹窗、暂停和本地记录 |
| `src/*.svg` | 标志、戴毛线帽的小鸟、雪山松林、棋盘积雪和操作图标 |
| `build.mjs` | 将源文件合并为单个 HTML |
| `tests/core.test.cjs` | 不依赖浏览器的规则测试 |
| `tests/playthrough.cjs` | 可选的浏览器通关测试 |

需要在浏览器自动完成全部 15 关时，可以安装 Playwright 后执行下面的测试。测试使用独立的临时浏览器环境。

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/playthrough.cjs
```

可用环境变量 `GAME_BROWSER` 指定已安装的 `chrome`、`msedge`、`firefox` 或 `webkit`。将 `GAME_MOBILE` 设为 `1` 可切换为触屏模拟。
