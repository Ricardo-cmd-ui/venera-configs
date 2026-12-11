# Venera 自定义漫画源：配置文件怎么写

Venera「添加漫画源」那个 **URL 输入框填的是 `index.json` 的地址，不是 js 的地址**。
一个源 = 清单里 1 条 + 同名 1 个 js 文件，两者放在同一个可通过 https 访问的目录下。

---

## 一、目录结构

```text
venera-custom/
├── index.json          ← 清单（URL 框填它的地址）
├── mangadex_lite.js    ← 源实现（清单里的 fileName 必须与文件名完全一致）
└── <你的源>.js
```

## 二、index.json 格式

就是一个**数组**，每个元素一条源，字段固定 5 个（`description` 可省）：

```json
[
    {
        "name": "MangaDex Lite",
        "fileName": "mangadex_lite.js",
        "key": "mangadex_lite",
        "version": "1.0.0",
        "description": "这一行会显示在源列表里"
    }
]
```

| 字段 | 必填 | 含义 | 注意 |
|---|---|---|---|
| `name` | ✅ | 界面显示名 | 可与 js 里的 `name` 不同，但建议一致 |
| `fileName` | ✅ | js 文件名 | 必须和实际文件名**一字不差**，否则 404 |
| `key` | ✅ | 全局唯一 id | 收藏/阅读进度绑在 key 上，改了等于换源 |
| `version` | ✅ | 版本号 | 源码改动后要 +1，否则「检查更新」不触发 |
| `description` | ❌ | 说明 | 显示在源列表 |

## 三、js 文件格式（核心）

一个文件 = 一个继承 `ComicSource` 的类。**必须有的成员**：

```js
class MySource extends ComicSource {
    name = "显示名"
    key = "唯一id"
    version = "1.0.0"
    minAppVersion = "1.6.0"
    url = "https://.../MySource.js"   // 本文件自己的地址，供检查更新
}
```

**必须实现的 4 个回调**（缺了界面就空白）：

| 成员 | 作用 | 返回 |
|---|---|---|
| `explore = [{title, type, load(page)}]` | 首页标签 | `{comics, maxPage}` |
| `search.load(keyword, options, page)` | 搜索 | `{comics, maxPage}` |
| `comic.loadInfo(id)` | 详情 + 章节列表 | `ComicDetails` |
| `comic.loadEp(comicId, epId)` | 某章图片 | `{images: string[]}` |

**可选但常用**：`settings`（下拉/开关）、`comic.onImageLoad`（防盗链 Referer）、`comic.onClickTag`、`translation`（界面多语言）、`account`（登录）、`favorites`（收藏同步）、`comic.link`（从链接解析 id）。

### 数据结构

```js
new Comic({ id, title, subTitle, cover, tags: [], description })
// subTitle 与 subtitle 等价

new ComicDetails({ id, title, subtitle, cover, tags: { 分组名: [值] },
                   description, chapters, url })
// chapters 必须是 Map<分组名, Map<章节id, 章节名>>
//   例：chapters.get("第1卷 · ZH").get("chapter-uuid") === "第3话 开端"
```

### 可用能力

```js
await fetch(url, { headers: {...} })      // 返回 Response，有 .status / .json() / .text()
new HtmlDocument(html)                     // HTML 解析（.select() / .querySelector()）
this.loadSetting('key')                    // 读 settings 里选的值
this.saveData(k, v) / this.loadData(k)     // 持久化该源的私有数据
APP.locale                                 // 当前界面语言，如 "zh_CN"
```

## 四、部署（三选一）

**A. 本机 + 局域网（最快，适合先测）**

```powershell
cd D:\AI_Work\Mess\venera-custom
python -m http.server 8080
```

- 桌面版填：`http://127.0.0.1:8080/index.json`
- 手机版填：`http://<电脑内网IP>:8080/index.json`（同一 WiFi，首次可能要允许防火墙）

**B. Gitee / 自建静态站**（国内直连，推荐长期）

推上去后填 raw 地址，例如 `https://gitee.com/<用户>/<仓库>/raw/main/venera-custom/index.json`。

**C. jsDelivr 加速 GitHub**

```text
https://cdn.jsdelivr.net/gh/<用户>/<仓库>@main/venera-custom/index.json
```

> 本机 hosts 把 github.com 指向了 127.0.0.1，浏览器打不开 GitHub，但 jsDelivr 的 CDN 域名是通的，所以 C 方案仍可用（只是要先把文件推到仓库里，得靠代理或 Gitee 中转）。

## 五、加载步骤（对应你截图那个界面）

1. 「漫画源」→ 点 **添加漫画源**
2. URL 框粘贴 `index.json` 的地址
3. 点 **使用配置文件** → 选刚才的地址
4. 列表里出现你的源，展开可调 `settings`（翻译语言 / 图片质量）
5. 之后改了 js，把 `version` 加一，点 **检查更新** 就会重新下载（下载地址取自 js 里的 `url` 字段）

## 六、踩坑清单

| 现象 | 原因 |
|---|---|
| 列表出现了但点进去空白 | js 404：`fileName` 与文件名不一致，或目录层级不对 |
| 「检查更新」一直转圈/失败 | js 里 `url` 字段还写着 `example.com`，必须改成真实地址 |
| 源重复出现两份 | `key` 与官方仓库撞了。要么沿用官方 key 复用官方 js，要么换自己的 key |
| 更新了源码但 App 生效不了 | 只改了文件没改 `version`，App 认为没更新 |
| `throw` 报错直接红屏 | 回调里要 `throw "字符串"` 或 `throw new Error()`，App 会把消息显示出来 |
| 图片 403 | 加 `comic.onImageLoad` 返回 `{headers: {Referer: "站点域名/"}}` |
| chapters 不显示 | `chapters` 不是 Map，或者 value 不是 Map<id, name> |

## 七、想接国内 HTML 站（dm5 / 漫客栈 / 快看）

流程一样，只把 `fetch + JSON.parse` 换成 `fetch + new HtmlDocument(html).select(...)`：

```js
const res = await fetch("https://www.dm5.com/search?title=" + encodeURIComponent(keyword))
const doc = new HtmlDocument(res.body || await res.text())
const items = doc.select(".cartoon_online_border li")   // ← 按实际 DOM 改
const comics = items.map(el => new Comic({
    id: el.select("a").attr("href"),
    title: el.select("a").attr("title"),
    cover: el.select("img").attr("src"),
}))
```

注意两点：
1. **编码**：dm5 等老站返回 GBK，`HtmlDocument` 按 UTF-8 解会乱码，优先找它们的 JSON 接口（如 `dm5.ashx`）。
2. **反爬**：这类站普遍校验 UA/Referer，先 `fetch` 带全 `headers` 拿到 HTML，再解析。

## 八、本次交付的文件

- `index.json` — 1 条可用源
- `mangadex_lite.js` — 已实测跑通 search / loadInfo / loadEp 的完整实现，直接改名就是你的模板
- `_template_.js` / `_venera_.js` — 官方原始模板与类型定义（可放同目录，IDE 有补全）
