# 李勃老师 · 个人网站

> 从零开始，建立技术直觉。

本仓库是 [李勃老师.com](https://xn--ygr25xpohxwz.com/) 的源码，基于 Hugo 和 Hugoplate 构建，另有 [GitHub Pages 镜像](https://joylibo.github.io)。

## 站点内容

- 首页介绍课程系列，展示最近发布的课件和博客。玩转 Agent 和深度学习仍在筹备中。
- 《零到全栈》按模块和课次排列，博客按时间倒序排列。
- 「关于」介绍课程理念与学习路径。

```
content/english/                     # 沿用原目录名，内容语言为简体中文
├── _index.md                        # 首页
├── zero-to-fullstack/lessons/       # 课件，如 module-1-1.md
├── blog/                            # 博客文章
├── about/                           # 站点介绍
├── authors/                         # 作者资料
├── categories/                      # 分类页配置
├── tags/                            # 标签页配置
└── sections/                        # 首页内容片段，不单独发布
```

## 课程路线图

`data/courses.yaml` 集中维护课程系列顺序、卡片配置、稳定的 GA 事件名及模块的名称、分类和阶段目标。课次仍以 `content/english/zero-to-fullstack/lessons/module-N-M.md` 为源；标题、简介、日期、权重、草稿状态由 Markdown front matter 决定。无需在数据文件重复列出所有课次。

课程总览按模块列出 Hugo 已发布的全部课件（模块内按 `weight` 排序）。未匹配到模块的课件归入「其他课件」，避免遗漏。首页卡片、分类顺序和 `llms.txt` 使用相同的课程数据；原有课件 URL 不变，旧课程列表的 `/page/1/` 至 `/page/4/` 跳转到总览。 原博客 `/blog/why-learn-fullstack-in-ai-era/` 由 Hugo alias 跳转至课件 1.1；只为确有对应内容的旧地址建立跳转，已删除的主题示例页仍返回 404。新增课次按既有文件命名和权重编排即可自动进入目录，未来课程启用时再补对应 section 和模块信息。

生产构建后，可运行 `npm run check:roadmap` 检查课件完整性、索引顺序、旧分页入口及埋点事件名是否重复。

课程目录只在浏览器存在有效阅读记录时显示「上次阅读」，链接到最近打开的课件及上次所在的章节标题。仅在当前浏览器的 `localStorage` 保存课次 ID 和章节锚点，不发送服务端，不推断学习完成状态，也可以直接清除记录。

## 站内搜索

Hugo 构建时生成 `searchindex.json`。索引正文按实际 HTML 标题划分为章节，`headings` 与正文段落一一对应，提供真实标题和锚点；保留原 `content` 字段，避免重复存储正文。浏览器只在打开搜索时读取索引，不依赖外部搜索服务。

搜索支持中英文关键词、空格分隔的多词查询、课次编号以及大小写/全角兼容。标题、章节标题、简介、标签和正文按相关性排序；摘要显示匹配上下文并突出关键词，正文命中可以直接跳转到相应章节。发布后运行 `npm run check:search`，验证索引对应关系、真实锚点和代表性查询。

## 订阅与索引

生产构建会生成以下文件。

- [RSS](https://xn--ygr25xpohxwz.com/index.xml) 按发布时间倒序列出课程和博客，与站内搜索共用 `config/_default/params.toml` 中的 `mainSections`。
- [站点地图](https://xn--ygr25xpohxwz.com/sitemap.xml) 保留分类和标签入口，省略单个标签的聚合页。标签仍可浏览。
- [文章索引](https://xn--ygr25xpohxwz.com/llms.txt) 按课程和博客组织，链接到各篇文章目录下的 `index.md`。网页是文章的规范地址。
- [爬虫规则](https://xn--ygr25xpohxwz.com/robots.txt) 给出站点地图和文章索引的地址。

## 搜索与分享

网站提供两种比例的分享图。微信等使用方形缩略图的场景，标题由卡片单独显示，因此 `og:image` 使用不带文字的方图。首页和课程用小恐龙，博客和关于页用个人肖像。X 大图卡片和搜索结构化数据继续使用 1200 × 630 的横版文章封面。

安装依赖时，`postinstall` 会将仓库里的霞鹜文楷解压为 `assets/share-font.ttf`。这个文件仅用于生成图片，不随网站发布。更新依赖后请先运行一次 `npm ci`。

写文章时，默认沿用文章标题和简介。如需单独调整，可在 Markdown 文件头部选填以下字段。

- `meta_title` 和 `meta_description` 调整搜索和分享用的标题与摘要。站名和课次由模板添加。
- `share_title` 只调整横版封面中的标题。长标题可以用双引号和 `\n` 指定换行，例如 `share_title: "把存储从 SQLite\n切换到 PostgreSQL"`。
- `meta_image` 指定自备的分享图路径，同时替代方图和横版封面。`meta_image_alt` 可补充图片说明。

## 图片加载与原图

课件继续在 Markdown 中引用原路径 `/images/...`，不需要手工制作多套图片。正式网站构建时，Hugo 会为本地静态图生成适合不同屏幕的较小 WebP 版本，保留原图用于点击放大；后续图片由浏览器按需加载。首页插画也使用响应式尺寸。Toy 构建不额外打包这些衍生版本，以控制资源包体积。

构建后可执行 `npm run check:images` 检查首页和示例课件的图片路径、加载属性及原图入口。

## 字体分包维护

霞鹜文楷采用高频包和按需下载的长尾包。新内容中的少数新字可能触发较大的长尾文件。更新文章或课件后，可定期在本地增量刷新字体：

```bash
npm ci
python3 -m pip install fonttools brotli
python3 scripts/fontSplit.py --refresh
```

提交新增的 `static/fonts/wenkai/*-extra.*.woff2` 和更新后的 `assets/css/fonts-generated.css`。原有核心包及长尾包的内容哈希不会变化，浏览器只在需要新字时下载小补充包。旧补充包仍保留以兼容缓存中的 CSS。只有需要重新规划完整分包时，才运行无参数的 `python3 scripts/fontSplit.py`。

## 本地开发

**前置要求：** 已安装 [Hugo](https://gohugo.io/installation/)（extended 版本）和 Node.js

```bash
# 安装依赖
npm ci

# 启动本地预览（含热更新）
npm run dev

# 构建生产环境静态文件
npm run build
```

本地预览地址：`http://localhost:1313`

## 项目文件结构

```
.
├── content/english/     # 所有内容（Markdown）
├── static/              # 静态资源（logo、favicon、图片等）
├── themes/hugoplate/    # 主题（不直接修改主题文件）
├── layouts/             # 自定义模板（覆盖主题默认）
├── assets/              # 自定义样式与脚本
├── config/              # 站点配置（导航、参数等）
└── hugo.toml            # 主配置文件
```

## 部署

Vercel 只用于验收测试；Ubuntu 自托管网站和 GitHub Pages 是正式发布目标。只有推送到 `master` 分支，或在该分支手动运行对应工作流，才会触发正式站发布。

### 测试与验收（Vercel Preview）

1. 从最新的 `master` 创建 `preview/<主题>` 分支，在该分支修改和提交。
2. 需要验收时才推送这条分支，例如 `git push -u origin preview/navigation`，等待 Vercel Preview 构建。其他分支（包括 `master`）不自动触发 Vercel。
3. 验收时使用该次部署的唯一 URL，而非总是指向最新版本的分支 URL。预览使用与正式站一致的 Hugo Extended 版本、构建命令和回归检查，但绑定独立的预览域名，禁止索引并关闭正式站 GA 统计。
4. 验收通过后将已验收的提交合入 `master`（如果之后有源码变更，先重新验收）。GitHub Actions 只发布正式站，不会再触发 Vercel 构建。保留分支直到正式发布验证成功，再按需清理。

`vercel.json` 仅启用 `preview/**` 的 Git 自动部署，且预览构建脚本拒绝 Vercel 的 Production 环境。三种构建共用 `npm run check:site`（目录、搜索、图片、第三方资源、对比度），全部通过后才部署。Toy 仍按原有独立流程构建。

### 自托管服务器（Ubuntu / Nginx）

推送到 `master` 后，`Deploy Hugo site to Ubuntu` 会在 GitHub Actions 的 Ubuntu 24.04 runner 上构建，再用 `rsync` 直接更新服务器上的 `/home/ubuntu/joylibo.github.io/public/`。也可以在 Actions 页面选中 `master` 手动运行。

首次启用时，在仓库 **Settings → Environments** 创建 `production-ubuntu`，允许 `master` 部署，并添加两个 Environment secrets：

- `UBUNTU_DEPLOY_SSH_KEY`：专用且不设口令的 SSH 私钥全文。将对应公钥加入服务器 `ubuntu` 用户的 `~/.ssh/authorized_keys`。
- `UBUNTU_DEPLOY_KNOWN_HOSTS`：从可信渠道核验过的服务器 SSH 主机公钥行，格式为 `182.254.229.21 ssh-ed25519 <服务器主机公钥>`。可通过已有的可信 SSH 会话读取服务器的 `/etc/ssh/ssh_host_ed25519_key.pub`，取前两列并在前面加上 IP。

服务器需要安装 `rsync`，允许 GitHub Runner 连接 SSH 端口，并确保 `ubuntu` 用户能写入目标目录。同步时会删除目标目录中本次构建已移除的文件，因此 `public/` 应只存放构建产物。发布后无需重载 Nginx。

#### 手动构建

如果需要在服务器上手动更新，可使用和 CI 一致的 Hugo Extended 版本（当前为 `0.160.0`）：

```bash
cd ~/joylibo.github.io
git pull --ff-only
npm ci
npm run build
```

如需逐步执行，也可以继续使用原来的方式：

```bash
npm ci
node scripts/themeGenerator.js
hugo --gc --minify
```

`npm run build` 已经包含主题 CSS 生成和 Hugo 构建，并在原有步骤的基础上统一使用项目约定的缓存清理、输出目录清理等参数。以上两种构建方式选择一种即可，不需要重复执行。

`npm ci` 会严格按照 `package-lock.json` 安装依赖，更适合服务器和 CI 环境；本地开发时继续使用 `npm install` 也可以。

手动构建的静态文件会输出到 `public/` 目录。

#### Nginx 配置

自动部署和手动构建使用同一个 `public/` 目录。`server_name` 应填写实际访问的域名。

如果使用中文域名，Nginx 配置中建议使用 Punycode，而不是直接写中文域名。例如 `李勃老师.com` 对应的 Punycode 是 `xn--ygr25xpohxwz.com`：

```nginx
server {
    listen 80;
    server_name xn--ygr25xpohxwz.com;

    root /home/ubuntu/joylibo.github.io/public;
    index index.html;

    error_page 404 /404.html;

    location = /manifest.webmanifest {
        types { application/manifest+json webmanifest; }
        try_files $uri =404;
    }

    location ~ ^(?<article_path>/(?:blog|zero-to-fullstack/lessons)/[a-z0-9_-]+/)index\.md$ {
        types { text/markdown md; }
        charset utf-8;
        charset_types text/markdown;
        add_header Link '<https://xn--ygr25xpohxwz.com$article_path>; rel="canonical"';
        try_files $uri =404;
    }

    location ~ \.(txt|md)$ {
        types {
            text/plain txt;
            text/markdown md;
        }
        charset utf-8;
        charset_types text/plain text/markdown;
        try_files $uri =404;
    }

    location / {
        try_files $uri $uri/ =404;
    }
}
```

修改 Nginx 配置后，检查并重载：

```bash
sudo nginx -t
sudo systemctl reload nginx
```

`hugo server` 只适合本地开发或临时预览，不建议作为正式线上服务。

### Bilibili Toy 静态构建

Toy 与网站共用同一份 Markdown 内容和 Hugo 模板，但使用独立的构建命令：

```bash
npm run build:toy
```

构建产物位于 `dist/`。该流程会自动把站内地址改写为可在 Toy 子目录中工作的相对路径，剔除重复字体文件，并检查路径与产物体积。若官方明确了资源上限，可通过 `TOY_MAX_MB` 设置严格预算，例如：

```bash
TOY_MAX_MB=50 npm run build:toy
```

普通网站继续使用 `npm run build`，产物仍位于 `public/`，两种构建互不覆盖。

## 相关链接

- Bilibili：[李勃老师](https://space.bilibili.com/427191943)
- GitHub：[joylibo](https://github.com/joylibo)

### 第三方资源与 Mermaid 图

- Google Analytics 仍使用原统计 ID；课程链接通过 beacon 排队发送事件，不等待统计回调再跳转。统计被拦截时不影响课程导航。
- 常用小图标改用本地内联 SVG（GitHub 使用 Octicons 的 MIT 版本，Bilibili 使用 Font Awesome Free 6.7.1 的 CC BY 4.0 图标）。
- Mermaid 代码围栏仍是课件源码。`npm run diagrams:prepare` 按 Markdown 内容哈希查找已生成的亮/暗 SVG；新增或修改 Mermaid 时才安装独立的固定版本渲染器并重新生成，不把 Mermaid JS 发给读者。`npm run diagrams:generate` 强制重建，默认 Linux x64 使用打包的 Chrome；macOS 可直接使用已安装的 Google Chrome，其他环境可设置 `MERMAID_CHROME`。提交源码时同时提交 `assets/mermaid/` 中的 SVG；图中文字使用嵌入的霞鹜文楷子集（见 `static/fonts/wenkai/OFL.txt`）。
- 保留旧 `/service-worker.js` 路径作为迁移 Worker，只删除本网站旧 Workbox runtime cache 并注销自身；不再注册新 Worker。保留网页 manifest。服务器应为迁移 Worker 配置可重新验证的 HTTP 缓存策略。
