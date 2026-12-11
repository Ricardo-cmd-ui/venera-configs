/** @type {import('./_venera_.js')} */

/*
 * ============================================================
 *  Venera 自定义漫画源模板（可直接运行示例：MangaDex JSON API）
 * ============================================================
 *  用法：复制本文件 → 改 name / key / url 三处 → 你的新源就诞生了。
 *  - name : 界面上显示的名字
 *  - key  : 全局唯一 id，改了就相当于一个新源（收藏会跟着 key 走，慎改）
 *  - url  : 本文件自己的 https 地址，App 用它检查/下载更新
 *  接口文档：https://api.mangadex.org/docs/
 * ============================================================
 */
class MangaDexLite extends ComicSource {
    name = "MangaDex Lite"

    key = "mangadex_lite"

    version = "1.0.0"

    // 低于这个版本的 App 不会加载本源；不确定就写 1.6.0
    minAppVersion = "1.6.0"

    // ⚠️ 部署后改成你的真实地址，例如：
    // https://cdn.jsdelivr.net/gh/<你>/<仓库>@main/venera-custom/mangadex_lite.js
    url = "https://cdn.jsdelivr.net/gh/Ricardo-cmd-ui/venera-configs@main/mangadex_lite.js"

    api = "https://api.mangadex.org"

    perPage = 20

    // ---------- 设置项：会渲染成 App 里的下拉框 / 开关 ----------
    settings = {
        lang: {
            title: "翻译语言",
            type: "select",
            options: [
                { value: "zh", text: "中文" },
                { value: "zh-hk", text: "繁中/粤语" },
                { value: "en", text: "English" },
                { value: "ja", text: "日本語" },
                { value: "none", text: "不限" },
            ],
            default: "zh",
        },
        quality: {
            title: "图片质量",
            type: "select",
            options: [
                { value: "data", text: "原图" },
                { value: "data-saver", text: "省流" },
            ],
            default: "data",
        },
        hideExternal: {
            title: "隐藏官方外链章节",
            type: "switch",
            default: true,
        },
    }

    // 界面多语言（可选）
    translation = {
        zh_CN: { "翻译语言": "翻译语言", "图片质量": "图片质量", "热门": "热门", "最新": "最新" },
        zh_TW: { "翻译语言": "翻譯語言", "图片质量": "圖片品質", "热门": "熱門", "最新": "最新" },
        en: { "翻译语言": "Language", "图片质量": "Image quality", "热门": "Popular", "最新": "Latest" },
    }

    // ============================================================
    //  内部工具
    // ============================================================

    /** 当前选中的翻译语言，null 表示不限 */
    langFilter() {
        const v = this.loadSetting("lang")
        return !v || v === "none" ? null : v
    }

    /** 统一的 GET + JSON 解析；非 200 直接抛错，App 会显示错误信息 */
    async req(url) {
        const res = await fetch(url, { headers: { Accept: "application/json" } })
        if (res.status !== 200) throw `HTTP ${res.status} → ${url}`
        return await res.json()
    }

    /** 多语言标题里挑一个最合适的 */
    pickTitle(titles) {
        const locale = typeof APP !== "undefined" && APP.locale ? String(APP.locale) : "zh_CN"
        const order =
            locale.indexOf("zh") === 0
                ? ["zh", "zh-hk", "zh-tw", "ja", "en"]
                : ["en", "ja", "zh", "zh-hk"]
        for (let i = 0; i < order.length; i++) {
            if (titles[order[i]]) return titles[order[i]]
        }
        const keys = Object.keys(titles)
        return keys.length > 0 ? titles[keys[0]] : ""
    }

    /** MangaDex 原始 JSON → Comic 对象 */
    parseComic(d) {
        const a = d.attributes
        const titles = Object.assign({}, a.title)
        const alts = a.altTitles || []
        for (let i = 0; i < alts.length; i++) {
            const t = alts[i]
            const ks = Object.keys(t)
            for (let j = 0; j < ks.length; j++) {
                if (titles[ks[j]] === undefined) titles[ks[j]] = t[ks[j]]
            }
        }

        let cover = ""
        const rels = d.relationships || []
        for (let i = 0; i < rels.length; i++) {
            if (rels[i].type === "cover_art" && rels[i].attributes && rels[i].attributes.fileName) {
                cover = `https://mangadex.org/covers/${d.id}/${rels[i].attributes.fileName}.256.jpg`
            }
        }

        const authors = []
        for (let i = 0; i < rels.length; i++) {
            if (rels[i].type === "author" && rels[i].attributes && rels[i].attributes.name) {
                authors.push(rels[i].attributes.name)
            }
        }

        const descMap = a.description || {}
        const descKey = this.pickTitle(descMap) ? Object.keys(descMap).find((k) => descMap[k] === this.pickTitle(descMap)) : ""
        const description = descMap[descKey] || ""

        const tags = []
        const tgs = a.tags || []
        for (let i = 0; i < tgs.length; i++) {
            const n = tgs[i].attributes && tgs[i].attributes.name
            if (n && n.en) tags.push(n.en)
        }

        return new Comic({
            id: d.id,
            title: this.pickTitle(titles),
            subTitle: authors[0] || "",
            cover: cover,
            tags: tags,
            description: description,
        })
    }

    /** 分页结果统一格式 */
    pageOf(data) {
        const comics = []
        const list = data.data || []
        for (let i = 0; i < list.length; i++) comics.push(this.parseComic(list[i]))
        return {
            comics: comics,
            maxPage: Math.max(1, Math.ceil((data.total || 0) / this.perPage)),
        }
    }

