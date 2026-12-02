# P07 SPEC — GeckoLens Observatory（Long Tail Hackathon：Analytics, Data & Media 赛道）

- **目标赛事**：CoinGecko × Superteam Long Tail Hackathon — [Analytics, Data & Media](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data)
- **奖池**：1st **\$3,000 USDC** / 2nd **\$2,000 USDC** / 3rd **\$1,250 USDC**（+ 1 年 CoinGecko Lite API 套餐）
- **截止时间**：2026-12-15 23:59 UTC（开奖：2026-12-22）
- **目标公网地址**：`https://observatory.sicbot.cn`（`banwa` 端口 `4104`，`LIVE_PRO` 模式）
- **目标公开仓库**：`https://github.com/zjmwqx/geckolens-observatory`
- **视觉与定位区隔**：采用 *The Pudding / Economist / FT* 风格**暖白编辑部数据新闻杂志美学**（衬线标题 + 清晰数据故事 + 自动撰写周报 + 可嵌入外部博客的实时图表 Widget），与 P01（暗黑量化）、P02（暗黑 Agent 安全）、P06（清新支付消费 App）实现 100% 视觉与功能独立。

---

## 核心功能模块
1. **Solana Launchpad Survival Study（发射台生存漏斗研究）**：基于 CoinGecko Solana `megafilter` / 新池与热门池队列数据，追踪各 DEX/发射台新池在不同生命周期（<24h / 1–7d / 7–30d / 30d+）的真实流动性留存率与死亡率，并自动生成带数据引用的洞见摘要。
2. **Narrative Rotation & Weekly Research Note（叙事轮动与自动周报）**：对比 Solana 核心叙事板块（AI Agents、DePIN、Memecoins、DeFi、RWA/xStocks）的市值与 24h 成交量轮动，实时生成结构化可分享的 **Weekly Research Note**（支持一键复制 Markdown / X Thread 格式）。
3. **Public Treasury Risk & Live Embeddable Chart Studio（上市公司加密金库风险 + 可嵌入实时图表工坊）**：调用 CoinGecko Public Treasury 端点计算持仓成本 vs 市值安全垫（下跌多少触发水下风险），并提供真正可外嵌到 Substack/博客的 `/embed/chart` 实时图表路由与一键 `<iframe>` 代码生成器。
4. **Solana 链上集成**：集成 `@solana/web3.js` 实时拉取 Solana 主网 Slot/Epoch/TPS 活跃脉搏并展示在杂志顶栏数据带。
