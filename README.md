# AQ 人机验证

每一幅画，都是一次人机验证。

- 站点：https://aq.xn--yus296h.ltd
- 部署：Cloudflare Workers（静态资源 · `wrangler.toml` → `aq-site`，自定义域 `aq.xn--yus296h.ltd`）
- 纯静态：首页、真实体验（/cs/）、SDK 手册（/sdk/）、API 调度与验证页（/api/）、404 拦截页
- SDK 文档：在线版 /sdk/ ；纯文本下载 /sdk/aqbot-sdk.md
- API 面向任意网站调用（不限于本站）；由 AQ · aq.xn--yus296h.ltd 提供动力

## 部署

```bash
export CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=...
npx wrangler@4 deploy
```
