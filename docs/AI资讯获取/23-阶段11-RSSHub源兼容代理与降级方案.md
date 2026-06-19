# 23 - 阶段11 - RSSHub 源兼容代理与降级方案

> 撰写日期：2026-06-11  
> 范围：AI资讯获取模块中的 RSSHub 源抓取稳定性修复。  
> 目标：不修改 RSSHub 项目、不修改 Horizon 项目，在本项目内完成 RSSHub route 失效时的自动兼容与降级。

## 1. 背景

当前 AI资讯获取模块中，RSSHub 源使用 `via: 'rsshub' + rsshubPath` 建模。运行时由 `server/src/news/horizon.ts` 将源转换为：

```text
{rsshub.baseUrl}{rsshubPath}
```

例如：

```text
http://localhost:1200/anthropic/blog
```

用户反馈 RSSHub 页面返回：

```text
NotFoundError
Route: /anthropic/blog
Full Route: /anthropic/blog
```

这说明 RSSHub 服务即使可达，具体 route 也可能不存在、已迁移、被删除，或与当前 RSSHub 版本不匹配。

当前 `ensureRsshubUp()` 只检查 RSSHub 根路径是否可访问，不检查每个具体 route。因此 route 级失败会进入 Horizon RSS 抓取阶段，最终表现为该源抓不到内容。

## 2. 约束

1. 不修改 `E:\Work2\AI_Work\tool\RSSHub\RSSHub` 项目。
2. 不修改 `E:\Work2\AI_Work\tool\Horizon` 项目。
3. 保持现有 UI 勾选体验：用户仍然勾选 RSSHub 源。
4. Horizon 仍只接收普通 RSS/Atom URL。
5. 单个源失败不能拖垮整个领域任务。
6. 运行日志必须说明 RSSHub route 不可用、是否使用备用适配器、是否跳过。

## 3. 推荐方案

在本项目后端新增“本地 Feed 代理层”：

```text
用户勾选 RSSHub 源
  -> 本项目生成 Horizon config
  -> RSSHub 源 URL 不再直接写 {rsshub.baseUrl}{rsshubPath}
  -> 改写为本项目本地 feed endpoint
  -> Horizon 像抓普通 RSS 一样抓取本地 endpoint
  -> 本地 endpoint 内部决定：
       1. 透传可用 RSSHub route
       2. RSSHub route 不可用时走备用适配器
       3. 无备用适配器时返回空 RSS，并记录诊断
```

建议新增 endpoint：

```text
GET /api/news/feeds/:sourceId.xml
```

例如 `R08 Anthropic Blog` 给 Horizon 的 URL 从：

```text
http://localhost:1200/anthropic/blog
```

变为：

```text
http://127.0.0.1:{AIDA_PORT}/api/news/feeds/R08.xml
```

本地代理输出标准 RSS XML，Horizon 无需感知 RSSHub、HTML 抓取、fallback 等细节。

## 4. 设计细节

### 4.1 URL 生成

新增函数：

```ts
resolveNewsFeedUrl(source, cfg, options)
```

规则：

| 源类型 | Horizon config 中的 URL |
|---|---|
| `via: 'direct'` | 保持原始 `source.url` |
| `via: 'rsshub'` 且代理启用 | `http://127.0.0.1:{port}/api/news/feeds/{source.id}.xml` |
| `via: 'rsshub'` 且代理禁用 | 保持 `{rsshub.baseUrl}{rsshubPath}` |

阶段 11 默认启用代理。这样用户无需改设置。

### 4.2 本地 Feed 代理流程

`GET /api/news/feeds/:sourceId.xml`：

1. 读取 `news-config.json`。
2. 按 `sourceId` 查找 RSSHub 源。
3. 尝试抓取 `{rsshub.baseUrl}{rsshubPath}`。
4. 判断返回是否是有效 RSS/Atom：
   - HTTP 2xx
   - `content-type` 或正文中包含 `rss` / `feed` / `rdf`
   - `feedparser` 能解析出标题或条目，或 XML 根节点是 RSS/Atom
5. 如果可用：透传 RSSHub XML。
6. 如果不可用：调用该源的 fallback adapter。
7. 如果没有 fallback adapter：返回空 RSS，避免 Horizon 报错。

### 4.3 源适配表

新增文件：

```text
server/src/news/rsshub-adapters.ts
```

建议结构：

```ts
type NewsFeedAdapterKind = 'rsshub' | 'direct-rss' | 'html-list' | 'empty';

interface NewsFeedAdapter {
  sourceId: string;
  kind: NewsFeedAdapterKind;
  directUrl?: string;
  pageUrl?: string;
  status: 'ready' | 'needs-review' | 'unavailable';
}
```

第一阶段先覆盖高优先级 AI 官方源：

