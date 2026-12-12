# Echo Works 镜像同步仓库

用于从源站拉取最新静态页面、资源和赞助名单快照，生成纯静态 `dist/` 目录，供腾讯云 **EdgeOne Pages**（`echoworks.fun`）绑定 Git 自动部署。

## 自动同步方式（GitHub Actions）

- 已配置 `.github/workflows/sync.yml`，每 **30 分钟** 自动检查源站一次；只有在内容确实变化时才会提交并触发 EdgeOne 重新部署。
- 你也可以随时在 GitHub 仓库的 **Actions → Sync Echo Works Mirror → Run workflow** 点击立即同步。

## 本地一键同步方式

在赞助后台更新名单，或源站发布新公告（例如 0.6.3 公告）后，如果想马上生效，直接双击：

- `同步并推送.cmd`

脚本会自动拉取最新内容、校验完整性、提交并推送到 GitHub。

## EdgeOne Pages 绑定参数

在 EdgeOne Pages（`echo-works-public-test` → **Connect Git**）绑定本仓库时使用：

- **Branch**：`main`
- **Output Directory**：`dist`
- **Build Command**：留空（不需要安装依赖或构建命令）
- **Install Command**：留空
