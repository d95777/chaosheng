# 潮生

《潮生》是用 Three.js 构建的实时国风山海场景。听澜剑宗沿海崖而建，双涧飞瀑汇入港湾，银青长鬃的灵鲲从山门上方掠过。你可以从听潮桥步行入宗，御剑巡山，或跟随巡崖金翎飞向结婴天象中的灵树。

**[在线演示](https://d95777.github.io/chaosheng/)**　|　**[下载离线单文件 · 631.8 KB](https://github.com/d95777/chaosheng/raw/refs/heads/main/offline/chaosheng.html)**　|　[运行源码](#本地运行)　|　[部署到网站](#构建与部署)

离线使用时，将文件保存为 `chaosheng.html` 后双击打开。浏览器需支持 WebGL 2 与 Gzip 流式解压。Three.js 与场景代码已内嵌，可离线游览。

## 网页实际加载量

[GitHub Pages 在线演示](https://d95777.github.io/chaosheng/)在 Chrome 空缓存下实测下载 **523.8 KB**。三个请求均使用 Gzip，已包含 Three.js 和完整场景。

| 资源 | 线上下载量 | 解压后 |
| --- | ---: | ---: |
| HTML | 2,589 字节 | 6,476 字节 |
| CSS | 3,307 字节 | 11,643 字节 |
| JavaScript（含 Three.js） | 517,940 字节 | 1,401,049 字节 |
| **合计** | **523,836 字节** | **1,419,168 字节** |

表中只统计响应正文。计入响应头后，Chrome 网络面板记录的总传输量约为 **525.2 KB**。本次测试于 2026 年 12 月 12 日完成，实际流量会随缓存和服务器设置变化。

## 项目文件大小

| 内容 | 大小 |
| --- | ---: |
| 源码、构建脚本和配置 | 约 1.34 MB，单独打包 ZIP 约 533 KB |
| 离线单文件 | 631,791 字节 |
| 网站发布目录 `dist/` | 约 2.37 MB，含原文件、Brotli 和 Gzip 三套文件 |

源码统计不含说明文档、4 张实景截图、离线成品、构建产物及安装的依赖。全仓库下载还会包含文档、截图和离线成品。本文按 1 KB = 1,000 字节计算。

![灵鲲掠过听澜剑宗](docs/images/kun.webp)

## 场景如何生成

- **山体与建筑**。以程序生成的网格刻画断崖、层理和山脊，再沿高度与坡度布置殿阁、院落和山路。岩纹、瓦面和木石材质由噪声、着色器或 Canvas 在运行时生成。
- **潮汐与瀑布**。海面叠加多组不同方向的波浪，配合岸边泡沫、实时反射和水雾。瀑布沿崖面分段落下，并在水面形成扩散的水花。
- **云光与灵鲲**。程序噪声驱动云层与雾，光照和色调随视距变化。灵鲲的身体、鳍和长鬃随航线与入水状态动态变化。
- **金翎与天象**。金翎低飞掠过听潮桥，在结婴时绕灵树盘旋。翼羽与尾羽的青焰随振翅翻卷，山雾沿地形分流。
- **无损压缩**。构建时对金翎截面和弟子网格编码，再逐项核对还原数据。岩壁和瀑布模块只引用所需的 Three.js 接口，减少打包体积。

场景美术使用 **0 张外部贴图**。下列图片是项目实景截图，仅用于本页展示。Three.js 的 SMAA 抗锯齿带有随代码内嵌的查找表。

## 项目截图

| 宗门全景 | 听潮桥 |
| --- | --- |
| ![听澜剑宗全景](docs/images/mountain-sect.webp) | ![石桥跨过山门前的潮水](docs/images/listening-bridge.webp) |

![礁岸、归舟与双涧瀑布](docs/images/coast.webp)

## 本地运行

使用 Node.js 20.19+（20.x）或 22.12+。

```bash
npm ci
npm run dev
```

浏览器打开终端显示的本地地址。鼠标拖动环顾，滚轮缩放。按 `T` 切换时辰，`R` 切换晴雨，`V` 切换画风，`H` 进入或退出沉浸模式。

## 构建与部署

安装依赖后，按需执行以下命令。

| 命令 | 用途 |
| --- | --- |
| `npm run build` | 生成网站发布目录 `dist/` |
| `npm run preview` | 在本地预览已构建的网站 |
| `npm run build:single` | 先构建网站，再生成 `offline/chaosheng.html` |

本站从 `gh-pages` 分支的根目录发布，`main` 分支保留源码和离线版。更新演示时，需重新构建并同步网页入口和 `assets/` 资源。

自行部署时，将 `dist/` 的内容上传到静态服务器，保留 `assets/` 相对路径。若使用构建生成的预压缩文件，Brotli 响应正文共 436,830 字节，Gzip 共 518,472 字节。GitHub Pages 使用自己的压缩设置。

浏览器访问原始文件名，服务器根据 `Accept-Encoding` 选择同名的 `.br`、`.gz` 或原文件。预压缩响应应保留原文件的 MIME 类型，设置对应的 `Content-Encoding: br` 或 `Content-Encoding: gzip`，并返回 `Vary: Accept-Encoding`。仅上传压缩文件不会自动启用协商。

网站入口是构建后的 `dist/index.html`。直接离线使用请打开 `offline/chaosheng.html`，保留内嵌数据原样，避免再次格式化。

## 第三方内容

Three.js 采用 [MIT 许可](docs/THREE-LICENSE.txt)。弟子的头部与手部基础网格来自 [MakeHuman hm08](https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/3dobjs/base.obj)，原始素材为 CC0。
