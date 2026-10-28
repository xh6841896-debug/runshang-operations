# SSH 运维入口

`ssh-security.conf` 安装到 `/etc/ssh/sshd_config.d/00-runshang-security.conf`（root 所有，权限 0600）。OpenSSH 采用首先读取的值，因此该配置必须先于云初始化配置加载。

保留当前 SSH 连接，备份已有同名配置，并先通过 systemd 定时任务设置短时自动回滚；安装后执行 `sudo sshd -t`，成功后执行 `sudo systemctl reload ssh`。使用另一条全新公钥连接确认 `sudo -n true` 成功，并通过 `sudo sshd -T` 确认四项策略后，才取消回滚任务。

配置不修改用户密码或 `authorized_keys`。后续新增运维账号应使用独立公钥，禁止恢复 root、密码或键盘交互登录。
