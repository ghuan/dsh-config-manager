# dsh-sync-lite

DeepSeek Harness 配置同步插件（个人维护精简版，fork 自 xiajiajun516/dsh-config-manager）。

- 手动导出 / 导入：分区勾选、加密备份、**导出密钥**（凭据值随加密快照迁移）
- 远程同步：Git 私有仓库 / S3 兼容对象存储 / WebDAV / GitHub Gist 四通道，v1 合并引擎（冲突逐项裁决、安全快照、失败回滚）
- 删除了上游的市场、外部 agent 导入、档案实例、定时备份、自动同步、恢复控制台、agent 工具面等模块

与上游的差异与构建方式见仓库提交历史。安全口径沿用上游：凭据值不回读、不落盘、不进日志；密钥只以 scrypt+AES-256-GCM 密文随加密快照上行。