| ID | 名称 | 当前 RSSHub path | 阶段 11 处理 |
|---|---|---|---|
| R08 | Anthropic Blog | `/anthropic/blog` | route 不可用时走官网新闻页 HTML adapter |
| R09 | Google DeepMind | `/google/deepmind` | route 不可用时走官网新闻页 HTML adapter |
| R10 | Meta AI Blog | `/meta/ai` | route 不可用时先返回空 RSS，标记 needs-review |
| R45-R53 | 其他 AI 官方候选 | 多个候选 route | 先返回空 RSS并记录 needs-review，后续逐个补 adapter |

第二阶段再扩展中文媒体、商业、政策源。

### 4.4 HTML 转 RSS

为没有公开 RSS 的官网页面提供轻量 HTML adapter：

1. 抓取官网列表页。
2. 提取文章链接、标题、摘要、日期。
3. 转换为 RSS 2.0。
4. 每个源限制最多 20 条，防止异常页面生成过大 feed。
5. 如果解析不到条目，返回空 RSS并记录诊断。

阶段 11 不追求一次覆盖所有源，先建立稳定框架和高价值源闭环。

### 4.5 空 RSS 兜底

当 RSSHub route 和 fallback 都不可用时，返回：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Source unavailable: Anthropic Blog</title>
    <description>RSSHub route unavailable and no fallback adapter is ready.</description>
    <link>http://127.0.0.1</link>
  </channel>
</rss>
```

这样 Horizon 的 RSS 抓取器会得到 0 条内容，而不是 HTTP 404/HTML 错误页。

## 5. 运行日志与可观测性

新增源级诊断日志：

```text
[AI人工智能] RSSHub 代理：Anthropic Blog 使用备用适配器 html-list
[AI人工智能] RSSHub 代理：Meta AI Blog route 不可用，暂无备用适配器，已跳过
```

实现上可以先在运行前对选中的 RSSHub 源做一次轻量预检查，输出日志；真实抓取仍由 Horizon 请求本地 feed endpoint 完成。

## 6. 测试计划

### 后端单元测试

1. `resolveRssUrl` 或新函数对 RSSHub 源返回本地代理 URL。
2. direct RSS 源保持原始 URL。
3. 本地 feed endpoint 找不到 sourceId 返回 404。
4. RSSHub route 可用时透传 XML。
5. RSSHub route 404 时调用 fallback。
6. 无 fallback 时返回空 RSS，状态码仍为 200。
7. 返回 XML 不包含密钥、token 或本地敏感路径。

### 集成验证

1. 勾选 `R08 Anthropic Blog` 后运行 AI 领域抓取。
2. Horizon runtime config 中 RSS URL 应指向本项目 `/api/news/feeds/R08.xml`。
3. RSSHub `/anthropic/blog` 失效时任务不失败。
4. 日志说明使用 fallback 或跳过。
5. 其他 direct RSS 源不受影响。

## 7. 实施阶段

### P1 - 文档与模型

- 新增本文档。
- 新增 RSSHub feed adapter 类型与工具函数。
- 新增 RSS XML 生成工具。

### P2 - HTTP endpoint

- 新增 `GET /api/news/feeds/:sourceId.xml`。
- 支持 RSSHub route 透传。
- 支持空 RSS 兜底。

### P3 - Horizon 配置接入

- 修改 RSSHub URL 生成逻辑，默认指向本地 feed 代理。
- 保留测试注入参数，避免破坏既有单元测试。

### P4 - 高优先级 fallback

- 为 `R08 Anthropic Blog` 提供 HTML 列表页 fallback。
- 为 `R09 Google DeepMind` 提供 HTML 列表页 fallback。
- 其他 RSSHub 源先以空 RSS + needs-review 兜底，确保任务稳定。

### P5 - 日志与验证

- 运行前输出选中 RSSHub 源的代理模式诊断。
- 补充单元测试。
- 运行 server test 和 typecheck。

## 8. 验收标准

- RSSHub route 404 不再导致资讯获取任务整体失败。
- Horizon 不需要改代码。
- RSSHub 项目不需要改代码。
- 用户无需修改勾选方式。
- 至少 `R08 Anthropic Blog` 在 RSSHub route 不存在时能通过 fallback 返回有效 RSS。
- 无 fallback 的 RSSHub 源返回空 RSS，不返回 HTML 错误页。
- 后端测试通过。

## 9. 后续扩展

阶段 11 完成后，可以继续做一个“RSSHub 源健康面板”：

- 显示每个 RSSHub 源最近一次状态。
- 标记 `RSSHub route 可用 / fallback 可用 / 暂不可用`。
- 提供一键刷新健康检查。
- 支持导出失效源清单，方便后续逐个补 adapter。

## 10. 安全补充

本任务不会处理明文密钥迁移，但实现过程中必须遵守：

- feed endpoint 不输出 API key、Apify token、模型 key。
- 日志只输出 sourceId、源名称、route 状态，不输出密钥值。
- 测试 fixture 不写真实密钥。
- 后续应单独安排密钥迁移与轮换任务。
