# RepoPickPack

只挑需要的文件，不必下载整个仓库。

RepoPickPack 是一个注重隐私的浏览器扩展，可在 GitHub 仓库页面中选择文件和目录，并只下载需要的内容。文件直接从 GitHub 获取，并在浏览器本地打包。

## 当前状态

项目正在开发中。首个版本面向 Chrome、Firefox 和 Edge，包含：

- 在仓库页面选择文件和目录；
- 将下载内容绑定到不可变的 Commit；
- 在浏览器本地生成 ZIP；
- 可选的版本化 Pack Manifest；
- 默认匿名访问，可选 Personal Access Token 认证。

Pull Request 打包已支持选择不可变的 Head、Base 或可用的 Merge Commit；更多代码托管平台将作为独立功能继续开发。

## 当前范围

当前开发版包含 GitHub 仓库文件和目录选择、不可变 Commit 解析、本地 ZIP、Pack Manifest、Smart Pick、PR Pick、本地 Pick Recipe、下载历史、可选 PAT 认证，以及 Git LFS Pointer 保留/跳过处理。

当前不下载实际 LFS 对象，不提供 OAuth Worker 认证，不支持其他代码托管平台，也不会上传未明确选择的仓库内容或承担 Git 客户端、代码编辑器、Issue 管理和云端同步功能。

选择器现已支持 Smart Pick Include/Exclude 规则，并可将规则保存为不包含 Token 的本地 Pick Recipe。Recipe 和下载历史可在设置页面管理。

GitHub 的 PR 文件接口最多返回 3,000 个文件；超过边界时 RepoPickPack 会阻止不完整打包，不会声称结果完整。

## 开发

需要 Node.js 24 或更高版本，以及 npm 11 或更高版本。

```sh
npm ci
npm run check
npm run build:all
```

Chrome 开发使用 `npm run dev`，Firefox 开发使用 `npm run dev:firefox`。打包与浏览器差异见 [BUILDING.md](BUILDING.md)。

## 隐私与安全

仓库内容直接从 GitHub 请求并在本地处理。项目不包含遥测，也不会把仓库内容上传到项目运营的服务。详见 [PRIVACY.md](PRIVACY.md)、[SECURITY.md](SECURITY.md) 与 [权限说明](docs/permissions.md)。

## 参与贡献

欢迎贡献。提交变更前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 和 [行为准则](CODE_OF_CONDUCT.md)。

## 许可证

Copyright © 2026 RepoPickPack contributors。项目采用 MIT License，详见 [LICENSE](LICENSE)。
