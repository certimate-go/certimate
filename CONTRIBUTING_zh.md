# 贡献指南

<div align="center">

[English](CONTRIBUTING.md) ｜ 简体中文

</div>

非常感谢你抽出时间来帮助改进 Certimate！以下是向 Certimate 提交 Pull Request 时的操作指南。

我们需要保持敏捷和快速迭代，同时也希望确保贡献者能获得尽可能流畅的参与体验。这份贡献指南旨在帮助你熟悉代码库和我们的工作方式，让你可以尽快进入有趣的开发环节。

索引：

- [开发](#开发)
  - [要求](#要求)
  - [后端代码](#后端代码)
  - [前端代码](#前端代码)
- [提交 PR](#提交-pr)
  - [提交流程](#提交流程)
  - [PR 测试包](#pr-测试包)
- [获取帮助](#获取帮助)

---

## 开发

> [!IMPORTANT]
>
> 本项目使用了 `git submodule` 特性，克隆时请务必确保嵌套子模块也被拉取。
>
> ```bash
> # 方式一：克隆时直接递归拉取
> git clone --recurse-submodules https://github.com/certimate-go/certimate.git
>
> # 方式二：先克隆，再初始化
> git clone https://github.com/certimate-go/certimate.git
> cd certimate
> git submodule update --init --recursive
> ```

### 要求

- Go 1.25+（用于修改后端代码）
- Node.js 22.12+（用于修改前端代码）

### 后端代码

Certimate 的后端代码是使用 Golang 开发的，是一个基于 [Pocketbase](https://github.com/pocketbase/pocketbase) 构建的单体应用。

假设你已经对 Certimate 的后端代码做出了一些修改，现在你想要运行它，请遵循以下步骤：

1. 进入根目录；
2. 安装依赖：
   ```bash
   go mod vendor
   ```
3. 启动本地开发服务：
   ```bash
   go run main.go serve
   ```

这将启动一个 Web 服务器，默认运行在 `http://localhost:8090`，并使用来自 `/ui/dist` 的预构建管理页面。

> 如果你遇到报错 `ui/embed.go: pattern all:dist: no matching files found`，请参考“[前端代码](#前端代码)”这一小节构建 WebUI。

**在向主仓库提交 PR 之前，你应该：**

- 使用 [gofumpt](https://github.com/mvdan/gofumpt) 格式化你的代码。推荐使用 VSCode，并安装 gofumpt 插件，以便在保存时自动格式化。
- 为你的改动添加单元测试或集成测试（使用 Go 标准库中的 `testing` 包）。

### 前端代码

Certimate 的前端代码是使用 TypeScript 开发的，是一个基于 [React](https://github.com/facebook/react) 和 [Vite](https://github.com/vitejs/vite) 构建的单页应用。

假设你已经对 Certimate 的前端代码做出了一些修改，现在你想要运行它，请遵循以下步骤：

1. 进入 `/ui` 目录；
2. 安装依赖：
   ```bash
   npm install
   ```
3. 启动 Vite 开发服务器：
   ```bash
   npm run dev
   ```

这将启动一个 Web 服务器，默认运行在 `http://localhost:5173`，你可以通过浏览器访问来查看运行中的 WebUI。

完成修改后，运行以下命令来构建 WebUI，以便它能被嵌入到 Go 包中：

```bash
npm run build
```

**在向主仓库提交 PR 之前，你应该：**

- 使用 [ESLint](https://github.com/eslint/eslint) 格式化你的代码。推荐使用 VSCode，并安装 ESLint 插件，以便在保存时自动格式化。

## 提交 PR

在提交 PR 之前，请先创建一个 Issue 来讨论你的修改方案，并等待来自项目维护者的反馈。这样做有助于：

- 让我们充分理解你的修改内容；
- 评估修改是否符合项目路线图；
- 避免重复工作；
- 防止你投入时间到可能无法被合并的修改中。

### 提交流程

1. Fork 本仓库并签出到 `main` 分支；
2. 在提交 PR 之前，请先发起 Issue 讨论你想要做的修改；
3. 为你的修改创建一个新的分支；
4. 请为你的修改添加相应的测试；
5. 确保你的代码能通过现有的测试；
6. 请在 PR 描述中关联相关 Issue；
7. 等待合并！

> [!IMPORTANT]
>
> 建议为每个新功能或 Bug 修复创建一个从 `main` 分支派生的新分支。如果你计划提交多个 PR，请保持不同的改动在独立分支中，以便更容易进行代码审查并最终合并。
>
> 保持一个 PR 只实现一个功能或修复。

### PR 测试包

审阅代码后，仓库所有者或组织成员可以在尚未关闭的 PR 下评论 `/pr-build linux/amd64`。每条命令必须指定一个目标平台。

- Linux — `linux/amd64`、`linux/arm64`、`linux/armv7`
- macOS — `darwin/amd64`、`darwin/arm64`
- Windows — `windows/amd64`、`windows/arm64`、`windows/386`

工作流从 PR 源分支的最新提交构建内嵌 WebUI 的二进制文件，跳过测试和 lint，不生成容器镜像。如需检查代码，请单独使用 `/pr-check`。

请在上传后 **1 天内**登录 GitHub，通过机器人回复中的链接下载 ZIP。核对提交版本，确认代码可信后，将文件解压到空目录并按回复中的命令启动。请使用测试凭据，与生产数据隔离。PR 更新或下载过期后需要重新请求构建。

## 报告 Issue

提交 Bug、功能请求或求助时，请尽量完整填写 Issue 模板（版本号、清晰描述、可复现步骤、日志等）。

若我们向你索取更多信息且 Issue 被标记为 `help wanted`（表示等待你补充报告内容），需要你回复后我们才能继续处理。**若 7 天内仍未补充必要信息，Issue 可能会被自动关闭。** 补充信息后你可以 **随时重新打开** 该 Issue。

维护者：请在评论中列出缺失项清单，然后打上已有的 `help wanted` 标签，以便使用相同的 7 天提醒与自动关闭规则。

## 获取帮助

如果你在贡献过程中遇到困难或问题，可以通过 GitHub Issues 向我们提问。
