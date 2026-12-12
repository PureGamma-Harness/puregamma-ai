# PureGamma AI 与 OmniRoute 前端改版

这份简报记录两个日本站点的设计依据，以及维护页面时可复用的提示词。

## RAG 来源

| 要回答的问题 | 优先读取 | 使用方式 |
| --- | --- | --- |
| 首页实际由谁提供？ | 两个域名的最终重定向、日本站点的 Caddy 配置与容器挂载 | `new.puregamma.ai/` 进入 `/omniroute`，前端维护源为 `apps/omniroute/index.html`。`app.puregamma.ai/` 进入 `apps/web/app/[locale]/page.tsx`。 |
| 用户能做什么？ | `apps/web/components/nav.tsx`、`apps/web/middleware.ts`、`apps/web/lib/route-access.ts`、中英文消息及目标页面 | 用实际存在的路由和权限规则决定导航、按钮与登录回跳。选中研究问题时，只预填聊天输入框。 |
| 哪些模型可用，如何计费？ | 中转站的 `/omniroute/models`、Gateway 的 `/gateway/catalog`、现有订阅结账和钱包界面 | 区分会员对话的 Credits 与开发者 API 的美元预付余额。模型状态跟随实际目录，示例代码使用公开请求 ID。 |
| 哪些视觉手法值得借鉴？ | [ModelSell 开发者 API 页面](https://modelsell.com/zh#developer-api) | 参考暖炭黑、象牙白、琥珀色主操作、双栏布局和可复制示例。PureGamma 的文案、示例、图形和业务数据取自本项目。 |

## 分工提示词

**OmniRoute**  
以首次使用者的两项任务组织首页。会员可以选择模型、提问并查看订阅。开发者可以找到充值与密钥管理，复制真实端点的 cURL 示例，进入 API 文档。两个视图支持直接链接、浏览器后退和键盘切换。

**PureGamma AI**  
让访问者从一个可编辑的市场研究问题进入 Agent，并提供研究任务、报告、期权研究和开发者 API 入口。中英文路径对应一致。模型预览保留可展开的请求 ID、别名、价格和目录状态。

**验证**  
分别验证桌面与窄屏的首屏、折行、焦点和导航。用本地模拟响应覆盖会扣费的对话或结账分支。上线后核对真实重定向、静态资源、模型目录及登录回跳，记录所服务的提交或文件摘要。

## 日本站构建与验收

日本站现有网关支持折扣。构建 Web 时设置 `NEXT_PUBLIC_GATEWAY_DISCOUNTS=true`，使用 Docker 构建时传入 `--build-arg NEXT_PUBLIC_GATEWAY_DISCOUNTS=true`。这会保留管理员表单的输入范围（−10000 至 100000 个基点）。标准部署默认关闭此选项，范围为 0 至 100000 个基点，与仓库 API 校验一致。开关只影响表单，不修改价格策略或后端权限。

- 从 `/zh/gateway#wallet`、`#keys`、`#usage` 和 `/zh/account#imessage-bind` 验证登录、注册、找回密码和语言切换后的返回地址。英文路由同样检查。
- 用本地测试数据模拟用量请求失败、结账确认中和退出结账。核对账户与退出入口仍能使用，退出结账不会提示已取消订阅。
- 核对 API 目录的官方价、PureGamma 价格和时段，检查示例复制内容。生产验收只读，避免发送真实扣费请求。
