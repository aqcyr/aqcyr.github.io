# AQ Bot SDK 接入手册

> 版本：v1.0.0 ｜ 更新日期：2026-12-29 ｜ 定位：开放、通用的人机验证 API（任何网站均可调用，不限于本站）
> 适用站点：https://aq.xn--yus296h.ltd
> 文档格式：纯文本 Markdown（本文档可直接下载保存：`https://aq.xn--yus296h.ltd/sdk/aqbot-sdk.md`）

AQ 人机验证（AQ Bot）是一套纯静态、零后端的随机绘画拼图验证服务。
任何需要人机验证的网站（下称 **A 站**，不限于本站）只需引入一段脚本 `aqbot.js`：由 A 站生成 8–16 位随机校验码（CK）并写入 Cookie，跳转到 AQ API；访客在油画、水墨画、几何、抽象四种画面中完成一块拼图；本站载入图块坐标、叠加行为风控，用随机码算法复算目标并校验，通过后签发 `aq_ticket` 票据重定向回 A 站，机器人则被送往 `/404.html`。

---

## 目录

1. [特性](#1-特性)
2. [文件清单](#2-文件清单)
3. [快速开始](#3-快速开始)
4. [工作原理](#4-工作原理)
5. [校验码 CK](#5-校验码-ck)
6. [SDK API 参考](#6-sdk-api-参考)
7. [Cookie 与本地存储](#7-cookie-与本地存储)
8. [四个产品](#8-四个产品)
9. [画面风格](#9-画面风格)
10. [HTTP API](#10-http-api)
11. [坐标、容差与票据](#11-坐标容差与票据)
12. [风控与 404](#12-风控与-404)
13. [接入检查清单](#13-接入检查清单)
14. [常见问题 FAQ](#14-常见问题-faq)
15. [排错表](#15-排错表)
16. [安全说明与限制](#16-安全说明与限制)
17. [变更记录](#17-变更记录)

---

## 1. 特性

- **零后端**：验证与签票全部在浏览器端完成，静态托管即可运行。
- **面向任意网站**：开放调用，不限于本站；调用方生成 CK 与 `return` 即可接入。
- **确定性随机**：CK 既是画面种子，也是坐标密钥。同一 CK + 同一产品在任何设备上都会重现同一幅画、同一处缺口、同一目标角度。
- **四种产品**：水平滑动 / 滑动·旋转 / 滑动·旋转·翻转 / 自由拖动。
- **四种画风**：油画、水墨画、几何、抽象，由 CK 确定性随机决定。
- **双重校验**：图形坐标比对 + 随机码推导目标 + 票据签名（`aqbot.ticket.v1`）。
- **行为风控**：环境特征、事件可信度、交互节奏与轨迹综合评分，命中即跳转 404。
- **可访问性**：滑动条与拖动图块均支持键盘操作，与鼠标共用同一套校验。
- **无依赖**：`aqbot.js` 单文件、纯原生 JS，不依赖任何框架或外部资源。

---

## 2. 文件清单

| 文件 | 地址 | 说明 |
| --- | --- | --- |
| SDK 脚本 | `/sdk/aqbot.js` | A 站引入的唯一脚本，暴露全局对象 `AQ` |
| SDK 文档 | `/sdk/aqbot-sdk.md` | 本文档（纯文本 Markdown） |
| 完整手册 | `/sdk/` | 带目录高亮的在线 HTML 版本 |
| 统一 API | `/api/` | 参数校验与产品分发（静默跳转，不渲染界面） |
| 产品调用页 | `/api/p1/` ~ `/api/p4/` | 四个产品的独立验证页 |
| 拦截页 | `/404.html` | 风控命中后的机器人拦截页 |
| 真实体验页 | `/cs/`、`/cs/p1.html` ~ `/cs/p4.html` | 模拟接入 SDK 的 A 站页面（仅为调用示例） |

---

## 3. 快速开始

在任意网站的页面引入托管的 SDK（AQ API 面向所有站点开放，不限于本站）。脚本会自动识别自身来源作为 API 基址（也可通过 `AQ.base` 读取）。

```html
<!-- 1. 引入 SDK -->
<script src="https://aq.xn--yus296h.ltd/sdk/aqbot.js"></script>

<!-- 2. 页面加载时处理验证返回的票据 -->
<script>
  var result = AQ.handleReturn({
    onPass: function (payload, info) {
      // 票据签名、CK、坐标、有效期全部校验通过
      console.log('人机验证通过', payload, info.coords, info.target.style);
      document.getElementById('content').hidden = false;
      sessionStorage.setItem('aq_verified', '1');
    },
    onFail: function (reason) {
      // reason: 'signature'（票据缺失/验签失败）或 'invalid'（坐标不符/过期）
      console.warn('验证失败', reason);
    },
    onNone: function () {
      console.log('未携带票据，正常浏览');
    }
  });
</script>

<!-- 3. 需要验证时调用 verify，页面将跳转至 AQ 验证中心 -->
<button type="button" onclick="AQ.verify({ product: 'auto', siteKey: 'my-site' })">
  我是人类，继续访问
</button>
```

> 提示：`product: 'auto'` 表示由 CK 随机抽取一种产品；也可指定 `1` / `2` / `3` / `4`，或使用标识 `slide` / `rotate` / `flip` / `drag`。

### 3.1 不跳转的自定义流程（`redirect: false`）

```js
var res = AQ.verify({ product: 2, redirect: false, siteKey: 'my-site' });
// res = { url: 'https://aq.xn--yus296h.ltd/api/?ck=...&product=2&return=...', ck: '...' }
console.log('已生成 CK：', res.ck, '跳转地址：', res.url);
// 可自行决定何时跳转：location.href = res.url;
```

### 3.2 只关心「是否已验证」的简化用法

```js
AQ.handleReturn({
  onPass: function () { location.replace('/member.html'); },
  onFail: function () { /* 留在登录页，提示重试 */ }
});
```

---

### 3.3 现成守卫脚本 `aq-guard.js`

想让整站一键接入「每次访问 33% 概率触发验证、通过后 1.5 小时内不再触发」，在 `<head>` 中依次引入 SDK 与守卫即可：

```html
<script src="https://aq.xn--yus296h.ltd/sdk/aqbot.js"></script>
<script src="https://aq.xn--yus296h.ltd/sdk/aq-guard.js"></script>
```

- 触发：每次页面访问（顶级导航）以 `Math.random() < 0.33` 调用 `AQ.verify({ product: 'auto', siteKey: location.hostname })`。
- 触发交互：命中 33% 后不会立即跳转，而是模糊页面背景并弹出窗口「此内容受 AQ 人机验证保护」，用户点击「我是人类，继续访问」后才跳转到 AQ 验证；跳转产品由受保护页随机抽取（1–4）后传给 `AQ.verify({ product })`。
- 不可刷新跳过：弹窗出现时即写入 `aq_gate_pending` Cookie（`Domain=xn--yus296h.ltd`、`Max-Age=1800`），在完成验证或票据校验前，刷新 / 重新打开这些项目会继续强制弹窗，不再重新随机。
- 豁免：携带 `aq_ticket` 返回后由 `AQ.handleReturn()` 验票，通过即写入 `aq_gate` Cookie（`Domain=xn--yus296h.ltd`、`Path=/`、`Max-Age=5400`、`SameSite=Lax; Secure`）并清除待验证标记，有效期内 `*.xn--yus296h.ltd` 下接入该守卫的项目都不再触发；到期后恢复 33% 概率。
- 范围：只对引入该脚本的项目页面生效，不改变 AQ API（`/api/`）本身的行为；Cookie 值内含过期时间与校验标签，过期或伪造即视为无效。

## 4. 工作原理

1. **A 站生成 CK 并跳转。**
   SDK 生成 8–16 位随机校验码 CK，写入 A 站 Cookie（`aq_ck`、`aq_return`、`aq_product`、可选 `aq_site`，有效期 1800 秒），随后跳转到
   `https://aq.xn--yus296h.ltd/api/?ck=<CK>&product=<产品>&return=<返回地址>[&site=<siteKey>]`。
2. **本站解析 CK 并作画。**
   统一入口 `/api/` 校验 CK，并按 `product`（或由 CK 随机）静默分发到 `/api/p1/` ~ `/api/p4/`，全程不渲染界面；
   挑战页用 CK 推导画风（油画 / 水墨画 / 几何 / 抽象）、缺口位置、旋转角度、翻转事件，并绘制 880 × 480 画面。
3. **用户完成挑战。**
   产品 1–3 由下方滑动条同步驱动图块水平移动（产品 2 叠加旋转，产品 3 追加路径上不定期翻转）；产品 4 直接拖动图块。
   缺口与图块都从同一幅画中精确裁取。
4. **坐标载入与校验。**
   提交时先「载入」图块坐标（`localStorage.aq_coords_<CK>`、`aq_coords_log`、Cookie `aq_coords`），
   再由 CK 推导目标坐标并按容差判定；同时行为风控给出机器人评分，评分 ≥ 60 直接跳转 `/404.html`。
5. **签发票据并返回 A 站。**
   通过后生成 `aq_ticket = base64url(payload).signature`，追加到 A 站返回地址并 `location.replace`；
   A 站 SDK 的 `handleReturn` 用 Cookie 中的 CK 复验签名、坐标与 10 分钟有效期，成功后清空 `aq_ck`。

---

## 5. 校验码 CK

- **格式**：`^[A-Za-z0-9]{8,16}$`。
- **默认长度**：12 位；字符集为 `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`（32 个字符，去除 `0/O/1/I` 等易混淆字符）。
- **双重身份**：CK 同时是画面随机种子与票据签名密钥。同一 CK + 同一产品 ⇒ 完全相同的画面、缺口、目标坐标、旋转角度与翻转事件。
- **生成方式**：`AQ.genCk(len)`，或调用 `AQ.verify()` 自动生成；也可通过 `ck` 参数传入自定义 CK（不合法时自动回退生成）。
- **校验函数**：`AQ.validateCk(ck)` 返回布尔值。

```js
AQ.genCk();        // 例：'K7M2QX9RT4AB'
AQ.validateCk('K7M2QX9RT4AB'); // true
AQ.validateCk('abc');          // false
```

---

## 6. SDK API 参考

引入 `aqbot.js` 后，全局对象 `AQ` 提供以下接口。

### 6.1 `AQ.verify(options)`

生成 CK、写入 Cookie 并跳转至本站 API。

**参数**

| 参数 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `product` | string \| number | `'auto'` | `'auto'` 或 `1`/`2`/`3`/`4`，也可用 `slide`/`rotate`/`flip`/`drag` |
| `siteKey` | string | — | 站点标识，写入 Cookie `aq_site` 并随参数透传 |
| `ck` | string | 自动生成 | 自定义 8–16 位 CK（合法时生效，否则自动生成） |
| `ckLength` | number | `12` | CK 长度，范围 8–16 |
| `returnUrl` | string | 当前页面 | 验证后返回的 URL；默认当前地址并去除旧 `aq_ticket` 与 `#hash` |
| `redirect` | boolean | `true` | 设为 `false` 时只返回地址与 CK，不跳转 |
| `onBeforeRedirect` | function | — | 跳转前回调 `(url, ck)` |

**返回值**：`{ url, ck }`。

```js
AQ.verify({
  product: 'auto',
  siteKey: 'my-site',
  returnUrl: location.origin + '/member.html',
  onBeforeRedirect: function (url, ck) { console.log('即将跳转', url, ck); }
});
```

### 6.2 `AQ.handleReturn(options)`

在 A 站页面加载时调用。检测地址栏 `aq_ticket`，完成签名与坐标复验，并清理地址栏参数（`history.replaceState`）。

**回调**

| 回调 | 触发时机 | 入参 |
| --- | --- | --- |
| `onPass(payload, info)` | 全部校验通过 | `payload` 为票据载荷；`info` 为 `{ ticket, payload, target, coords: { x, y } }` |
| `onFail(reason)` | 校验失败 | `reason = 'signature'`（票据缺失/验签失败）或 `'invalid'`（坐标不符或超过 10 分钟） |
| `onNone()` | 地址栏没有 `aq_ticket` | — |

**参数**：`ck`（可选，指定校验用 CK，默认读取 Cookie `aq_ck`）。

**返回值**：通过时返回 `{ ticket, payload, target, coords }`，否则返回 `null`。

```js
var info = AQ.handleReturn({
  onPass: function (payload, info) {
    // payload.x / payload.y：图块中心归一化坐标
    // info.target.style：画风（oil / ink / geo / abstract）
    unlockContent(payload, info.coords);
  },
  onFail: function (reason) { showRetry(reason); }
});
```

### 6.3 其他成员

| 成员 | 类型 | 说明 |
| --- | --- | --- |
| `AQ.version` | string | SDK 版本号，当前为 `'1.0.0'` |
| `AQ.base` | string | API 基址，默认取脚本来源的 origin（`https://aq.xn--yus296h.ltd`） |
| `AQ.products` | array | 产品列表：`[{ id, slug, name }]`，id 1–4 |
| `AQ.styles` | array | 画风列表：`['oil','ink','geo','abstract']` |
| `AQ.validateCk(ck)` | function | 校验 CK 格式，返回 `true` / `false` |
| `AQ.genCk(len)` | function | 生成指定长度（默认 12）的随机 CK |

---

## 7. Cookie 与本地存储

SDK 在 A 站写入（`Path=/; SameSite=Lax; Max-Age=1800`，HTTPS 下附加 `Secure`）：

| Cookie | 含义 |
| --- | --- |
| `aq_ck` | 8–16 位随机校验码，返回时用于验签与复验坐标；`onPass` 成功后清空 |
| `aq_return` | 跳转前保存的 A 站页面 URL，验证通过后据此返回 |
| `aq_product` | 本次指定或抽取的产品（1–4 / `auto`） |
| `aq_site` | 可选的站点标识 `siteKey` |

本站侧还会写入：

| 键 | 位置 | 含义 |
| --- | --- | --- |
| `aq_ck` / `aq_return` / `aq_product` / `aq_site` | Cookie | 同上，用于 API 页与挑战页读取 |
| `aq_coords` | Cookie（600s） | 最近一次载入的图块坐标：`{ ck, x, y, rot, ok }` |
| `aq_coords_<CK>` | localStorage | 单次验证的坐标明细（`x / y / p / rot / flipH / flipV / ok`） |
| `aq_coords_log` | localStorage | 最近 20 次坐标记录 |
| `aq_pass` | Cookie（600s） | 最近通过验证的 CK |

> 注意：A 站需要允许 Cookie，且跳转过程中不要隔离/清空 Cookie，否则返回时 `handleReturn` 会得到 `onFail('signature')`。

---

## 8. 四个产品

| 编号 | 标识 | 形态 | 交互 |
| --- | --- | --- | --- |
| `1` | `slide` | 水平滑动 | 推动下方滑动条，上方图块同步水平运动，使缺失部分完整 |
| `2` | `rotate` | 滑动 · 旋转 | 图块同步水平运动并旋转，需同时对准位置与角度 |
| `3` | `flip` | 滑动 · 旋转 · 翻转 | 图块在移动、旋转的同时于路径上不定期翻转，需同时对准位置、角度与朝向 |
| `4` | `drag` | 自由拖动 | 按住图块拖入画面缺口，使缺失部分完整 |

**键盘操作**（与鼠标共用同一套坐标校验与风控）：

| 产品 | 聚焦元素 | 按键 |
| --- | --- | --- |
| 1–3 | 滑动条滑块（`Tab` 聚焦） | `←` / `→` 微调 1%，`Shift` + `←` / `→` 加速 5%，`Home` / `End` 直达两端，`Enter` / `空格` 提交 |
| 4 | 画面舞台（`Tab` 聚焦） | 方向键移动图块 6px，`Shift` + 方向键移动 18px，`Enter` / `空格` 提交 |

挑战页还提供：

- **换一题**：保留当前产品与返回地址，仅生成新的 12 位 CK 重新作画（跳转 `/api/?ck=<新 CK>&product=…&return=…`）。
- **成功浮层**：展示 X / Y / ROT 坐标、验证票据与「再验一次」按钮（有返回地址时自动携票据返回 A 站）。
- **无交互提交**：尚未拖动（或键盘微调）就直接点击「验证并继续」时，只提示先完成拼图，不计入风控、不跳 404。

---

## 9. 画面风格

| 标识 | 名称 | 说明 |
| --- | --- | --- |
| `oil` | 油画 | 厚涂笔触、暖色天光与水面反光，画面层次丰富 |
| `ink` | 水墨画 | 宣纸底色、层叠远山、竹枝飞鸟与朱红印章 |
| `geo` | 几何 | 包豪斯式色块、网格分栏、圆弧与点阵构成 |
| `abstract` | 抽象 | 流动色带、柔光色斑、细弧线与飞溅墨点 |

风格由 CK 确定性随机决定：`style = AQ.styles[floor(rand(ck + '|p' + product + '|geom') * 4)]`。
同一 CK 与产品在任意设备上都会得到同一幅画与同一处缺口，便于复验。

---

## 10. HTTP API

### 10.1 统一入口

```
GET https://aq.xn--yus296h.ltd/api/?ck=A1B2C3D4E5F6&product=auto&return=https%3A%2F%2Fa-site.example%2Fpage&site=my-site
```

> **面向任意站点**：`/api/` 是开放接口，不限于本站域名调用。任何网站只要生成 8–16 位合法 CK，即可携带自己的 `return` 地址接入；`/cs/` 与 `/api/pN/` 只是内置调用示例与直达页面。调用方无需注册、无需后端，AQ 不保存业务数据。

| 参数 | 必填 | 别名 | 说明 |
| --- | --- | --- | --- |
| `ck` | 是 | `code` | 8–16 位字母数字校验码；也可回退读取 Cookie `aq_ck` |
| `product` | 否 | `p` | `auto`（默认）/ `1`–`4` / `slide` / `rotate` / `flip` / `drag` |
| `return` | 否 | `r`、`redirect` | A 站返回地址（仅接受 `http:` / `https:`），也支持 Cookie `aq_return` |
| `site` | 否 | — | 站点标识，写入 Cookie `aq_site` |

**行为说明**

- 无界面静默解析：`/api/` 不渲染任何界面，解析完直接跳转。
- 缺少或无效 `ck`：静默跳转到 `/sdk/` 接入文档。
- 有效 `ck`：写入 Cookie 后立即跳转到对应产品的 `/api/pN/`。
- `product: 'auto'` 时由 CK 随机抽取产品；也可指定固定产品。
- **CK 绑定校验**：挑战页加载与提交时都会核对地址栏 `ck` 是否与本轮下发并写入 Cookie `aq_ck` 的 CK 一致；若在验证过程中改写地址栏 `ck`，改写值会被忽略并回到原始 CK 重新出题/重新验证，不会按新 CK 通过。票据校验失败时，守卫不会解锁页面，而是重新弹出验证窗口。

### 10.2 产品调用页

```
/api/p1/   水平滑动
/api/p2/   滑动 · 旋转
/api/p3/   滑动 · 旋转 · 翻转
/api/p4/   自由拖动
```

可直达，CK 可走参数（`?ck=…`）或 Cookie `aq_ck`；`return` 同样可走参数或 Cookie `aq_return`。

### 10.3 返回地址约定

验证通过后，本站将票据追加到 `return` 地址：

```
https://a-site.example/page?aq_ticket=<base64url(payload)>.<signature>
```

A 站页面加载时调用 `AQ.handleReturn()` 即可完成复验，无需自行解析。

---

## 11. 坐标、容差与票据

### 11.1 几何常量

| 常量 | 值 | 说明 |
| --- | --- | --- |
| `W` × `H` | 880 × 480 | 画布逻辑尺寸（px） |
| `S` | 120 | 图块边长（px） |
| `xStart` / `xEnd` | 0.12 / 0.88 | 滑动类产品图块中心的水平起止位置（归一化） |
| `tolP` | 0.014 | 滑动进度 `p` 容差 |
| `tolRot` | 7° | 旋转角度容差 |
| `tolPx` | 15px | 拖动类图块中心与缺口中心的像素距离容差 |

### 11.2 目标推导（`deriveTarget(ck, product)`）

```
rand     = xorshift32(fnv1a(ck + '|p' + product + '|geom'))
styleIdx = floor(rand() * 4)            → 画风
shapeSeed= floor(rand() * 16)           → 缺口形状
产品 1–3：
  hx = 0.28 + rand() * 0.44             → 缺口中心 x（归一化）
  hy = 0.30 + rand() * 0.40             → 缺口中心 y（归一化）
  pTarget = (hx - 0.12) / 0.76          → 目标滑动进度
  rot     = pTarget * 360°（产品 2、3）
  产品 3：2–3 个翻转事件 { p, axis }（axis 为 h / v），决定目标翻转位
产品 4：
  hx = 0.22 + rand() * 0.44
  hy = 0.24 + rand() * 0.46
  起点 (0.82, 0.82)，无旋转、无翻转
```

### 11.3 判定规则（`checkAnswer(target, ans)`）

| 产品 | 判定 |
| --- | --- |
| 1 | `abs(p - pTarget) <= 0.014` |
| 2 | 上一行 + `angleDiff(rot, target.rot) <= 7°` |
| 3 | 上一行 + `flipH`、`flipV` 与目标完全一致 |
| 4 | `abs(x - hx) * 880 <= 15` 且 `abs(y - hy) * 480 <= 15` |

### 11.4 票据 `aq_ticket`

格式：`base64url(JSON.stringify(payload)) + "." + signature`

**签名算法**（SHA-256，取十六进制前 32 位）：

```
signature = sha256( base64urlBody + "|" + ck + "|aqbot.ticket.v1" ).slice(0, 32)
```

**payload 字段**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `v` | number | 协议版本，当前为 `1` |
| `ck` | string | 本次校验码 |
| `p` | number | 产品编号 1–4 |
| `x` / `y` | number | 载入的图块中心归一化坐标（保留 4 位小数） |
| `s` | number \| null | 滑动进度 `p`（产品 4 为 `null`） |
| `r` | number | 旋转角度（度，保留 1 位小数） |
| `f` | number | 翻转位：`1` = 水平翻转，`2` = 垂直翻转（可叠加） |
| `st` | string | 画面风格：`oil` / `ink` / `geo` / `abstract` |
| `t` | number | 签发时间戳（毫秒） |
| `n` | string | 8 位随机 nonce |

**有效期**：`t` 距当前时间不得超过 600000ms（10 分钟）。

**复验规则**（`AQ.handleReturn` 内部实现，供自实现参考）：

1. 拆分 `ticket` 为 `body` 与 `signature`；用 Cookie/参数中的 `ck` 重算签名并比对。
2. `base64url` 解码 `body` 为 JSON，确认 `payload.ck === ck` 且 `AQ.validateCk(ck)` 通过。
3. `deriveTarget(ck, payload.p)` 复算目标；用 `payload.x / y / s / r / f` 组装答案并 `checkAnswer`。
4. 校验时间戳：`0 <= Date.now() - payload.t <= 600000`。
5. 通过后清空 Cookie `aq_ck`，回调 `onPass(payload, info)`。

---

## 12. 风控与 404

提交验证时对**环境特征**与**交互行为**打分，累计评分 **≥ 60** 时直接跳转 `/404.html`「你已被鉴定为机器人」，不会返回 A 站。

| 维度 | 判定 | 分值 |
| --- | --- | --- |
| 环境 | `navigator.webdriver === true` | +45 |
| 环境 | 无头 / 自动化 UA（HeadlessChrome、PhantomJS、Puppeteer、Playwright、Selenium、WebDriver 等） | +55 |
| 环境 | 缺失语言环境（`navigator.languages` 为空） | +15 |
| 环境 | 异常屏幕尺寸（宽或高 < 200px） | +25 |
| 事件可信度 | 存在非用户触发的合成事件（`isTrusted === false`） | +100 |
| 交互 | 全程没有任何按下（`downs === 0`） | +65 |
| 交互节奏 | 拖动总耗时 < 180ms（+50）；< 400ms（+20）；键盘操作不计此项 | — |
| 轨迹 | 移动采样点 < 2 个（+30）；< 4 个（+10） | — |
| 滑动步进 | 进度采样 ≤ 2 次且单次跳变 > 25% | +25 |
| 滑动步进 | 步进分布过于均匀（极差 / 均值 < 0.08，非键盘） | +35 |
| 拖动轨迹 | 直线偏差 < 1.2px 且路径耗时 < 450ms（产品 4） | +30 |
| 频次 | 4 秒内多次失败提交（≥ 2 次） | +20 |

**不会误伤正常用户的行为**

- 尚未拖动就直接点击「验证并继续」：只抖动画面并提示「请先拖动滑块完成拼图」，不计入风控、不跳 404。
- 拖动后未对齐：提示重试并重置图块，不跳 404。
- 键盘操作（Tab + 方向键 + Enter）：跳过节奏与均匀步进惩罚，可正常通过。

---

## 13. 接入检查清单

- [ ] A 站已引入 `https://aq.xn--yus296h.ltd/sdk/aqbot.js`。
- [ ] 页面加载时调用 `AQ.handleReturn({ onPass, onFail })`，且 `onPass` 之后才展示受保护内容。
- [ ] 「需要验证」的入口调用 `AQ.verify({ product, siteKey })`。
- [ ] A 站未被禁止 Cookie，跳转前后同域名保持一致。
- [ ] 返回地址 `returnUrl` 为 `http:` 或 `https:` 协议。
- [ ] 受保护内容是**服务端**敏感数据时，请勿只依赖前端解锁（见第 16 节）。
- [ ] 已测试：正常拖动通过、直接点击按钮只提示、换一题、浏览器后退无异常。

---

## 14. 常见问题 FAQ

**Q：Cookie 丢失导致校验失败怎么办？**
A：请确保 A 站与跳转过程没有被隔离 Cookie；`aq_ck` 若被清理，返回时会得到 `onFail('signature')`，重新调用 `AQ.verify()` 即可。

**Q：可以直接调用 `/api/pN/` 吗？**
A：可以，但必须携带合法 CK（参数或 Cookie）。直接访问 `/api/` 且缺少 CK 时会展示说明页与「生成随机校验码并体验」按钮。

**Q：验证到一半可以换一题吗？**
A：可以。挑战页的「换一题」会保留当前产品与返回地址，只生成一个新的 12 位 CK 并重新载入画作。

**Q：已验证通过的票据能复用吗？**
A：不能。`handleReturn` 成功后立即清空 `aq_ck`；票据超过 10 分钟、CK 不匹配或坐标不符都会失效。

**Q：为什么返回后 `onFail` 收到 `invalid`？**
A：票据签名正确但坐标不符或已超过 10 分钟；也可能是返回时 Cookie `aq_ck` 已被其它 CK 覆盖。

**Q：能否在 iframe / 移动端 WebView 中使用？**
A：可以，SDK 只依赖 `location` 与 Cookie；但 WebView 需允许第三方 Cookie，且部分内嵌浏览器可能因 UA 或环境特征触发风控。

**Q：票据过期时间可以调整吗？**
A：当前固定为 10 分钟（600000ms），由挑战页签发与 SDK 复验两端共同校验。

**Q：产品 4 拖动到什么位置算通过？**
A：图块中心与缺口中心的像素距离 ≤ 15px（画布 880 × 480，见 11.3）。

---

## 15. 排错表

| 症状 | 可能原因 | 处理 |
| --- | --- | --- |
| 返回 A 站后一直 `onFail('signature')` | 未携带 `aq_ticket`；Cookie `aq_ck` 丢失或被覆盖 | 检查 `return` 地址与 Cookie 策略；重新 `AQ.verify()` |
| `onFail('invalid')` | 坐标不符或票据超过 10 分钟 | 重新验证；检查 A 站是否改写了查询参数 |
| 直接跳转 404 | 环境或行为评分 ≥ 60（webdriver、无头 UA、合成点击等） | 使用真实浏览器与鼠标/键盘操作 |
| 点击「验证并继续」只提示不跳转 | 尚未拖动或键盘微调 | 先完成拼图，再提交 |
| `/api/` 显示「缺少或无效的校验码」 | `ck` 缺失或不满足 `^[A-Za-z0-9]{8,16}$` | 通过 `AQ.verify()` 生成 CK |
| 画面或缺口每次不同 | `AQ.verify()` 每次生成新的 CK | 属正常行为；同一 CK 才会重现同一幅画 |

---

## 16. 安全说明与限制

- AQ 是**前端人机验证**：全部计算发生在浏览器端，CK 与签名密钥在客户端可见。它适合拦截通用脚本与无头浏览器，**不能替代服务端鉴权**；对高价值操作请在服务端额外校验业务凭证。
- CK 同时承担「随机种子」与「签名密钥」角色，请勿把 CK 当作长期密钥复用；每次验证都应生成新的 CK。
- 画面绘制与坐标推导依赖 Canvas 2D；极旧浏览器（不支持 `canvas` / `URLSearchParams` / `IntersectionObserver`）可能无法运行。
- 票据仅 10 分钟有效且一次性（`onPass` 后清空 `aq_ck`）。

---

## 17. 变更记录

| 版本 | 日期 | 说明 |
| --- | --- | --- |
| v1.0.0 | 2026-12-29 | 首版文档：SDK API、HTTP API、坐标与票据、风控规则、FAQ 与排错表；明确 API 面向任意站点调用（修订：开放定位、提供方与关于信息） |

---

*AQ 人机验证 · 每一幅画，都是一次人机验证。*