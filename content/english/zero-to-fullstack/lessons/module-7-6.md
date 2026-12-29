---
title: "模块 7.6：自动化发布与 CI/CD"
meta_title: ""
description: "从修改文字实验室首页的一个字开始，先用 Shell 脚本发布，再通过 GitHub Actions 构建前端、更新后端并验证部署。"
date: 2026-12-03T00:00:00+08:00
categories: ["部署与运维上线"]
tags: ["GitHub Actions", "CI/CD", "SSH", "自动化部署", "全栈"]
weight: 35
draft: false
---

> 通过自动化发布让我们后续的迭代更轻松。

## 前言

思考一件事情，如果我们想要在 zero-to-tech 网站首页上改一个字，把「作品」卡片上的那句「拼音和情绪，挖掘中文里的细节」里面的「**情绪**」改成「**情感**」，我们需要做什么？

![首页作品卡片上的文字实验室介绍](/images/module-7-6-home-featured-work.webp)

虽然只改一个字，但是对于我们的项目而言，要改两处，一处在后端，一处在前端。

这是因为我们设计这个页面的时候，在前端的`data/site.js`文件里写了这个文案，在后端的`backend/main.py`也写了这个文案。它的逻辑是：页面先显示前端的文案，通过 js 脚本请求后端的 `/api/profile`接口，等接口有了响应，再用返回的数据更新卡片。

> 这样设计的好处是，即使后端接口没有那么快响应，前端页面上也不至于是空白的

## 更新和发布流程

接下来我们就分别改前端和后端，并且走一遍发布流程，把上述「情绪」二字的变更部署上线。
### 在本地修改作品介绍

在本地项目里打开 `data/site.js` ，修改其中 `copy`字段的值，把「情绪」改为「情感」

```jsx
export const home = {
	heroTitle: "关于我",
	heroSubtitle: "项目，创意，灵感，心得，我的作品",
	featuredWork: {
		kicker: "作品",
		title: "文字实验室",
		copy: "拼音和情感，挖掘中文里的细节",
		linkLabel: "打开作品",
	},
	identity: {
		motto: "已识乾坤大，尤怜草木青",
		learning: "零到全栈",
	},
};
```

再打开`backend/main.py`，同样修改其中 `copy`字段的值，把「情绪」改为「情感」

```python
profile = {
	"heroTitle": "关于我",
	"heroSubtitle": "项目，创意，灵感，心得，我的作品",
	"featuredWork": {
		"kicker": "作品",
		"title": "文字实验室",
		"copy": "拼音和情感，挖掘中文里的细节",
		"linkLabel": "打开作品",
	},
	"identity": {
		"motto": "已识乾坤大，尤怜草木青",
		"learning": "零到全栈",
	},
}
```


改完之后，就可以在本地验证修改结果了。

#### 本地运行前端

```shell
cd ~/zero-to-tech
npm run dev
```

#### 本地运行后端

**macOS / Ubuntu**

```shell
cd ~/zero-to-tech/backend
source .venv/bin/activate
fastapi run
```

**Windows（PowerShell）**

```powershell
cd ~\zero-to-tech\backend
.\.venv\Scripts\Activate.ps1
fastapi run
```

启动之后，打开 `npm run dev` 在终端里显示的本地地址（通常是 `http://localhost:3000`），看首页「作品」卡片上的介绍。此时「情绪」应该已经改为「情感」了。

这个过程很轻松，在 AI 时代，这种迭代对于 AI 来说也是比较容易实现的。接下来我们就把注意力放在本地代码变更之后，如何把这个变更部署到服务器。

### 部署上线

#### 本地代码提交和推送

部署的第一步是把代码推送到远程 Git 仓库，可以用GitHub Desktop做，也可以用 Git 命令做（当然也可以让 AI 代劳）

**Git 命令**

```bash
cd ~/zero-to-tech
git add backend/main.py data/site.js
git commit -m "更新首页作品介绍"
git push
```

#### 服务器代码拉取

push 成功之后，代码就已经在远程仓库了，此时可以登录服务器，把代码从远程仓库 pull 到服务器上：

（如果你的用户名不是`ubuntu`，请把下面命令中的`ubuntu`改为你的实际用户名，本文后续的 ubuntu 用户名也是同样）

```bash
ssh ubuntu@你的服务器IP
```

登录后，在**服务器终端**执行：

```bash
cd ~/zero-to-tech
git pull
```

此时代码就已经更新了，但是现在若访问线上的页面，会看到首页的文字并没有变。这是因为服务器上前后端都还没有更新：

- 前端通过 Nginx 提供服务，而此时尚未构建，Nginx 正在读的是上次构建的 `out/`
- 后端通过 Uvicorn 提供服务，而此时运行中的 FastAPI 跑的是上次加载进内存的 Python 代码

**此时若希望前后端的改动都生效，需要分别在服务器上做前端构建和后端的重启**

#### 前端更新和构建

前端构建这一步值得注意的是，参与构建的不仅有源码，还有**依赖的库** 和 **配置文件**，不同的配置参与构建的构建产物也会不同，比如我们这个项目，构建时用的 API 地址不同，生成的前端代码里写入的地址也会不同。这非常关键。

在我们的项目中，构建命令是在**服务器的项目根目录**执行：

```bash
npm install
npm run build
```

第一步是按项目声明安装依赖（尽管我们本次改动并未涉及依赖的更新），第二步是构建。

等构建完成， `out/`中的内容才会真正更新，页面才会用上新的前端代码。

> 此时可以先不要重启后端，去看看页面上显示的是“情绪”还是“情感”，思考一下为什么

#### 后端更新和重启服务

接下来让 systemd 重新启动 FastAPI。在**服务器终端**执行：

```bash
sudo systemctl restart zero-backend
```

到这里，前后端都已经上线了。我们在线上的页面中也真正能看到「情绪」变为了「情感」

尽管后端只需要重启服务就可以更新了，但是我们需要认识到本次更新实际只改了一个字，后端并没有做任何的依赖的更新，如果这次改动还引入了新的 python 库的话，那么后端服务在重启之前，我们还需要先更新依赖：

```shell
backend/.venv/bin/pip install -r backend/requirements.txt
sudo systemctl restart zero-backend
```

这就是我们以后更新前后端代码时要执行的步骤。

## 通过 deploy.sh 实现自动化部署
### 通过脚本让部署自动化

刚才的流程里面，和部署相关的步骤还是很多的：

- 本地git 提交 + push
- 登录服务器并拉取代码
- 进入项目目录（即前端目录）做前端依赖的更新
- 前端构建
- 后端依赖的更新
- 通过 systemd 重启后端服务

另外还有一个步骤今天我们没有体验到：

- 更新配置文件

这些步骤今天自己做，我们还能记得在哪个目录敲哪条命令，但是过一段时间忘了怎么办？后面换成别人接手了怎么办？

目前我们的方案是通过`README.md`文件来记录这些步骤，而接下来我们要学习一种新的方法——部署脚本。

我们刚刚一条一条敲的命令，可以按顺序写进一个文件，在服务器终端里依次执行。这样的文件叫 **Shell 脚本**，通常用 `.sh` 作扩展名。我们可以给这个脚本命名为 `deploy-zero-to-tech.sh`

在**服务器终端**打开 Vim，把脚本放在当前登录用户的家目录。

```bash
vim ~/deploy-zero-to-tech.sh
```

