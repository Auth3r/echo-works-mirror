# Echo Works 镜像同步仓库

用于承载 `echoworks.fun`（腾讯云 **EdgeOne Pages**）的静态站点目录 `dist/`，并自动从源站同步最新赞助名单。

## 自动同步方式（GitHub Actions）

- 已配置 `.github/workflows/sync.yml`，默认仅同步 `/api/supporters` 赞助名单快照（不覆盖本仓库维护的页面公告与网盘按钮），每 **30 分钟** 自动检查一次；有变化时提交并触发 EdgeOne 重新部署。
- 你也可以随时在 GitHub 仓库的 **Actions → Sync Echo Works Mirror → Run workflow** 点击立即同步。

## 本地一键同步方式

在赞助后台更新名单后，如果想马上同步上线，直接双击：

- `同步并推送.cmd`

脚本会自动拉取最新赞助名单、校验完整性、提交并推送到 GitHub。如需从源站整站重抓页面，可执行 `node scripts/sync.mjs --full`。

## EdgeOne Pages 绑定参数

在 EdgeOne Pages（`echo-works-public-test` → **Connect Git**）绑定本仓库时使用：

- **Branch**：`main`
- **Output Directory**：`dist`
- **Build Command**：留空（不需要安装依赖或构建命令）
- **Install Command**：留空
