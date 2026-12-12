@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo [1/4] 正在从源站同步页面与最新赞助名单...
node scripts\sync.mjs
if errorlevel 1 (
  echo [失败] 同步脚本执行失败，请检查网络连接。
  pause
  exit /b 1
)

echo [2/4] 正在校验镜像文件与链接完整性...
node scripts\verify.mjs
if errorlevel 1 (
  echo [失败] 校验未通过，未提交任何更改。
  pause
  exit /b 1
)

echo [3/4] 检查是否有内容更新...
set "HAS_CHANGES="
for /f "delims=" %%i in ('git status --porcelain dist sync-manifest.json') do set "HAS_CHANGES=1"

if not defined HAS_CHANGES (
  echo 线上内容无变化，无需推送。
  pause
  exit /b 0
)

git add dist sync-manifest.json
git commit -m "chore: sync Echo Works mirror"
if errorlevel 1 (
  echo [失败] Git 提交失败。
  pause
  exit /b 1
)

echo [4/4] 正在推送到 GitHub（EdgeOne 将自动重新部署）...
git remote get-url origin >nul 2>&1
if errorlevel 1 (
  echo [提示] 尚未绑定 GitHub 远程仓库（origin）。
  echo 请先创建空仓库后执行：
  echo   git remote add origin ^<你的仓库地址^>
  echo   git push -u origin main
  pause
  exit /b 0
)

git push
if errorlevel 1 (
  echo [失败] Git 推送失败，请检查 GitHub 登录状态或网络。
  pause
  exit /b 1
)

echo [完成] 已同步并推送到 GitHub，EdgeOne Pages 正在自动更新。
pause
