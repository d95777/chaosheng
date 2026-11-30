# 潮生

《潮生》是一座建在海崖上的中式山城。听澜剑宗沿山势分布，石桥跨过浪涌，双涧飞瀑落入港湾，护山灵鲲从山门上方飞过。打开网页即可绕看全景，从听潮桥走进山门，或跟随灵鲲入海。

![灵鲲掠过听澜剑宗](docs/images/kun.webp)

## 场景如何生成

- **山体与建筑**。以程序生成的网格刻画断崖、层理和山脊，再沿高度与坡度布置殿阁、院落和山路。岩纹、瓦面和木石材质由噪声、着色器或 Canvas 在运行时生成。
- **潮汐与瀑布**。海面叠加多组不同方向的波浪，配合岸边泡沫、实时反射和水雾。瀑布沿崖面分段落下，并在水面形成扩散的水花。
- **云光与灵鲲**。程序噪声驱动云层与雾，光照和色调随视距变化。灵鲲的身体、鳍和长鬃随航线与入水状态动态变化。

场景美术使用 **0 张外部贴图**。下列图片是项目实景截图，仅用于本页展示。Three.js 的 SMAA 抗锯齿带有随代码内嵌的查找表。

## 项目截图

| 宗门全景 | 听潮桥 |
| --- | --- |
| ![听澜剑宗全景](docs/images/mountain-sect.webp) | ![石桥跨过山门前的潮水](docs/images/listening-bridge.webp) |

![礁岸、归舟与双涧瀑布](docs/images/coast.webp)

## 项目体积

| 统计范围 | 原始大小 | 压缩后 |
| --- | ---: | ---: |
| 项目源码与配置 | 约 658 KB | 约 303 KB（ZIP） |
| 网页生产构建 `dist/`，含 Three.js | 约 1.23 MB | 约 438 KB（gzip） |

源码体积统计 `src/`、HTML 入口、依赖清单、锁文件及构建和版本管理配置，ZIP 使用 DEFLATE 9 级。网页大小按构建输出的 HTML、CSS 和 JavaScript 计算，压缩体积为 Vite 构建报告中的 gzip 大小之和。README 截图只占仓库空间。实际网页传输量取决于托管服务器的压缩设置。

## 本地运行

使用 Node.js 20.19+（20.x）或 22.12+。

```bash
npm ci
npm run dev
```

浏览器打开终端显示的本地地址。鼠标拖动环顾，滚轮缩放；底部可切换视角，按 `H` 进入或退出沉浸模式。

## 构建与部署

```bash
npm run build
npm run preview
```

构建输出在 `dist/`。将其内容上传到静态网站，保留相对目录结构。

- `index.html` 是网页入口。
- `src/main.js` 负责场景初始化、镜头与交互，`src/` 下的其余模块负责地形、建筑、云海和灵鲲。
- `docs/images/` 存放本页的实景截图。

## 第三方内容

Three.js 采用 [MIT 许可](docs/THREE-LICENSE.txt)。弟子的头部与手部基础网格来自 [MakeHuman hm08](https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/3dobjs/base.obj)，原始素材为 CC0。
