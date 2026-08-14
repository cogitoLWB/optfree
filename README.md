# OptFree

OptFree 是一个自托管的 TOTP 身份验证器，提供网页端、可安装 PWA、Electron 桌面客户端、用户认证、端到端加密云同步和加密备份。

## 功能

- TOTP 验证码生成，支持 SHA1、SHA256、SHA512，以及 6 位和 8 位验证码
- 添加账户支持三种方式：摄像头扫描 QR Code、从图片扫描 QR Code、手动输入 Setup Key
- 兼容粘贴 `otpauth://` URI
- 账户搜索、验证码一键复制、添加和删除账户
- 浏览器端解锁加密保险库，主密码不会发送到服务器
- 多设备云同步，服务端只保存加密保险库密文
- 导出和导入 AES-256-GCM 加密备份
- 用户注册、登录、注销和安全会话
- PWA 离线应用体验
- Electron 桌面客户端
- 本地根 CA 签发的 HTTPS，默认端口 `8921`

## 安全模型

OptFree 将“账户认证”和“保险库加密”分开：

- 账户密码使用 `scrypt` 派生，参数为 `N=32768`、`r=8`、`p=1`，服务端不保存明文密码
- 登录会话使用 `HttpOnly`、`Secure`、`SameSite=Strict` Cookie
- 数据库只保存会话令牌的 SHA-256 摘要
- 保险库主密码只在浏览器或桌面客户端内存中使用
- 保险库通过 PBKDF2-SHA256 派生 AES-256-GCM 密钥，默认迭代次数为 600,000
- 云端只保存加密保险库和版本元数据，服务器无法读取 OTP Secret
- 同步使用乐观版本控制，拒绝旧设备静默覆盖新数据
- 登录、注册和同步写入接口具有限流
- 修改请求必须通过同源 HTTPS `Origin` 校验

这不是经过独立安全审计的产品。不要在没有反向代理、正式 TLS 证书、持久化限流、监控和安全审计的情况下直接暴露到公网。

## 快速启动

环境要求：Node.js `>=22`、npm、OpenSSL。

```bash
npm install
npm run build
npm run cert:ensure
npm run start -w @optfree/server
```

打开：

- 本机：`https://localhost:8921`
- 局域网：`https://<服务器 IP>:8921`
- 健康检查：`https://localhost:8921/api/health`

服务监听 `0.0.0.0:8921`。首次启动会生成：

```text
certs/optfree-local-ca.crt
certs/optfree-local-ca.key
certs/localhost.crt
certs/localhost.key
```

只将 `.crt` 根证书安装到需要访问服务的设备，绝不要分发或提交任何 `.key` 文件。根证书也可以通过以下地址下载：

```text
https://<服务器 IP>:8921/optfree-local-ca.crt
```

该接口只返回公开的根证书，不会暴露私钥。

### 复用已有根 CA

如果已有根 CA 的证书和私钥，可以在首次生成 OptFree 证书时指定：

```bash
LOCAL_CA_CERT=/secure/root-ca.crt \
LOCAL_CA_KEY=/secure/root-ca.key \
npm run cert:ensure
```

必须同时提供 CA 证书和对应私钥。只有站点证书，或只有 CA 公钥，都不能签发新的 OptFree HTTPS 证书。

## 使用流程

1. 打开网页并注册账户。账户密码用于登录服务器。
2. 设置独立的保险库主密码。主密码用于本地加密 OTP 数据，不会上传。
3. 点击“添加账户”。
4. 选择“扫码”，打开摄像头扫描服务提供的二维码；或者选择“从图片扫码”。
5. 如果服务提供 Setup Key，切换到“Setup Key”标签，输入 Base32 密钥，可选填写服务名称和账户名称。
6. 需要粘贴完整 `otpauth://` 配置时，使用“URI”标签。
7. 通过“备份”菜单导出加密备份，并将文件保存在离线位置。

二维码解码和 Setup Key 处理都在浏览器本地完成，图像和密钥不会通过 API 上传。

忘记保险库主密码后，服务器无法恢复 OTP 数据。恢复备份同样需要正确的保险库主密码。

## 开发命令

```bash
# 启动 HTTPS API 和网页开发服务器
npm run dev

# 类型检查
npm run typecheck

# 运行共享层和服务端测试
npm test

# 构建共享包、网页和服务端
npm run build

# 启动 Electron 客户端
npm run desktop
```

开发网页服务器默认使用 `https://localhost:5173`，API 代理到 `https://localhost:8921`。生产网页由服务端从 `apps/web/dist` 提供。

## Electron 客户端

```bash
npm run desktop
```

客户端默认打开 `https://localhost:8921`。连接另一台服务器时设置：

```bash
OPTFREE_URL=https://server-address:8921 npm run desktop
```

客户端所在操作系统必须信任服务器使用的根 CA。

## 项目结构

```text
apps/server       HTTPS 服务、用户认证、SQLite、加密同步 API
apps/web          React 网页端、PWA、扫码和 Setup Key 输入
apps/desktop      Electron 桌面客户端
packages/shared   OTP 解析、验证码生成和保险库加密逻辑
scripts            本地 CA 和 HTTPS 证书生成脚本
```

## GitHub Token

GitHub Personal Access Token 只应通过 shell 环境变量或凭据管理器提供，不要写入源码、README、`.npmrc`、Git remote URL 或提交历史：

```bash
export GITHUB_TOKEN='your-token'
```

如果使用 `~/.profile`，正确加载方式是：

```bash
. ~/.profile
```

检查时只确认变量是否存在，不要打印 token 内容。

## 许可证

本项目使用 Apache License 2.0，详见 [LICENSE](./LICENSE)。