    // ============================================================
    //  发现页（首页标签）
    //  type 三选一：
    //   multiPartPage      → load 返回 [{title, comics, viewMore}]
    //   multiPageComicList → load 返回 {comics, maxPage}
    //   mixed              → load 返回 {data: [...], maxPage}
    // ============================================================
    explore = [
        {
            title: "热门",
            type: "multiPageComicList",
            load: async (page) => {
                const since = new Date(Date.now() - 30 * 24 * 3600 * 1000)
                    .toISOString()
                    .substring(0, 19)
                const url =
                    `${this.api}/manga?includes[]=cover_art&includes[]=author` +
                    `&order[followedCount]=desc&hasAvailableChapters=true` +
                    `&createdAtSince=${since}` +
                    `&limit=${this.perPage}&offset=${(page - 1) * this.perPage}`
                return this.pageOf(await this.req(url))
            },
        },
        {
            title: "最新",
            type: "multiPageComicList",
            load: async (page) => {
                const url =
                    `${this.api}/manga?includes[]=cover_art&includes[]=author` +
                    `&order[latestUploadedChapter]=desc&hasAvailableChapters=true` +
                    `&limit=${this.perPage}&offset=${(page - 1) * this.perPage}`
                return this.pageOf(await this.req(url))
            },
        },
    ]

    // ============================================================
    //  搜索
    // ============================================================
    search = {
        load: async (keyword, options, page) => {
            const url =
                `${this.api}/manga?title=${encodeURIComponent(keyword)}` +
                `&includes[]=cover_art&includes[]=author` +
                `&limit=${this.perPage}&offset=${(page - 1) * this.perPage}`
            return this.pageOf(await this.req(url))
        },

        // 搜索框旁的筛选下拉（可选）
        optionList: [
            {
                type: "select",
                label: "排序",
                options: ["relevance-相关度", "followedCount-收藏数", "latestUploadedChapter-最近更新"],
                default: "relevance",
            },
        ],

        enableTagsSuggestions: false,
    }

    // ============================================================
    //  详情页 / 看图
    // ============================================================
    comic = {
        /** 详情：元信息 + 章节列表 */
        loadInfo: async (id) => {
            const d = await this.req(
                `${this.api}/manga/${id}?includes[]=cover_art&includes[]=author&includes[]=artist`
            )
            const c = this.parseComic(d.data)

            // chapters 必须是 Map<分组名, Map<章节id, 章节名>>
            const chapters = new Map()
            const lang = this.langFilter()
            const hideExternal = this.loadSetting("hideExternal")
            const limit = 500
            let offset = 0

            while (true) {
                let url =
                    `${this.api}/manga/${id}/feed?limit=${limit}&offset=${offset}` +
                    `&order[chapter]=asc&includes[]=scanlation_group`
                if (lang) url += `&translatedLanguage[]=${encodeURIComponent(lang)}`

                const feed = await this.req(url)
                const list = feed.data || []

                for (let i = 0; i < list.length; i++) {
                    const ch = list[i]
                    const at = ch.attributes
                    // 官方外链章（BOOK WALKER 等）拿不到图，默认隐藏，免得点开空白
                    if (hideExternal && (at.externalUrl || !at.pages)) continue
                    const vol = at.volume ? `第${at.volume}卷` : "连载中"
                    const lg = (at.translatedLanguage || "und").toUpperCase()
                    const group = `${vol} · ${lg}`
                    if (!chapters.has(group)) chapters.set(group, new Map())
                    const name =
                        (at.chapter ? `第${at.chapter}话` : "无编号话") +
                        (at.title ? ` ${at.title}` : "") +
                        (at.pages ? ` (${at.pages}p)` : "")
                    chapters.get(group).set(ch.id, name)
                }

                offset += list.length
                if (list.length < limit || offset >= (feed.total || offset)) break
            }

            const authorNames = []
            const rels = d.data.relationships || []
            for (let i = 0; i < rels.length; i++) {
                if (rels[i].type === "author" && rels[i].attributes) {
                    authorNames.push(rels[i].attributes.name)
                }
            }

            return new ComicDetails({
                id: c.id,
                title: c.title,
                subtitle: c.subTitle,
                cover: c.cover,
                tags: { 作者: authorNames },
                description: c.description,
                chapters: chapters,
                url: `https://mangadex.org/title/${id}`,
            })
        },

        /** 某章的图片地址列表 */
        loadEp: async (comicId, epId) => {
            if (!epId) throw "缺少章节 id"
            const data = await this.req(`${this.api}/at-home/server/${epId}`)
            if (!data || !data.chapter || !data.chapter.hash) {
                throw "本章取不到图（可能已下架或为官方外链章），换一章试试"
            }
            const hash = data.chapter.hash
            const quality = this.loadSetting("quality") || "data"
            let files = quality === "data" ? data.chapter.data : data.chapter.dataSaver
            let prefix = quality === "data" ? "data" : "data-saver"
            if (!files || files.length === 0) {
                files = data.chapter.data
                prefix = "data"
            }
            if (!files || files.length === 0) throw "本章没有图片（可能是纯文字章或已被下架）"

            const base = data.baseUrl || "https://uploads.mangadex.org"
            const images = []
            for (let i = 0; i < files.length; i++) {
                images.push(`${base}/${prefix}/${hash}/${files[i]}`)
            }
            return { images: images }
        },

        /** 图片请求头：防盗链 */
        onImageLoad: (url) => {
            return { headers: { Referer: "https://mangadex.org/" } }
        },

        /** 点标签时的跳转行为（可选） */
        onClickTag: (namespace, tag) => {
            return new PageJumpTarget({ page: "search", keyword: tag })
        },
    }
}
