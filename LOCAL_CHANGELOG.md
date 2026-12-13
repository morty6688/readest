# 本仓库版本改动历史

## 发布方式

在 `local-main` 上提交并推送改动后，推送版本标签即可发布 Windows x64 独立 EXE 和 Android ARM64 APK。以下命令以首个本地修订版为例。

```sh
git switch local-main
git push origin local-main
git tag v0.12.26-local.1
git push origin v0.12.26-local.1
```

- 标签支持 `vX.Y.Z` 和 `vX.Y.Z-local.N`，同一版本的本地修订号从 1 到 99 递增。应用版本取自标签，Android 版本码在上游公式后预留两位修订号。按版本递增发布，等上一版发布完成再推下一个标签。
- 发布说明列出上一发布标签至本次标签的提交标题，并附完整对比链接。首次发布从与 `main` 的共同祖先开始。提交标题应写清功能、修复或行为变化。
- [发布工作流](.github/workflows/local-release.yml) 使用 `local-release` 环境中的 `READEST_KEYSTORE_BASE64` 和 `READEST_KEYSTORE_PASSWORD`，签名别名为 `readest`。保留原密钥以便覆盖安装。Windows EXE 未做代码签名。
- 修改发布工作流或发布脚本并推送到 `local-main` 时，自动试编译两端，不签名、不发布。

## 0.12.26

- 开放第三方云同步设置和后台同步，可直接配置个人 WebDAV、S3 等服务。各服务仍需自行授权。Readest 官方云配额及其他订阅功能保持上游设置。
