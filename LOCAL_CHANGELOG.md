# 本仓库版本改动历史

## [v0.12.26-local.4](https://github.com/morty6688/readest/releases/tag/v0.12.26-local.4)

- 合入上游 [main 至 0a20e48](https://github.com/readest/readest/commit/0a20e48b5d081bc4ce5b42bc1d8aa1466ec6454c)，采用 [#8938](https://github.com/readest/readest/pull/8938) 的 Windows 系统托盘、关闭到托盘、登录启动和静默启动实现。托盘菜单跟随界面语言，启动开关识别任务管理器中的禁用状态。
- 保留独立的「打开书籍时将主窗口最小化到托盘」开关，位于「设置 → 行为 → 系统托盘」。仅在独立阅读窗口成功加载文档且托盘图标可用时隐藏书库。
- 旧版托盘选项在新版对应选项尚未保存时继续生效。新版从原安装路径启动时迁移指向自身的 `Readest.Local` 自启动项，兼容首次登录时传入的旧参数，不接管其他路径的旧版启动项。

## [v0.12.26-local.3](https://github.com/morty6688/readest/releases/tag/v0.12.26-local.3)

- 云文件传输的失败计数、失败列表、全部重试和清除失败只包含实际失败的任务。手动取消或重启后标为已取消的记录可在「全部」中查看并单独清除。仍可逐条重试手动取消的书籍传输。

## [v0.12.26-local.2](https://github.com/morty6688/readest/releases/tag/v0.12.26-local.2)

- Windows 和 Android 的自动检查与「关于」中的手动检查只查询 [morty6688/readest 正式版](https://github.com/morty6688/readest/releases)，按基础版本和 `local.N` 修订号比较。隐藏 Nightly 开关，旧设置不再触发上游检查。Windows x64 下载后需彻底退出并按原路径、原文件名替换 EXE，Android ARM64 下载后由系统提示安装。
- 发布说明分开展示上游版本亮点和本版维护改动，保留维护版功能、安装提示和完整对比链接。
- Windows 新增「设置 → 行为 → 系统托盘与启动」，五项默认关闭。启用托盘图标后，左键显示主窗口，右键可显示或退出。可设置关闭主窗口时隐藏到托盘，独立阅读窗口和最小化按钮保持原有行为。
- 启用「显示系统托盘图标」后，可单独开启「打开书籍时将主窗口最小化到托盘」。在新窗口中加载书籍后，书库会自动隐藏。使用同一窗口阅读或书籍未能加载时不会隐藏书库。
- 可为当前 Windows 用户启用登录自启动。启用托盘图标和自启动后，可选择静默进入托盘。手动启动或打开书籍仍会显示窗口。移动或重命名 EXE 前请先关闭自启动，在新位置重新启用。
- [上游需求 #8727](https://github.com/readest/readest/issues/8727) 已关闭。上游维护者独立实现了托盘图标、关闭到托盘、登录自启动和静默启动，已于 2026-12-18 合入 [PR #8938](https://github.com/readest/readest/pull/8938)。该 PR 将「打开书籍时将主窗口最小化到托盘」留待后续实现。维护版托盘常驻沿用原有同步时机。

## 每两周自动同步

[同步工作流](.github/workflows/upstream-sync.yml) 以 2026 年 12 月 14 日为基准，每隔两周的周一北京时间 10:17 检查上游最新正式版。GitHub 每周触发日历判断，间隔周不查询上游。跳过预发布版和已包含的 v0.12.26。若两周内上游发布多次，只跟进最新正式版。

检测到新版本后，在无部署密钥的任务中把正式版标签对应的提交合入 `local-main`，检查第三方同步开关并运行回归测试。测试覆盖未登录和免费账号的 WebDAV 连接、配置保存、后台书库同步和其他网盘的可用性，网络和底层同步引擎使用模拟响应。

测试通过后，独立的推送任务重新合并并核对 Git 目录树哈希，确认与测试版本完全一致后，才将 `main` 快进到上游主分支，并一起推送 `local-main` 和 `vX.Y.Z-local.1` 标签。合并冲突、测试失败或哈希不一致时不推送。标签触发现有双平台发布流程。已有标签不会重复发布，构建失败时在 Actions 中重跑失败的发布任务。

手动运行 **Biweekly Readest stable sync** 可跳过日期判断。默认只演练，即使没有新版本也会在当前分支运行回归测试。取消 `dry_run` 后可提前同步。同步使用仅限 `local-main` 的 `upstream-sync` 环境内的仓库部署密钥，与 Android 签名密钥分开。

## 发布方式

在 `local-main` 上提交并推送改动后，推送版本标签即可发布 Windows x64 独立 EXE 和 Android ARM64 APK。以下命令以首个本地修订版为例。

```sh
git switch local-main
git push origin local-main
git tag v0.12.26-local.1
git push origin v0.12.26-local.1
```

- 标签支持 `vX.Y.Z` 和 `vX.Y.Z-local.N`，同一版本的本地修订号从 1 到 99 递增。应用版本取自标签，Android 版本码在上游公式后预留两位修订号。按版本递增发布，等上一版发布完成再推下一个标签。
- 例如，上游发布 `v0.12.27` 后，自动跟进的版本为 `v0.12.27-local.1`。如果在同一上游版本上追加维护改动，手动发布时使用 `v0.12.27-local.2`。跟进下一上游版本时修订号从 1 开始。
- 「上游更新」引用对应正式版的 Release Highlights 原文并链接官方说明。同一上游版本的后续修订不重复列出亮点。官方说明暂时不可用或没有该章节时，只保留官方链接。
- 「本版维护改动」列出自上次发布以来的本地提交标题，排除上游提交和合并提交。首次发布从与 `main` 的共同祖先开始。说明末尾保留维护版特有功能、安装与更新提示及 **Full Changelog** 对比链接。新增或调整长期维护功能时同步更新[发布脚本](.github/scripts/local-release.mjs)中的功能清单。
- [发布工作流](.github/workflows/local-release.yml) 使用 `local-release` 环境中的 `READEST_KEYSTORE_BASE64` 和 `READEST_KEYSTORE_PASSWORD`，签名别名为 `readest`。保留原密钥以便覆盖安装。Windows EXE 未做代码签名。
- 修改发布工作流或发布脚本并推送到 `local-main` 时，自动试编译两端，不签名、不发布。

## 0.12.26

- 开放第三方云同步设置和后台同步，可直接配置个人 WebDAV、S3 等服务。各服务仍需自行授权。Readest 官方云配额及其他订阅功能保持上游设置。