按 `i` 进入插入模式，写入下面的内容（如果你的项目放在其他目录，就把 `cd ~/zero-to-tech` 改成自己的项目路径）。

```bash
#!/bin/bash
set -e

cd ~/zero-to-tech

echo "拉取代码"
git pull

echo "安装前端依赖，构建页面"
npm ci
npm run build

echo "更新后端依赖，重启服务"
backend/.venv/bin/pip install -r backend/requirements.txt
sudo systemctl restart zero-backend

echo "发布完成"
```

写好后按 `Esc`，输入 `:wq` 并回车，保存退出。

这个脚本不难读懂——从 `git pull` 到 `systemctl restart`，主线就是刚才手动走过的那几步，此外考虑到了前后端依赖的更新：

- 进入项目目录，拉取代码
- 做前端依赖的更新
- 前端构建
- 后端依赖的更新
- 通过 systemd 重启后端服务

可能稍微有些陌生的是 `npm ci`。它和我们平时用的 `npm install` 一样，都能安装依赖。只不过它会更严谨一些：如果 `package.json` 的要求和 `package-lock.json` 锁定的版本对不上，`npm install` 会尝试更新锁文件，而 `npm ci` 会直接报错。部署时我们希望按已经验证过的版本安装，所以这里用 `npm ci`。

> 如果在低配置云服务器上运行这个脚本的时候遇到磁盘I/O瓶颈导致构建过程卡死，可以尝试把`npm ci` 这一行更换为 `npm ci --no-audit --no-fund --maxsockets=2`
> 感谢 B 站网友“沈石2019”补充

后端则通过项目虚拟环境的 `pip` 读取 `requirements.txt` 安装依赖。

头两行也值得认识一下。`#!/bin/bash` 指定解释这个脚本的程序。`set -e` 让下面的发布命令一旦报错就停下来（例如前端构建失败，就不会接着重启后端）。中间的 `echo` 只是打印提示，方便我们在终端里看出进度。

有了这个脚本之后，以后我们再做部署，就可以只在服务器上运行下面这一行命令：

```bash
bash ~/deploy-zero-to-tech.sh
```

你现在也可以实际跑一次，熟悉它的输出。如果代码没有任何变更，`git pull` 会提示代码已是最新。

> 我们也可以把 `deploy-zero-to-tech.sh` 放在项目根目录，随代码一起提交。这样，`README.md` 里写完首次部署的步骤，后续更新只需要交代一句：登录服务器，进入项目根目录，运行 `bash deploy-zero-to-tech.sh` 即可。

---
## CI/CD 导读

### 在本地做前端构建

自从我们的课程进入「模块4-现代前端」，就引入了 “构建” 这个概念。无论是用 `vite`做构建还是用`Next.JS`自带的构建工具做构建，本质都是一样的——把我们方便管理、方便编写的源代码、依赖和配置转换为对浏览器友好的html、css、js等文件，即构建产物（我们的项目启用了 Next.js 的静态导出，构建产物会放在 `out/` 目录里）。

因为有了构建工具，我们在开发前端的时候可以更轻松。这本来是现代前端的进步，但是也让一些朋友感觉到烦恼——构建这件事情太占内存了，2G 内存的服务器经常跑不动。

虽然在上一节我们学习了配置 Swap，可以让我们在构建的时候有一些额外的可用资源，但是肯定也有一些朋友会不禁发问：既然 Nginx 要的只是前端构建产物，那么**构建这件事情为什么一定要在服务器上做？本地构建之后把构建产物上传到服务器上不可以吗？**

可以。如果我们在自己的电脑上**按线上配置**构建出一份 `out/`（构建产物），把它放到服务器上 Nginx 读页面的地方，那么也可以达到和服务器上做构建同样的效果。

这里的「按线上配置」有个细节很容易忘——构建的时候依赖前端配置文件，而本地的配置文件和服务器上的配置文件不同。

本地开发时，`.env.local` 里的 API 地址是 `http://localhost:8000`，而线上的配置用的则是空字符串。要是把 `localhost:8000` 写进了构建产物并部署到服务器上，就会出问题——用户点「开始分析」，浏览器就会去连他自己电脑的 8000 端口，而不是向服务器发起请求。这是在本地做前端构建需要考虑的。

这种先构建再上传的做法并不罕见。比如用前端框架给哔哩哔哩的 Toy 平台做项目，发布时就要把构建产物上传给平台。详情可见[Toy 官方发布检查说明](https://github.com/bilibili/toy/blob/main/skills/toy/references/content-checklist.md)。此外，一些博客框架，比如说 Hexo，也是用的这种本地构建的方式，**部署的时候只上传构建产物**。

### 把本地文件部署到服务器

那如果我们在本地做前端构建，怎么把构建产物上传到服务器呢？以前我们都是用`git push`把代码推到 GitHub，再到服务器上 `git pull`，能不能继续用这种方式上传构建产物呢？这么做在实现层面问题不大，但它是把"版本控制"当"部署工具"用，在工程实践上比较别扭：

- 每次把新版构建产物提交到 Git，旧版也会留在仓库历史里。发布的版本多了，仓库就会变大，进而变慢。
- 改一行源码，提交里可能会多出好几个构建文件，以后回看这次到底改了什么也费劲。哪次改完忘了重新构建，仓库里的源码和页面还会对不上。

所以如果真的在本地做构建的话，常见的做法是把构建产物直接从本地上传到服务器上，而不是让构建产物通过 git 远程仓库再走一遭。

#### 通过 scp 传输文件

这里我们就要学一个新的命令`scp`，这个命令有点类似于之前我们学过的`cp`，它与`cp`的区别是它可以跨设备做文件传输，用`scp`把一个文件`hello.txt`上传到服务器可以这样写：

```shell
scp hello.txt ubuntu@你的服务器IP:
```

这是一条在本地终端上执行的命令，macOS、Ubuntu 和装有 OpenSSH 的 Windows PowerShell 都可以这样写，左边的 `hello.txt` 是要传的文件，右边的 `ubuntu@你的服务器IP` 就是平时 `ssh` 后面跟的那一串。留意末尾多出来的冒号，冒号后面可以写服务器上的目标路径，留空就传到 `ubuntu` 的家目录。

可以先在本地找个空文件夹，用 VS Code 新建一个 `hello.txt`，写上「这句话写在我的电脑上」并保存，然后在这个目录里执行上面的命令。如果你平时用密码登录服务器，这里也会提示你输入 `ubuntu` 用户的密码。

如果要上传的不是一个`.txt` 文件，而是一个文件夹目录（比如说`out/`），要放到服务器的`/home/ubuntu/zero-to-tech/`目录下。**假设已经在项目根目录完成了前端构建，有了一份本地的`out`目录想要上传到服务器**，那这个命令可以这样写：

```shell
scp -r out/ ubuntu@你的服务器IP:zero-to-tech/
```

这条命令注意三点：
- `ubuntu` 用户的家目录就是 `/home/ubuntu`，所以相对路径 `zero-to-tech/` 等价于 `/home/ubuntu/zero-to-tech/`
- 这条命令的结果是 `/home/ubuntu/zero-to-tech/out/`，即 `out` 整个目录被放进去。
- 如果服务器上原本就已经有一个`/home/ubuntu/zero-to-tech/out/`目录，那么同名的文件会被直接覆盖，不同名的旧文件不会被删除。

注意第三点，它会对我们部署前端有影响：假设上次构建生成了 `app.3f2a1.js`（其中的 `3f2a1` 是根据文件内容算出来的一段 hash），并且上次构建的产物已经部署到服务器了。而这次我们改了代码，构建出来的文件名跟着变成了 `app.9c1b2.js`，同时我们本地的`out/`目录中已经没有之前的 `app.3f2a1.js`文件了。

此时如果用 `scp` 把新的 `out/` 传到服务器上，那么上述两个文件在服务器的`out/`目录中存在的是哪个？答案是两个都在。新上传的 `app.9c1b2.js`和上一次上传的 `app.3f2a1.js`此时都在服务器上。因为不同名的文件不会被覆盖。

而如果希望服务器上的 `out/` 和本地这一版`out/`保持一致，可以用另一个命令 `rsync`。

#### 通过 rsync 部署代码文件

把本地的 `out/` 和服务器的 `out/` 同步，可以这样写：

```shell
rsync -avz --delete out/ ubuntu@你的服务器IP:zero-to-tech/out/
```

>**对于Windows用户而言，`rsync` 是一个需要单独安装的程序，如果你的电脑上还没有安装这个工具，你可以安装，或者先把本文读完再决定是否还要安装。**

看一下命令两边的目录。左边的 `out/` 末尾带了斜杠，表示把**目录里的内容**同步过去。右边的 `zero-to-tech/out/` 是服务器上的前端构建产物所在的目录。

这个 `rsync -avz --delete` 命令做的事情就是把本地的文件夹同步一份到远程服务器，并且让服务器上的文件夹中的内容与本地的文件夹中的内容一模一样。

再看刚才那个例子，如果本地 `out/` 里已经没有 `app.3f2a1.js` 了，服务器的 `out/` 里也会把它删掉。

### 免密登录服务器、部署代码

如果你平时用密码登录 Ubuntu，刚才用 `scp` 或  `rsync` 传文件的时候，应该也输了一遍密码。能不能让服务器认得我们自己的电脑，以后直接用 `ssh` 登录、用 `scp` 或 `rsync` 传文件，不要再输入密码了呢？

之前在 3.4 把本地代码推到 GitHub 时，我们给自己的电脑配过一对 SSH 密钥。私钥留在电脑上，公钥交给了 GitHub，然后本地电脑就可以向 GitHub 推送、拉取代码了，不需要每次都输入密码。

其实 Ubuntu 服务器也一样，我们也可以把 SSH 密钥里面的公钥交给它。以后登录时也可以实现免密。

先在**本地终端**运行下面这条命令，查看我们已有的公钥（之前配置到 GitHub 的就是这个）：

```shell
cat ~/.ssh/id_ed25519.pub
```

复制以 `ssh-ed25519` 开头的完整一行。留意文件名末尾的 `.pub`，没有这个后缀的 `id_ed25519` 是私钥，私钥要留在自己电脑上。如果换过电脑，本机还没有密钥，可以先运行之前用过的 `ssh-keygen -t ed25519 -C "你的邮箱"`，按提示生成一对，再查看公钥。

接下来，照平时的方式用 `ssh ubuntu@你的服务器IP` 登录 Ubuntu 服务器。我们要把刚才复制的公钥加到 `~/.ssh/authorized_keys` 里。先在服务器终端执行下面三条命令：

```bash
mkdir -p ~/.ssh
chmod 700 ~/.ssh
vim ~/.ssh/authorized_keys
```

`mkdir -p` 会在目录还不存在时创建它，`chmod 700` 让这个目录只有当前用户能访问。用 Vim 打开文件后，把刚才复制的公钥粘贴进去。每把公钥占一行，如果文件里已经有内容，就另起一行。保存退出后，运行 `chmod 600 ~/.ssh/authorized_keys`，让这个文件只有 `ubuntu` 自己能读写。

留着这个服务器终端，在**自己电脑上新开一个终端**，再试一次：

```shell
ssh ubuntu@你的服务器IP
```

如果看到熟悉的 Ubuntu 命令提示符，而且这次没有要求输入 `ubuntu` 的账号密码，密钥登录就成功了。

在这个新窗口里输入 `exit` 回到本地。以后从这台电脑用 `scp` 或 `rsync` 往同一个账号传文件，也可以用刚才配好的密钥，不用再输入 `ubuntu` 的密码了。

### 从本地发布到服务器

现在我们在自己的电脑上已经能做两件事了：运行 `npm run build`，用本机的内存构建页面，再通过 `rsync` 把 `out/` 传到服务器，这就实现了前端的部署。

那后端呢？能不能也在我们自己的电脑上更新和重启服务器上的后端服务？

先做个小实验。在**本地终端**分别运行下面两行：

```shell
hostname
ssh ubuntu@你的服务器IP hostname
```

第一行打印的是自己电脑的名字，第二行打印的却是 Ubuntu 服务器的名字。

这就是远程执行服务器命令的写法： `ssh 用户名@服务器地址 命令`

就是把命令写在 `ssh 用户名@服务器地址`的后面， 那命令是以谁的身份执行的呢？

再试试下面这行：

```shell
ssh ubuntu@你的服务器IP whoami
```

输出是 `ubuntu`

如果命令里有空格，可以把整条命令放在双引号里。比如说下面这条查看后端服务的状态的命令：

```shell
ssh ubuntu@你的服务器IP "systemctl status zero-backend"
```

执行之后看到熟悉的 `Active: active (running)`，说明我们已经能在本地的电脑上让服务器执行命令了。

我们还可以用 `&&` 把多条命令连起来，前一条成功了，才会执行后一条。比如下面这条命令，服务器先进入项目目录，成功之后才会执行 `git pull`。

```shell
ssh ubuntu@你的服务器IP "cd ~/zero-to-tech && git pull"
```

这就可以实现“足不出户”地在本地敲命令，指挥服务器上的项目从远程仓库拉取代码。
#### 写一个本地版的部署脚本

思考一下，现在我们能在本地做前端构建，我们也能把本地的代码文件（包括前端构建产物）发送到服务器，我们甚至还能在本地运行服务器上的命令，那我们岂不是可以写一个运行在我们本地电脑上的部署脚本吗？

这个脚本只需要做如下的事情：

- 进入项目目录（即前端目录）做前端依赖的更新
- 在本地做前端构建
- 运行服务器上的 `git pull` 更新后端代码
- 运行服务器上的 `pip install` 更新后端依赖
- 运行服务器上的 `sudo systemctl restart` 重启后端服务
- 通过 rsync 上传前端构建产物到服务器

我们来写这个脚本。

在**自己电脑的家目录**新建 `deploy-zero-to-tech-local.sh`。下面沿用课程的项目路径 `~/zero-to-tech`，把 `server` 那一行换成你平时登录服务器用的地址。

> Windows 用户如果打算跟做，需要在能运行 Bash 的环境里执行这份脚本，并且能在里面使用项目的 Node.js、SSH 密钥和 `rsync`。如果暂时不打算跟做，先看懂脚本就行。


```bash
#!/bin/bash
set -e

server="ubuntu@你的服务器IP"
cd ~/zero-to-tech

echo "在本地构建前端"
npm ci
NEXT_PUBLIC_API_BASE_URL='' npm run build

echo "在服务器上更新后端代码和依赖"
ssh "$server" "cd ~/zero-to-tech &&
  git pull &&
  backend/.venv/bin/pip install -r backend/requirements.txt"

echo "重启后端"
ssh -t "$server" "sudo /usr/bin/systemctl restart zero-backend"

echo "把页面发布到服务器"
rsync -avz --delete out/ "$server:zero-to-tech/out/"
```

这个脚本和我们服务器上的那份`deploy-zero-to-tech.sh`类似，值得关注的有这样几处

- 定义了一个脚本内的变量`server`，当需要连接服务器的时候就用它
- 在构建语句之前把`NEXT_PUBLIC_API_BASE_URL`的值设为空字符串，这是为了和线上的前端配置文件保持一致。
- 重启后端那一行多了一个 `-t`，这样远端的 `sudo` 需要密码时，你可以直接在当前终端里输入。

写完之后可以**再给前后端分别改一些内容**，然后提交推送代码：

```bash
git add .
git commit -m "更新首页作品介绍"
git push
```

接下来运行这个本地版的部署脚本试一试，留意跑到「重启后端」时，终端有没有提示你输入密码。

```shell
bash ~/deploy-zero-to-tech-local.sh
```

脚本跑完，可以观察前后端的改动有没有生效。

#### 重启后端时要输密码吗？

刚才的脚本跑到「重启后端」时，你有没有看到 `[sudo] password for ubuntu:`？

有些人要输入服务器上 `ubuntu` 账号的密码，脚本才会继续，但有些人在这一步不需要输入密码，直接就过去了。明明用的是同一条命令，为什么会有这个差别？

因为这份本地版的部署脚本是通过 SSH 密钥以 `ubuntu` 的身份登录的服务器，而我们这里用 `sudo` 以 `root` 身份重启服务。重启后端这一步要不要输密码，取决于服务器给 `ubuntu` 配了什么规则。

我们可以在服务器上查一下。照平时的方式登录 Ubuntu，在**服务器终端**看一下自己账号的 `sudo` 规则：

```bash
sudo -l
```

比如我的服务器，输出里有这样一行：

```text
(ALL : ALL) NOPASSWD: ALL
```

这里 `NOPASSWD: ALL` 的意思是：在我这台服务器上，`ubuntu` 可以免密码执行所有 `sudo` 命令，自然也包括重启后端。

如果你刚才执行脚本的时候停下来等你输入密码，而你希望它能自己跑完，可以只给重启 `zero-backend` 这一条命令设置免密：

```bash
sudo visudo -f /etc/sudoers.d/textlab-deploy
```

写入下面这一行，保存退出。（如果你用的不是`ubuntu`账号，记得把开头的 `ubuntu` 换成实际的用户名）

```text
ubuntu ALL=(root) NOPASSWD: /usr/bin/systemctl restart zero-backend
```

这条规则把免密范围写到了具体的服务名。

设置之后回到**本地终端**，可以单独验证重启这一步：

```shell
ssh ubuntu@你的服务器IP "sudo -k -n /usr/bin/systemctl restart zero-backend"
```

如果命令执行成功，就说明现在不用输密码也能重启后端了。

最后，把本地 `deploy-zero-to-tech-local.sh` 里重启后端的那一行换成下面这样。以后脚本可以直接跑完。

```bash
ssh "$server" "sudo -n /usr/bin/systemctl restart zero-backend"
```

注意这里添加了一个`-n`参数，有了这个参数之后，如果 `sudo` 需要输入密码，就立即报错，脚本会停下来。

---

现在每次改完代码，只要提交、推送到 GitHub，再在本地运行 `bash ~/deploy-zero-to-tech-local.sh`，就能把这一版发到服务器上。前端在本地构建，服务器也省下了构建时占用的那部分内存。

不过，每次推送之后，我们还是得在自己的电脑上跑一下脚本。能不能让推送本身就触发发布呢？

可以。这就是CI/CD——每次把代码推送到 GitHub 的 `main` 分支，就让 GitHub 取出这次提交的代码，自动构建并检查结果，这个就叫**持续集成（CI）**。检查通过后，再把这一版自动发布到服务器，这就叫**持续部署（CD）**。GitHub Actions提供了CI/CD的整套方案，接下来我们就用 GitHub Actions 把这个流程跑起来。[GitHub Actions 简介](https://docs.github.com/en/actions/get-started/understand-github-actions)

## 通过 GitHub Actions 实现 CI/CD

再回顾一下，刚才我们本地版的部署脚本做了哪些事？先用 `npm run build` 构建前端，再通过 SSH 让服务器更新后端代码、安装依赖、重启服务，最后用 `rsync` 把构建好的 `out/` 传到服务器。这就是刚才那份 `deploy-zero-to-tech-local.sh` 做的事。

也就是说，**我们只在本地电脑运行了一次脚本，脚本就通过 SSH 登录 Ubuntu，把远程命令执行完了**，实现了服务器上的代码部署。

现在如果 GitHub Actions 想要帮我们做 CI/CD ，它会怎么做呢？

### GitHub Actions 简介

GitHub 可以按照我们的要求，给我们提供一台临时的电脑。比如我们想用 Ubuntu 24.04，它就给我们一台装好 Ubuntu 24.04 的虚拟机，来帮我们干我们指定的工作。工作做完，这台虚拟机就会被回收。

可以想一下：如果我们把代码推到 GitHub 上的 main 分支，GitHub 就临时给我们一台「电脑」，我们可以把推送的代码拉到这台临时的「电脑」上，然后我们还可以在这台电脑上放一把 SSH 私钥（这个私钥和我们服务器上 **`ubuntu` 用户的 `authorized_keys` 里登记的那把公钥**是一对）。

接下来，我们让这台「电脑」替我们做下面几件事：

- 安装前端依赖
- 按指定配置构建前端代码
- 通过 SSH 运行服务器上的 `git pull` 更新后端代码
- 通过 SSH 运行服务器上的 `pip install` 更新后端依赖
- 通过 SSH 运行服务器上的 `sudo systemctl restart` 重启后端服务
- 通过 rsync 上传前端构建产物到服务器

执行完上述步骤，是不是就完成了我们服务器上的前后端部署？完成部署之后即使这台电脑被GitHub销毁掉，对我们也没有影响了，因为部署已经完成了。

下次如果我们再有代码更新和推送，GitHub 就再临时给我们一台新的临时「电脑」，再做一次上述的事情。

**这就是通过 GitHub Actions 实现 CI/CD 的本质。**

假如说我们要做的事情在一台临时的电脑上还搞不定，那么我们甚至可以要求 GitHub 给我们提供多台「临时的电脑」。

怎么要求呢？或者说，我们用什么方式告诉 GitHub 我们要做的事情呢？

GitHub 把「什么时候开始、要做哪些事」这一整套安排叫作**工作流（workflow）**。一个工作流里可以安排一个或多个**作业（job）**，每个作业会分到一台新的**临时电脑（runner）**[GitHub 托管的 runner](https://docs.github.com/en/actions/concepts/runners/github-hosted-runners)。在每一个作业的内部，我们还可以定义多个**步骤（step）**，依次在这个作业所在的那台电脑上执行，作业执行结束电脑就会被回收。

你可以打开自己在 GitHub 上的 `zero-to-tech` 仓库，点上方的 **Actions**。下图是我第一次打开时看到的页面，GitHub 会在这里推荐一些工作流（workflow）模板。我们不使用这些模版，而是自己从头写一个工作流。

![首次打开仓库 Actions 页面时看到的工作流模板](/images/module-7-6-actions-get-started.webp)

GitHub Actions 的工作流支持用 YAML 语法编写，这是一种比 MarkDown 还要简单的语法，有兴趣可以自行了解，我不在这个语法上花时间做介绍了（我们大概率都是让 AI 写）。

先看一看工作流的结构：

```yaml
name: 工作流的名字

on: 什么时候触发这个工作流

permissions: 权限

jobs:
  jobname1:
    runs-on: 要什么样的电脑
    steps:
      - name: 步骤名称
        uses: 调用哪个现成的动作
        with: 给这个动作传哪些参数

      - name: 步骤名称
        run: 执行什么命令

      - name: 步骤名称
        env: 给这一步设置哪些环境变量
        run: 执行什么命令
  jobname2:
    runs-on: 要什么样的电脑
    steps: ...
```

我们只需要写一个这样的文件，GitHub Actions 就会照着我们写的，在特定的时机帮我们准备虚拟机、准备环境，在对应的虚拟机上执行命令。

这个文件如何提交给 GitHub 呢？有两种方式：
- 一种是直接在GitHub Actions的页面上点击 "set up a workflow yourself"，直接编辑
- 另一种是在项目的根目录中创建一个`.github/workflows/deploy.yml`文件

接下来我们就先试一试，写一个简单的工作流——每当我们推送一次代码，就让GitHub帮我们做一下前端构建（仅仅是构建，不需要推送到线上服务器）。

### 用 GitHub Actions 做前端构建

首先，在本地的项目根目录中新建`.github/workflows/deploy.yml`（中间的目录如果还没有，就一起创建）。

我们要做的事情比较简单，工作流中只需要一个作业（job）即可。接下来，我们需要确定几个事情：

- 工作流叫什么名字？
	- 我们就叫它“发布文字实验室”
- 作业叫什么名字？
	- 我们就叫它“publish”
- 作业使用的 runner 用什么系统？
	- 我们就用和服务器一样的 Ubuntu 24.04

确定了这几项之后，我们就可以开始编写 GitHub Actions 的部署脚本了。

你也可以让AI来写，但是这个脚本需要的项目上下文信息比较多，所以在写这个脚本之前请确保AI Agent能够读取到完整的项目代码。

Prompt:

```text
给当前项目写一个名为“发布文字实验室”的 GitHub Actions 工作流脚本，每次把代码推送到 GitHub 的 `main` 分支时触发。只定义一个名为 `publish` 的作业，使用 `ubuntu-24.04` 和 Node.js 24，运行 `npm run build` 构建前端。用 `npm ci` 安装依赖，构建时把 `NEXT_PUBLIC_API_BASE_URL` 设为空字符串。构建完成后，检查 `out/index.html` 和 `out/text-lab.html` 都存在且有内容。
```

你也可以直接复制下面这段内容：

```yaml
name: 发布文字实验室

on:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  publish:
    runs-on: ubuntu-24.04
    steps:
      - name: 取出这次提交的代码
        uses: actions/checkout@v6
        with:
          persist-credentials: false

      - name: 准备 Node.js
        uses: actions/setup-node@v6
        with:
          node-version: '24'

      - name: 安装前端依赖
        run: npm ci

      - name: 构建并检查页面
        env:
          NEXT_PUBLIC_API_BASE_URL: ""
        run: |
          npm run build
          test -s out/index.html
          test -s out/text-lab.html
          ls -lh out/index.html out/text-lab.html
```

先看 `on`、 `permissions`和 `jobs`：
- `on` 约定什么时候开始，这里是每次向 GitHub 的 `main` 分支推送代码；
- `permissions`指定工作流的权限。`contents: read` 的意思是允许工作流读取仓库里的代码；
- `jobs` 下只有一个作业，名为 `publish`，它的`runs-on` 选了 Ubuntu 24.04，`steps` 下面的四个 `name` 连起来，正好是一台新电脑从拿到代码到构建出页面的过程。

四个步骤中，两步用 `uses`，两步用 `run`，有什么区别？

- `uses` 可以直接用现成的动作。这里我们直接用了 **GitHub 官方提供的两个动作**：
	- 取出这次推送的代码（`actions/checkout`）
	- 准备好项目用的 Node.js 24（`actions/setup-node`）。
- `run` 后面写的就是终端命令。`npm ci` 和 `npm run build` 在本地脚本里都见过了，构建时用的 API 地址也一样是空字符串。最后用 `test -s` 检查首页和文字实验室页面的 HTML 文件都存在且有内容，再用 `ls -lh` 把这两个文件和大小列出来。

写好后，在**本地项目根目录**把这份新文件提交到 `main` 分支，推送到 GitHub：

```bash
git add .github/workflows/deploy.yml
git commit -m "用 GitHub Actions 构建文字实验室前端"
git push
```

回到刚才的 **Actions** 页面，就已经可以看到「发布文字实验室」了。

打开刚推送的那次运行，再点 `publish`。展开「构建并检查页面」，往下翻，能看到和本地很像的 Next.js 构建输出，以及最后列出来的 `out/index.html` 和 `out/text-lab.html`。

这两个文件就是 GitHub 的电脑替我们构建出来的。如果出现红叉，就说明运行出了问题，可以点开那一步看日志。

这就是用 GitHub Actions 帮我们做前端构建。这次构建并不是运行在服务器上，也不是运行在我们的本地电脑上，而是运行在 GitHub 给我们提供的一台临时虚拟机上。

现在我们线上的网站会有变化吗？不会有变化。

因为这次通过 GitHub Actions 构建出来的 `out/` 会在作业结束之后随着临时电脑一起被回收，并未部署到我们的线上服务器。接下来，我们可以在**同一个 `publish` 作业**里再加一步，在这台临时的「电脑」被回收之前，把构建产物传到服务器。

### 把前后端部署到服务器

经过了前面在本地电脑做构建和部署的练习，在一台「电脑」上把构建产物传到服务器对我们来说已经不是一个新鲜事了。用如下命令就可以做到：

```bash
rsync -avz --delete out/ ubuntu@你的服务器IP:zero-to-tech/out/
```

不过，如果这台电脑是 GitHub 给我们的一台临时的电脑，我们要帮它解决权限的事情。

#### 让GitHub Actions免密登录服务器

回想一下，我们自己本地电脑是怎么免密登录服务器的？

我们是之前生成了一对密钥，把公钥 `id_ed25519.pub` 登记到了服务器上 `ubuntu` 用户的 `~/.ssh/authorized_keys` 里，在本地电脑保留配套的私钥 `id_ed25519`。

我们前面反复强调这个私钥要保护好，不能给别人。因为别人一旦拿到了这把私钥，就能够以 `ubuntu` 的身份登录服务器了。

现在 GitHub Actions 给我们提供了一台临时的「电脑」，如果这台临时「电脑」也拿到了这把私钥呢？它能不能以 `ubuntu` 的身份登录？

能！

这就是平时要自己保管私钥的原因，也是我们接下来这个实验能做成的原因。

我们可以把这个私钥给到 GitHub Actions 提供的临时「电脑」，这样这台临时的「电脑」就可以远程登录我们的服务器了。但问题是`publish` 每次用的都是新电脑。钥匙放在哪里，才能让每次运行的那台新电脑都能拿到这个私钥呢？

我们可以把这个私钥交给 GitHub，让它帮我们保管。这样每次运行工作流的时候，那台临时的「电脑」都从 GitHub 去读取密钥就可以了。

此外，还有一个小小的问题需要处理。大家是否还记得，我们当初第一次在本地电脑通过 ssh 远程登录服务器的时候，会弹出一个提示：Are you sure you want to continue connecting，必须输入 `yes`才能继续。

![SSH 首次连接服务器时的主机身份确认提示](/images/module-7-6-ssh-host-confirmation.webp)

第一次输入 `yes` 之后，SSH 会把服务器的主机公钥记在本机的 `known_hosts` 里。下次连到同一台服务器，只要公钥没变，就可以跳过这次确认。而 GitHub 每次给我们的都是一台新电脑，临时电脑上没有这条记录，又没有人能替它输入 `yes`，连接就会失败，所以我们要提前把服务器地址和核对过的主机公钥写进它的 `known_hosts`，让这台临时的「电脑」信任我们的远程服务器。

具体做法如下：

1. **把我们本地的 SSH 私钥保存在GitHub上**：
	- 在本地电脑上执行`cat ~/.ssh/id_ed25519`，复制看到的私钥内容。
	- 登录 GitHub 网页，打开 zero-to-tech 项目的 **GitHub 仓库 → Settings → Secrets and variables → Actions**，在**Secrets** 里点**New repository secret**按钮，进入添加私钥的页面

	  ![在 Actions Secrets 页面新建仓库密钥](/images/module-7-6-actions-secrets.webp)
	- 在 Name 输入框中写入“DEPLOY_KEY”，在 **Secret** 输入框中粘贴完整私钥，点击 **Add secret**

	  ![填写仓库密钥的名称和值](/images/module-7-6-actions-new-secret.webp)
	
2. **把我们Ubuntu服务器的信息保存在GitHub上**：
	- 登录Ubuntu服务器，执行`cut -d ' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub`命令，复制输出的整行内容（`ssh-ed25519` 和后面那串字符）。
	- 登录GitHub网页，打开 zero-to-tech 项目的 **GitHub 仓库 → Settings → Secrets and variables → Actions**，在**Variables** 里点 **New repository variable** 按钮，进入添加变量的页面

	  ![在 Actions Variables 页面新建仓库变量](/images/module-7-6-actions-variables.webp)
	- 在 Actions variables / New variable页面中的 Name 输入框中写入“SSH_HOST_KEY”，在 Value 输入框粘贴刚刚在服务器上复制的那行内容（`ssh-ed25519` 和后面那串字符），点击下方的 **Add variable** 按钮完成添加。

	  ![填写服务器主机公钥变量 SSH_HOST_KEY](/images/module-7-6-actions-new-variable.webp)
	- 继续点击**Variables** 里的 **New repository variable** 按钮，在接下来的 Actions variables / New variable页面中的 Name 输入框中写入**DEPLOY_USER**，在 Value 输入框中写入服务器的登录用户名"ubuntu"

	  ![配置部署用户名变量 DEPLOY_USER](/images/module-7-6-actions-deploy-user.webp)
	- 继续点击**Variables** 里的 **New repository variable** 按钮，在接下来的 Actions variables / New variable页面中的Name* 输入框中写入“DEPLOY_HOST”，在 Value* 输入框中写入服务器的IP地址，点击 **Add variable** 按钮添加服务器HOST到GitHub

上述几步做完，我们就把下面几个值交给了 GitHub 来保管：

| 填在哪里      | 名字             | 值从哪里来                                  |
| --------- | -------------- | -------------------------------------- |
| Secrets   | `DEPLOY_KEY`   | 本地电脑 `~/.ssh/id_ed25519` 的完整私钥，包括首尾两行  |
| Variables | `DEPLOY_HOST`  | 平时 `ssh ubuntu@…` 里 `@` 后面的服务器 IP 或主机名 |
| Variables | `DEPLOY_USER`  | `@` 前面的登录账号，课程里是 `ubuntu`              |
| Variables | `SSH_HOST_KEY` | 刚才在服务器上复制的那一行 `ssh-ed25519 …`          |

这四个值可以用于让运行 `publish` 作业的临时电脑免密登录我们的服务器，具体怎么用呢？
#### 上传前端构建产物

回到**本地项目**，在 `.github/workflows/deploy.yml` 的 **publish** 作业下追加两个步骤：

- 准备 SSH 连接
- 上传前端构建产物

注意`- name` 和前面的步骤左对齐。先让临时电脑用上刚才的钥匙，再运行本地脚本里那条熟悉的 `rsync`。

> 用 Windows 的同学，即使本机没有安装 `rsync`，这里也可以跟做。因为这些都是在 GitHub Actions 提供的 Ubuntu 「电脑」上运行的。

```yaml
      - name: 准备 SSH 连接
        env:
          DEPLOY_HOST: ${{ vars.DEPLOY_HOST }}
          SSH_HOST_KEY: ${{ vars.SSH_HOST_KEY }}
          DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}
        run: |
          umask 077
          mkdir -p ~/.ssh
          printf '%s\n' "$DEPLOY_KEY" > ~/.ssh/id_ed25519
          printf '%s %s\n' "$DEPLOY_HOST" "$SSH_HOST_KEY" > ~/.ssh/known_hosts
          printf '%s\n' 'BatchMode yes' 'StrictHostKeyChecking yes' > ~/.ssh/config

      - name: 上传前端构建产物
        env:
          server: ${{ vars.DEPLOY_USER }}@${{ vars.DEPLOY_HOST }}
        run: rsync -avz --delete out/ "$server:zero-to-tech/out/"
```

这两步其实就是在建立和服务器的连接，并且通过 rsync 推送 `out/`目录下的构建产物到服务器。这个语法看不懂也没有关系，我们只需要知道它的作用，并且能描述即可，真写的时候可以让 AI 写。

在**本地项目根目录**提交工作流，把`.github/workflows/deploy.yml`的这些变更推送到 GitHub：

```bash
git add .github/workflows/deploy.yml
git commit -m "构建完成后把前端页面上传到服务器"
git push
```

推送之后，在 **Actions** 里打开最近一次运行就能看到这个工作流的每一个步骤的执行情况，展开「上传前端构建产物」，看到 `rsync` 的同步结果和绿色对勾，就说明 GitHub 的临时电脑已经成功把构建产物同步到了服务器。

以后，如果前端代码有任何的变更，只需要推送到 GitHub，就可以完成部署了，不需要我们再登录服务器做构建。

#### 更新并重启后端服务

前端搞定了，接下来我们再看后端。后端的部署方式和前端不同，前端的构建产物一传到服务器，Nginx 就能从指定的目录里找到新页面。后端的 Python 代码更新之后，还要重启正在运行的服务，新代码才会生效。

前面我们已经能通过 SSH 在本地电脑实现后端的部署，只需要**通过 SSH 让 Ubuntu 到项目目录里拉取代码，用 `pip install` 装好这一版需要的依赖，再用 `sudo systemctl restart` 重启后端**。

现在 GitHub 的临时电脑也能通过 SSH 做这件事，只需要在 `.github/workflows/deploy.yml` 的工作流中添加对应的步骤即可：

```yaml
      - name: 在 Ubuntu 上更新后端
        env:
          server: ${{ vars.DEPLOY_USER }}@${{ vars.DEPLOY_HOST }}
        run: |
          ssh "$server" bash -se -- "$GITHUB_SHA" <<'UBUNTU'
            cd ~/zero-to-tech
            commit=$1
            git fetch origin main
            if [ "$(git rev-parse FETCH_HEAD)" != "$commit" ]; then
              echo "main 已有新的提交，请查看最新一次推送的发布结果"
              exit 1
            fi
            test "$(git branch --show-current)" = main
            git diff --quiet HEAD --
            git merge --ff-only "$commit"
            test "$(git rev-parse HEAD)" = "$commit"

            backend/.venv/bin/pip install -r backend/requirements.txt
            sudo -n /usr/bin/systemctl restart zero-backend
            curl -fsS --retry 10 --retry-connrefused --retry-delay 1 \
              http://127.0.0.1:8000/api/profile -o /dev/null
          UBUNTU
```

这个步骤最好放在工作流里的「准备 SSH 连接」和「上传前端构建产物」之间，也就是让工作流先更新后端。这是为了避免新版页面已经成功部署，但是后端接口还没有来得及更新的那个“时间缝”里，访客的请求报错。

这段脚本如果读不懂，同样没关系。我们只需要知道它的作用，并且能描述即可。2026年，人类已经进入到了 AI 时代，回不去了。

接下来就可以把更新之后的 `.github/workflows/deploy.yml`  提交并推送到GitHub了：

```bash
git add .github/workflows/deploy.yml
git commit -m "发布前端之前先更新并检查后端服务"
git push
```

推送之后，在 **Actions** 里打开这次运行，就能看到「在 Ubuntu 上更新后端」先变绿，然后才是「上传前端构建产物」的那一步变绿，这就在同一个工作流里先后完成了前后端的部署。
### 工作流的并发控制

思考一下，现在我们每次 push 代码到 GitHub，都有一个单独的工作流做前后端部署，工作流的执行并不是瞬间完成的，整个流程走完大概需要几秒乃至几十秒的时间。

那么，如果我们先后快速做两次代码更新和 push（假设这两次push的时间只差 1 秒），那会怎么样？

答案是 GitHub 会运行两次部署工作流。

如果第一次和第二次相差只有 1 秒，那么第一次推送（假设它是版本A）和第二次推送（假设它是版本B）所触发的部署工作流就有可能同时运行，一起去做服务器的前后端部署。

有没有察觉到问题？

因为两次推送时间相邻的太近了，所以我们很难确定具体是哪一个工作流先跑完！

假设版本A的工作流已经更新了后端，还没来得及上传前端页面，这时我们又推送了版本B。如果版本B的工作流先跑完，那么此时服务器上部署的就是版本B的前端+版本B的后端。等版本A再执行上传这一步，它就会用自己构建好的前端页面覆盖版本B的前端页面。

于是我们可能会得到一个版本B的后端+版本A的前端的线上版本！

GitHub Actions 也考虑到了这个可能性。我们可以给整个部署工作流设置一个组名，同一组一次只运行一个。这样再遇到上述尴尬的情况，就会先让正在运行的 A 做完，B 等一等。让两个工作流串行。

在**本地项目**的 `.github/workflows/deploy.yml` 里，把下面几行加到 `jobs:` 前面，`concurrency:` 和 `jobs:` 左对齐。

```yaml
concurrency:
  group: textlab-production
  cancel-in-progress: false
```

`textlab-production` 是我们给这组发布起的名字。`cancel-in-progress: false` 表示保留正在运行的那一次。详情见[GitHub Actions 并发设置](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)

不过，你可能还有一个问题。就算 A 发布的时候 B 在等，但此时 GitHub 上的 `main` 已经到了 B。假如 A 的工作流这时让服务器直接 `git pull`，拿到的最新代码仍然会是 B 版本的Python代码，那在 B 版本前端更新之前的这个 “时间缝” 里，线上的情况就是 A 版的页面配上 B 版的后端。这种情况怎么避免？

其实我们前面的工作流里已经考虑到了这个场景了，所以后端更新代码用的并不是单纯 `git pull`, 而是先通过`GITHUB_SHA`拿到当前触发工作流的这次提交的提交号，然后在通过 git 更新代码之前会先查一下GitHub 上 `main` 的最新提交号和当前工作流里拿到的是否一致。如果不一致，Actions 会把这次运行标为失败，也不会再执行前端部署的步骤，这次发布工作流到此结束，正在等待的那个 B 工作流就可以开始部署自己的后端和页面了。

添加完`concurrency`配置之后， `.github/workflows/deploy.yml`就完成了。

### 验证前后端自动发布

打开自己的线上首页，「关于我」下面有一句「项目，创意，灵感，心得，我的作品」。尝试把它改为「灵感，创意，作品，心得」。

因为这句话也是前端先占位，后端接口再更新的，所以这个改动也是前后端都要改。

回到**本地项目**，分别改下面两行。

| 在哪里改                             | 改成什么                             |
| -------------------------------- | -------------------------------- |
| `data/site.js` 的 `home` 对象       | `heroSubtitle: "灵感，创意，作品，心得",`   |
| `backend/main.py` 的 `profile` 字典 | `"heroSubtitle": "灵感，创意，作品，心得",` |

本地改好、验证后，在项目根目录提交并推送。

```bash
git add .
git commit -m "更新首页副标题"
git push
```

这次推送以后，直接去 **Actions** 打开「更新首页副标题」对应的那次运行。等发布成功，分别打开首页的网页源代码和 `/api/profile`，就可以分别验证前后端的发布效果了：

1. **看前端。** 刷新首页的网页源代码，搜索「灵感，创意，作品，心得」。刚才这里还是旧文案，现在能找到新文案，说明新的 HTML 已经传到了 Nginx 提供页面的目录。
2. **看后端。** 刷新 `/api/profile`，看 `heroSubtitle`。它也变成了「灵感，创意，作品，心得」，说明线上 FastAPI 已经加载了新的 Python 代码。

如果 Actions 显示发布失败，就去 **Actions** 点开这次运行里**第一个标红的步骤**，再对照下面的表看日志。

| 停在哪里           | 先查什么                                                                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 构建并检查页面        | 看 `npm run build` 的报错，或检查 `out/` 里是否生成了上面两个 HTML 文件。这一步失败时，工作流还没连过服务器。                                                                           |
| 在 Ubuntu 上更新后端 | 如果 SSH 登录就失败，先核对服务器地址和部署密钥。如果提示 `main` 已有新的提交，去看最新那次推送的运行。如果是 `sudo` 要密码，检查部署账号的重启权限。服务启动失败时，在服务器上用 `sudo journalctl -u zero-backend -n 30` 看原因。 |
| 上传前端构建产物       | 看 `rsync` 的报错。连不上就核对服务器地址、22 端口和 SSH 密钥。已经连上却写不进去，就检查目标目录和账号的写入权限。修好后可以重新运行最新提交的工作流。                                                             |

至此，我们通过 GitHub Actions 实现了 CI/CD 
### CI/CD 的意义

你可能会思考一个问题——费这么大劲搞 CI/CD，有必要吗？

如果只打算把文字实验室上线一次，手动部署就够了。哪怕偶尔改个字，跑一次前面写好的部署脚本，也很方便。

CI/CD 的价值是标准化，而标准化是规模化的前提。

在真实的线上应用中，版本发布的工作往往复杂很多。即使是一个功能简单的网站，也可能同时部署在多台服务器上。比如说中国节点、欧洲节点、北美节点，部分静态资源还可能需要发布到 CDN，同时还可能会区分测试环境、灰度环境、线上环境。

更遑论提交的代码还可能来自团队里不同的人。把这些步骤写进工作流之后，不管这次是谁提交代码，都要先通过同样的检查，再按约定的顺序发布到各个节点。

对个人开发者而言，也有两个好处。一个是可以把测试流程写到工作流中，有问题早发现；另一个就是实实在在的方便，代码一推上去，很快就能看到发布结果，这种爽感一旦体验过就很难回去了。

## ⚠️ 安全 tips

### 给自动部署换一把专用密钥

前面我们通过配置`id_ed25519`私钥，让 GitHub Actions 能够免密登录我们的服务器。

`id_ed25519`和`id_ed25519.pub`这对密钥我们一直在用。在模块 3.4 那一节的时候，我们还把公钥加到了我们自己的 GitHub 账号上。如果私钥泄露了，拿到它的人既能登录这台 Ubuntu，也能用我们的身份推送、拉取 GitHub 仓库的代码。

**一台电脑可以有多对 SSH 密钥。** 自动发布文字实验室的工作流只需要登录我们的 Ubuntu 服务器，我们最好给它单独设置一对密钥。

此前我们生成密钥的命令是：

```shell
ssh-keygen -t ed25519 -C "你的邮箱"
```

它会生成 `id_ed25519` 和 `id_ed25519.pub`，如果我们想要生成一个专属于这次GitHub Actions的密钥对，可以用这样的命令：

```shell
cd ~/.ssh/
ssh-keygen -t ed25519 -f textlab-actions -C textlab-actions
```

留意新加的 `-f textlab-actions`，它给新钥匙另取了一个文件名。`-C` 后面的文字是公钥末尾的注释，等会儿方便我们在服务器上能认出哪一行是给 Actions 用的。首次创建时，接下来的提示按回车即可。如果提示文件已存在，先确认是哪把钥匙，避免覆盖。

现在在本机的 `~/.ssh/` 里运行 `ls`，就能看到两对密钥并排放着：

| 给谁用                    | 私钥                | 公钥                    |
| ---------------------- | ----------------- | --------------------- |
| 自己平时登录                 | `id_ed25519`      | `id_ed25519.pub`      |
| GitHub Actions 发布文字实验室 | `textlab-actions` | `textlab-actions.pub` |

在本机打开 `textlab-actions.pub`，复制完整的一行。像前面一样登录 **Ubuntu 服务器**，用 `vim ~/.ssh/authorized_keys` 打开登记个人公钥的文件，保留原来的公钥，另起一行粘贴部署公钥，保存退出。

保存之后，无论是用哪一把私钥，都可以用 `ubuntu` 身份免密登录服务器了。

我们可以验证一下，但是现在本地电脑上有两把私钥，怎么知道新加的这把能用？

回到**本地终端**的 `~/.ssh/` 目录，用 `-i` 指定这个私钥，再试一次熟悉的 `whoami`：

```shell
cd ~/.ssh/
ssh -i ./textlab-actions -o IdentitiesOnly=yes -o PreferredAuthentications=publickey ubuntu@你的服务器IP whoami
```

`-i` 选中刚生成的私钥，并且只尝试密钥登录，如果看到 `ubuntu` 时，就说明这一对密钥也配置成功了。

回到 **GitHub 仓库 → Settings → Secrets and variables → Actions**，在 **Repository secrets** 里编辑已有的 `DEPLOY_KEY`，把里面的值替换成 `~/.ssh/textlab-actions` 的完整私钥并保存。

这样就行了。

工作流还是从GitHub 的 `DEPLOY_KEY`里面取值，现在再取已经是新值了，所以 `deploy.yml` 一行都不用改。

这时可以回到 **Actions**，打开刚才「更新首页副标题」那次成功的运行，点 **Re-run all jobs**。这是同一次提交的再次部署，要看的是「在 Ubuntu 上更新后端」和「上传前端构建产物」能不能先后变绿。两步都通过，就说明用专用钥匙也能登录服务器、重启后端、上传页面了。[GitHub Actions 重新运行作业](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs)

### 可选：关闭服务器的 SSH 密码登录

经过这一节，我们在自己的电脑上不用密码就已经可以登录服务器了。

如果我们平时不频繁换本地电脑，其实可以把 SSH 密码登录关掉，以后都用密钥登录就可以了。

**先留着一个已经登录服务器的终端。** 在本地另开一个终端，和刚才验证部署钥匙一样，这次用你自己的钥匙试一下：

```shell
cd ~/.ssh
ssh -i ./id_ed25519 -o IdentitiesOnly=yes -o PreferredAuthentications=publickey ubuntu@你的服务器IP whoami
```

看到 `ubuntu`，说明我们自己原本的钥匙也能登录。接着，就可以放心在服务器上做设置了。

在服务器上新建一个 SSH 配置文件：

```shell
sudo vim /etc/ssh/sshd_config.d/00-textlab-login.conf
```

在文件里写入下面两行。第一行关闭密码登录，第二行也关掉通过交互提示输入密码的方式。Ubuntu 会按文件名顺序读取这个目录里的配置，这里用 `00-` 开头，是为了让这两项设置先于常见的云服务器默认配置被读到：

```text
PasswordAuthentication no
KbdInteractiveAuthentication no
```

保存后，在**服务器终端**执行下面的命令，让 SSH 服务重新载入配置：

```shell
sudo sshd -t && sudo systemctl reload ssh
```

配置重新载入后，先在新终端再用自己的钥匙连一次，再试一次只用密码连接：

```shell
ssh -o "PreferredAuthentications=password,keyboard-interactive" ubuntu@你的服务器IP
```

看到 `Permission denied`，而且全程没有出现输入服务器密码的提示，这就是预期结果。

## 模块 7 收官

这一节结束，我们的整个模块 7 也走完了。这个模块主要是在讲部署，并且中间还穿插了一节数据库。

现在我们的文字实验室已经运行在服务器上，可以稳定在互联网上提供服务了。它的部署架构如下：

```mermaid
flowchart LR
    Browser["浏览器"] -->|HTTPS| Nginx["Nginx"]
    Nginx -->|页面与静态资源| Files["前端构建产物 out/"]
    Nginx -->|/api/| Backend["FastAPI · 127.0.0.1:8000"]
    Backend -->|分析记录| DB["PostgreSQL · history 表"]
```

这是一种非常经典的架构——Nginx 直接提供 `out/` 里的前端页面，通过反向代理把 `/api/` 请求转给 FastAPI，后端再读写 PostgreSQL。

并且我们还配置了进程守护、域名和HTTPS，通过 GA 做了网页埋点。这已经是一个不折不扣的全栈项目了。如果你是从头开始看的这个系列课程，相信你已经能感觉到自己「内功」的进步。

但是，开发之路结束了吗？其实才刚刚开始。我们还有许许多多的东西没有体验到，比如说用户登录、认证、支付，再比如说小程序开发、手机 APP 开发、桌面应用开发，再比如 Docker 、K8s ，再比如 AI Agent Harness 和 RAG.

这些技术概念相信你已经遇到过不止一个，它们看起来可能很神秘，或者很晦涩难懂，让人心生畏惧。

剑未妥佩，出门已是江湖。

但是不要怕，请你相信我们这个《零到全栈》系列所讲的知识可以是上述所有东西的地基。

下一个模块，是我们整个系列课程的最后一个模块，我们一起盘点一下软件开发的江湖还有哪些我们未曾涉猎的地方，以及它们大概长什么样。

清点行囊，看一看我们有多少干粮，以及还需要一把什么样的猎枪。

---

[← 上一节：模块 7.5 把存储从 SQLite 切换到 PostgreSQL](/zero-to-fullstack/lessons/module-7-5/) | [下一节：模块 8.1 软件江湖：外面的世界 →](/zero-to-fullstack/lessons/module-8-1/)
