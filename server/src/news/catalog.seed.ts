// 阶段 9：把 20260604-清单-资讯源-整理版.md 结构化为源目录种子（catalog）。
// 同一源跨领域只存一条，domains[] 标归属（#1/#2/#3/#4/#17）。
// RSSHub 段统一用 via:'rsshub' + rsshubPath，运行时拼 baseUrl（#10）。

import type {
  NewsCatalogSource,
  NewsDomainId,
  NewsGithubUserCatalogSource,
  NewsHackerNewsCatalogSource,
  NewsOssInsightCatalogSource,
  NewsRedditSubCatalogSource,
  NewsRssCatalogSource,
  NewsRssSourceNature,
  NewsTelegramCatalogSource,
  NewsTwitterCatalogSource,
} from './types.ts';

type D = NewsDomainId[];

function rss(id: string, name: string, url: string, domains: D, description: string, sourceNature: NewsRssSourceNature): NewsRssCatalogSource {
  return { kind: 'rss', via: 'direct', sourceNature, id, name, url, domains, description };
}
function hub(id: string, name: string, rsshubPath: string, domains: D, description: string, sourceNature: NewsRssSourceNature): NewsRssCatalogSource {
  return { kind: 'rss', via: 'rsshub', sourceNature, id, name, rsshubPath, domains, description };
}
function ghUser(id: string, username: string, cnName: string, identity: string, domains: D, description: string): NewsGithubUserCatalogSource {
  return { kind: 'github_user', id, name: username, username, cnName, identity, domains, description };
}
function oss(id: string, name: string, period: 'past_24_hours' | 'past_28_days', domains: D, description: string): NewsOssInsightCatalogSource {
  return {
    kind: 'ossinsight',
    id,
    name,
    period,
    languages: ['All', 'Python', 'TypeScript', 'Rust'],
    keywords: ['ai', 'llm', 'agent', 'gpt', 'transformer', 'diffusion', 'rag', 'langchain', 'ml', 'deep-learning'],
    minStars: 10,
    maxItems: 30,
    domains,
    description,
  };
}
function hn(id: string, name: string, domains: D, description: string): NewsHackerNewsCatalogSource {
  return { kind: 'hackernews', id, name, fetchTopStories: 30, minScore: 100, domains, description };
}
function rsub(
  id: string,
  name: string,
  subreddit: string,
  fetchLimit: number,
  minScore: number,
  domains: D,
  description: string,
): NewsRedditSubCatalogSource {
  return { kind: 'reddit_sub', id, name, subreddit, sort: 'hot', timeFilter: 'day', fetchLimit, minScore, domains, description };
}
function tg(id: string, name: string, channel: string, domains: D, description: string): NewsTelegramCatalogSource {
  return { kind: 'telegram', id, name, channel, fetchLimit: 20, domains, description };
}
function tw(id: string, username: string, cnName: string, identity: string, domains: D, description?: string): NewsTwitterCatalogSource {
  return { kind: 'twitter', id, name: username, username, cnName, identity, domains, description: description ?? identity };
}

const AI: NewsDomainId = 'ai';
const TD: NewsDomainId = 'techdev';
const BV: NewsDomainId = 'bizvc';
const PO: NewsDomainId = 'policy';

const RSS_SOURCES: NewsCatalogSource[] = [
  rss('R04', 'OpenAI Blog', 'https://openai.com/news/rss.xml', [AI], 'OpenAI 官方模型、产品、API、安全与研究更新', 'official'),
  rss('R05', 'Hugging Face Blog', 'https://huggingface.co/blog/feed.xml', [AI], '开源 AI 生态内容，覆盖模型发布、数据集、工具链和社区实践', 'official'),
  rss('R37', 'Google AI Blog', 'https://blog.google/innovation-and-ai/technology/ai/rss/', [AI], 'Google 官方 AI 产品、研究、Gemini 生态和平台动态', 'official'),
  rss('R38', 'NVIDIA Developer Blog：Generative AI', 'https://developer.nvidia.com/blog/category/generative-ai/feed/', [AI], 'NVIDIA 官方生成式 AI、GPU 推理、CUDA、模型部署和开发实践', 'official'),
  rss('R39', 'AWS Machine Learning Blog', 'https://aws.amazon.com/blogs/machine-learning/feed/', [AI], 'AWS 官方机器学习、Bedrock、SageMaker、云端 AI 工程和案例', 'official'),
  rss('R40', 'LangChain Blog', 'https://www.langchain.com/blog/rss.xml', [AI], 'LangChain 官方，覆盖 LangGraph、LangSmith、Agent 工程和 LLM 应用开发', 'official'),
  rss('R41', 'Ollama Blog', 'https://ollama.com/blog/rss.xml', [AI], 'Ollama 官方，本地模型运行、模型分发、客户端与产品更新', 'official'),
  rss('R42', 'Replicate Blog', 'https://replicate.com/blog/rss', [AI], 'Replicate 官方，覆盖模型托管、推理 API、多模态模型和应用案例', 'official'),
  rss('R43', 'PyTorch Blog', 'https://pytorch.org/blog/feed/', [AI], 'PyTorch 官方框架、版本发布、生态工具和工程实践', 'official'),
  rss('R44', 'TensorFlow Blog', 'https://blog.tensorflow.org/feeds/posts/default?alt=rss', [AI], 'TensorFlow 官方框架、模型、工具链和移动端 / Web AI 动态', 'official'),
  rss('R01', 'ArXiv cs.AI', 'http://export.arxiv.org/rss/cs.AI', [AI], 'AI 方向论文预印本，适合追踪智能体、推理、规划等研究趋势', 'third_party'),
  rss('R02', 'ArXiv cs.CL', 'http://export.arxiv.org/rss/cs.CL', [AI], 'NLP 与计算语言学论文，适合追踪 LLM、对齐、评测和多语言研究', 'third_party'),
  rss('R03', 'ArXiv cs.LG', 'http://export.arxiv.org/rss/cs.LG', [AI], '机器学习论文预印本，适合追踪训练方法、模型结构和优化技术', 'third_party'),
  rss('R06', 'Simon Willison', 'https://simonwillison.net/atom/everything/', [AI, TD], 'AI 工具、LLM 应用、开源开发和工程实践笔记', 'third_party'),
  rss('R07', 'MIT Technology Review', 'https://www.technologyreview.com/feed/', [AI, TD], '科技趋势媒体，适合抓 AI、能源、生物技术和社会影响分析', 'third_party'),
  rss('R14', 'IT之家', 'https://www.ithome.com/rss/', [AI, TD], '中文科技快讯，适合抓 AI 产品、消费电子、互联网公司和政策新闻', 'third_party'),
  rss('R11', "Lil'Log (Lilian Weng)", 'https://lilianweng.github.io/index.xml', [AI], 'Lilian Weng 深度技术博客，偏 LLM Agent、强化学习和 AI Safety；由原 RSSHub 改为直连 Atom', 'third_party'),
  hub('R08', 'Anthropic Blog', '/anthropic/blog', [AI], 'Anthropic 官方模型、产品、安全、研究和公司动态', 'official'),
  hub('R09', 'Google DeepMind', '/google/deepmind', [AI], 'Google DeepMind 官方研究、模型、产品与科学应用更新', 'official'),
  hub('R10', 'Meta AI Blog', '/meta/ai', [AI], 'Meta AI 官方开源模型、基础设施、研究项目和产品实验', 'official'),
  hub('R45', 'DeepSeek News / Docs', '/deepseek/news', [AI], 'DeepSeek 官方模型、API、研究和版本动态；未发现公开直连 RSS，RSSHub 候选，需自建复核', 'official'),
  hub('R46', 'Kimi / Moonshot AI', '/moonshot/news', [AI], 'Moonshot / Kimi 官方产品、模型能力、开放平台与 API 动态；未发现公开直连 RSS，RSSHub 候选，需自建复核', 'official'),
  hub('R47', 'Qwen Research / Blog', '/qwen/blog', [AI], 'Qwen 官方模型、研究、开源权重、推理与应用动态；未发现公开直连 RSS，RSSHub 候选，需自建复核', 'official'),
  hub('R48', 'Mistral AI News', '/mistral/news', [AI], 'Mistral AI 官方模型、产品、平台、企业方案和研究动态；未发现公开直连 RSS，RSSHub 候选，需自建复核', 'official'),
  hub('R49', 'Cohere Blog', '/cohere/blog', [AI], 'Cohere 官方 Command 模型、企业 AI、RAG、检索和安全动态；未发现公开直连 RSS，RSSHub 候选，需自建复核', 'official'),
  hub('R50', 'Stability AI News', '/stabilityai/news', [AI], 'Stability AI 官方图像、视频、音频生成模型和产品动态；未发现公开直连 RSS，RSSHub 候选，需自建复核', 'official'),
  hub('R51', 'ElevenLabs Blog', '/elevenlabs/blog', [AI], 'ElevenLabs 官方语音合成、语音 Agent、音频模型和产品更新；未发现公开直连 RSS，RSSHub 候选，需自建复核', 'official'),
  hub('R52', 'xAI News', '/xai/news', [AI], 'xAI 官方 Grok 模型、产品和公司动态；未发现公开直连 RSS，RSSHub 候选，需自建复核', 'official'),
  hub('R53', 'Perplexity Blog', '/perplexity/blog', [AI], 'Perplexity 官方搜索、研究助手、企业产品和模型接入动态；未发现公开直连 RSS，RSSHub 候选，需自建复核', 'official'),
  hub('R12', 'The Batch (Andrew Ng)', '/deeplearning-ai/the-batch', [AI], 'deeplearning.ai 周报，覆盖 AI 新闻、论文、工具和产业观察', 'third_party'),
  hub('R13', '机器之心', '/jiqizhixin', [AI], '中文 AI 技术媒体，覆盖论文、模型、产业应用、会议和创业动态；原 `https://jiqizhixin.com/rss` 实测返回 HTML，改为 RSSHub 候选', 'third_party'),
  hub('R15', '量子位', '/qbitai', [AI], '中文 AI 科技媒体，覆盖大模型、机器人、自动驾驶、AI 公司和融资', 'third_party'),
  hub('R16', '新智元', '/aiera', [AI], '中文 AI 科技媒体，覆盖大模型、科研进展、AI 产品和产业热点', 'third_party'),
  rss('R54', 'GitHub Blog', 'https://github.blog/feed/', [TD], 'GitHub 官方产品、平台、安全、开源生态和开发者工具动态', 'official'),
  rss('R55', 'GitHub Changelog', 'https://github.blog/changelog/feed/', [TD], 'GitHub 官方功能变更、平台更新和开发者体验改进', 'official'),
  rss('R56', 'GitLab Blog', 'https://about.gitlab.com/atom.xml', [TD], 'GitLab 官方 DevOps、CI/CD、安全、平台和企业实践', 'official'),
  rss('R57', 'Vercel Blog', 'https://vercel.com/atom', [TD], 'Vercel 官方前端平台、部署、Next.js 生态和开发者体验', 'official'),
  rss('R58', 'Cloudflare Blog', 'https://blog.cloudflare.com/rss/', [TD], 'Cloudflare 官方网络、安全、边缘计算、Workers 和基础设施动态', 'official'),
  rss('R59', 'Docker Blog', 'https://www.docker.com/feed/', [TD], 'Docker 官方容器、开发工作流、桌面端、Hub 和平台更新', 'official'),
  rss('R60', 'Kubernetes Blog', 'https://kubernetes.io/feed.xml', [TD], 'Kubernetes 官方版本、生态、社区和云原生基础设施公告', 'official'),
  rss('R61', 'Rust Blog', 'https://blog.rust-lang.org/feed.xml', [TD], 'Rust 官方语言、编译器、工具链和版本动态', 'official'),
  rss('R62', 'Go Blog', 'https://go.dev/blog/feed.atom', [TD], 'Go 官方语言、工具链、版本发布和工程实践', 'official'),
  rss('R63', 'Python Insider', 'https://blog.python.org/feeds/posts/default?alt=rss', [TD], 'Python 官方博客，覆盖语言版本、发布候选和社区公告', 'official'),
  rss('R64', 'Node.js Blog', 'https://nodejs.org/en/feed/blog.xml', [TD], 'Node.js 官方运行时、版本发布、安全更新和生态动态', 'official'),
  rss('R65', 'TypeScript Blog', 'https://devblogs.microsoft.com/typescript/feed/', [TD], 'TypeScript 官方发布、设计说明和编译器更新', 'official'),
  rss('R66', 'React Blog', 'https://react.dev/rss.xml', [TD], 'React 官方框架更新、生态说明和架构演进', 'official'),
  rss('R67', 'Vue Blog', 'https://blog.vuejs.org/feed.rss', [TD], 'Vue 官方框架、版本和生态工具更新', 'official'),
  rss('R68', 'Deno Blog', 'https://deno.com/feed', [TD], 'Deno 官方运行时、部署平台和 JavaScript / TypeScript 工具链更新', 'official'),
  rss('R69', 'Bun Blog', 'https://bun.sh/rss.xml', [TD], 'Bun 官方运行时、包管理器、测试器和开发工具更新', 'official'),
  rss('R70', 'Astro Blog', 'https://astro.build/rss.xml', [TD], 'Astro 官方前端框架、内容站点和岛屿架构生态动态', 'official'),
  rss('R71', 'Svelte Blog', 'https://svelte.dev/blog/rss.xml', [TD], 'Svelte 官方框架、SvelteKit 和编译器动态', 'official'),
  rss('R72', 'Tailwind CSS Blog', 'https://tailwindcss.com/feeds/feed.xml', [TD], 'Tailwind CSS 官方版本、设计系统和前端工作流更新', 'official'),
  rss('R73', 'Chrome Developers Blog', 'https://developer.chrome.com/blog/feed.xml', [TD], 'Chrome 官方 Web 平台、浏览器能力和开发者工具动态', 'official'),
  rss('R74', 'web.dev Blog', 'https://web.dev/static/blog/feed.xml', [TD], 'Google 官方 Web 性能、PWA、前端最佳实践和平台能力更新', 'official'),
  rss('R21', 'Stratechery', 'https://stratechery.com/feed/', [TD, BV], 'Ben Thompson 的科技战略与商业模式深度分析', 'third_party'),
  rss('R22', 'The Verge', 'https://www.theverge.com/rss/index.xml', [TD, BV], '消费科技媒体，覆盖 AI 产品、硬件、平台公司和互联网文化', 'third_party'),
  rss('R23', 'Ars Technica', 'https://feeds.arstechnica.com/arstechnica/index', [TD], '硬核科技媒体，覆盖软件、硬件、安全、科学和科技政策', 'third_party'),
  rss('R24', 'TechCrunch', 'https://techcrunch.com/feed/', [TD, BV], '科技创业媒体，覆盖融资、并购、产品发布和公司动态', 'third_party'),
  rss('R25', 'Wired', 'https://www.wired.com/feed/rss', [TD, BV], '科技文化长文媒体，覆盖 AI、网络安全、商业和社会影响', 'third_party'),
  rss('R26', '少数派', 'https://sspai.com/feed', [TD], '中文效率与数字生活媒体，覆盖软件工具、工作流、数码产品和生活方式', 'third_party'),
  rss('R27', '阮一峰', 'https://feeds.feedburner.com/ruanyifeng', [TD], '中文技术周报，覆盖前端、开源项目、工具和互联网观察', 'third_party'),
  hub('R19', '极客公园', '/geekpark', [TD, BV], '中文科技创新媒体，覆盖 AI、硬件、互联网产品和创业公司', 'third_party'),
  hub('R20', '晚点 LatePost', '/latepost', [TD, BV], '中文深度商业媒体，偏大公司、创投、消费科技和产业内幕', 'third_party'),
  rss('R75', 'Apple Newsroom', 'https://www.apple.com/newsroom/rss-feed.rss', [BV], 'Apple 官方产品、平台、服务和公司新闻', 'official'),
  rss('R76', 'Google Blog', 'https://blog.google/rss/', [BV], 'Google 官方公司、产品、AI、云服务和平台动态', 'official'),
  rss('R77', 'Meta Newsroom', 'https://about.fb.com/news/feed/', [BV], 'Meta 官方公司、产品、AI、政策和平台新闻', 'official'),
  rss('R78', 'Amazon News', 'https://www.aboutamazon.com/rss/feed.rss', [BV], 'Amazon 官方公司、AWS、零售、设备和物流生态新闻', 'official'),
  rss('R79', 'Azure Blog', 'https://azure.microsoft.com/en-us/blog/feed/', [BV], 'Microsoft Azure 官方云服务、AI、基础设施和企业产品动态', 'official'),
  rss('R80', 'Stripe Blog', 'https://stripe.com/blog/feed.rss', [BV], 'Stripe 官方支付、金融基础设施、产品和商业洞察', 'official'),
  rss('R81', 'Y Combinator Blog', 'https://www.ycombinator.com/blog/feed', [BV], 'YC 官方创业公司、批次、融资和创业方法论', 'official'),
  rss('R82', 'Sequoia Capital', 'https://sequoiacap.com/feed/', [BV], 'Sequoia 官方投资观点、创业公司和产业趋势', 'official'),
  rss('R83', 'Shopify News', 'https://www.shopify.com/news/feed', [BV], 'Shopify 官方商业、商家生态、产品和平台动态', 'official'),
  rss('R17', '虎嗅', 'https://www.huxiu.com/rss/0.xml', [BV], '中文商业科技媒体，偏公司、产业、商业模式和科技评论；本次连接超时，建议抓取前复核', 'third_party'),
  rss('R18', '36氪', 'https://36kr.com/feed', [BV], '中文创投与商业科技媒体，适合抓融资、创业公司和产业新闻', 'third_party'),
  hub('R84', 'Microsoft Official Blog / AI', '/microsoft/blog', [BV], 'Microsoft 官方公司、AI、Copilot 和企业产品动态；公开 RSS 在本次环境返回 403，RSSHub 候选，需自建复核', 'official'),
  hub('R85', 'a16z', '/a16z', [BV], 'a16z 官方投资观点、AI、创业公司和科技产业分析；未发现稳定直连 RSS，RSSHub 候选，需自建复核', 'official'),
  hub('R86', 'NVIDIA Newsroom', '/nvidia/newsroom', [BV], 'NVIDIA 官方公司、财报、产品、合作与发布会动态；未发现稳定直连 RSS，RSSHub 候选，需自建复核', 'official'),
  hub('R35', 'FT 中文网', '/ft/chinese', [BV, PO], '金融时报中文内容，覆盖全球财经、商业、政策和中国议题', 'third_party'),
  rss('R87', 'U.S. SEC Press Releases', 'https://www.sec.gov/news/pressreleases.rss', [PO], '美国证券交易委员会官方新闻稿，适合追踪监管、上市公司披露和金融市场政策', 'official'),
  rss('R88', 'NIST News', 'https://www.nist.gov/news-events/news/rss.xml', [PO], '美国国家标准与技术研究院官方新闻，适合追踪 AI 标准、网络安全、计量和技术政策', 'official'),
  rss('R28', 'The Economist', 'https://www.economist.com/international/rss.xml', [PO], '全球政治、经济、地缘与国际关系深度分析', 'third_party'),
  rss('R29', 'BBC World', 'http://feeds.bbci.co.uk/news/world/rss.xml', [PO], '国际突发新闻与地区动态，覆盖冲突、政治、社会和公共议题', 'third_party'),
  rss('R31', '澎湃新闻', 'https://feedx.net/rss/thepaper.xml', [PO], '中文综合新闻，适合抓国内时政、社会议题和国际深度报道', 'third_party'),
  hub('R89', 'White House Briefing Room', '/whitehouse/briefing-room', [PO], '美国白宫官方公告、声明和政策发布；未发现稳定直连 RSS，RSSHub 候选，需自建复核', 'official'),
  hub('R90', 'Federal Register', '/federalregister/documents', [PO], '美国联邦公报官方法规、拟议规则和通知；公开 RSS 本次返回拦截页，RSSHub 候选，需自建复核', 'official'),
  hub('R91', 'FTC Press Releases', '/ftc/press-releases', [PO], '美国联邦贸易委员会官方新闻稿，适合追踪反垄断、消费者保护、AI 与平台监管；公开 RSS 本次返回 HTML，RSSHub 候选，需自建复核', 'official'),
  hub('R92', 'U.S. State Department', '/state/press-releases', [PO], '美国国务院官方声明、简报和外交政策动态；公开 feed 本次返回 HTML，RSSHub 候选，需自建复核', 'official'),
  hub('R93', 'Council of the EU Press Releases', '/eu/council/press-releases', [PO], '欧盟理事会官方新闻稿，适合追踪欧盟政策、监管、制裁和国际议题；公开 RSS 本次返回 403，RSSHub 候选，需自建复核', 'official'),
  hub('R32', 'Foreign Affairs', '/foreignaffairs', [PO], '外交政策与国际关系期刊，偏地缘政治、战略和政策分析', 'third_party'),
  hub('R33', 'CFR（外交关系协会）', '/cfr', [PO], '国际关系智库，覆盖外交政策、地区安全和全球治理', 'third_party'),
  hub('R34', 'Reuters World', '/reuters/world', [PO], '国际一手新闻，覆盖政治、冲突、经济、公司和市场快讯', 'third_party'),
  hub('R36', '政见 CNPolitics', '/cnpolitics', [PO], '政治学与公共议题解读，适合补充学术化时政视角', 'third_party'),
  hub('R30', '观察者网', '/guancha', [PO], '中文时政评论与国际关系报道，偏中国视角，兼顾国内时政；原 `https://www.guancha.cn/rss` 实测返回 HTML，改为 RSSHub 候选', 'third_party'),
];

const COMMUNITY_SOURCES: NewsCatalogSource[] = [
  rsub('C01', 'r/MachineLearning', 'MachineLearning', 20, 50, [AI], '机器学习研究社区，适合抓论文讨论、研究争议和高质量技术帖'),
  rsub('C02', 'r/LocalLLaMA', 'LocalLLaMA', 15, 20, [AI], '本地大模型社区，适合抓开源模型、量化、推理部署和硬件实践'),
  rsub('C03', 'r/singularity', 'singularity', 10, 100, [AI], '泛 AI 趋势社区，适合抓大众情绪、AGI 叙事和热点讨论'),
  hn('C04', 'Hacker News', [AI, TD, BV], '技术创业社区，适合发现新产品、论文、开源项目和产业讨论'),
  oss('C05', 'OSS Insight 趋势（近 24 小时）', 'past_24_hours', [AI, TD, BV], 'GitHub 增长趋势源，看今天突然涨星的 AI/工具链项目'),
  oss('C05b', 'OSS Insight 趋势（近 28 天）', 'past_28_days', [AI, TD, BV], 'GitHub 月度趋势，过滤“一日游”，看持续升温的项目'),
  rsub('C06', 'r/programming', 'programming', 15, 100, [TD], '综合编程社区，适合抓开发者热议、语言生态和工程实践'),
  rsub('C07', 'r/rust', 'rust', 10, 30, [TD], 'Rust 社区，适合抓语言版本、生态库、性能工程和系统编程讨论'),
  rsub('C08', 'r/Python', 'Python', 10, 30, [TD], 'Python 社区，适合抓生态库、数据/AI 工具、版本变化和实战经验'),
];

const GITHUB_USER_SOURCES: NewsCatalogSource[] = [
  ghUser('G01', 'torvalds', '林纳斯·托瓦兹', 'Linux 内核 / Git 创始人', [TD], 'Linux、Git、系统软件和底层工程信号'),
  ghUser('G02', 'karpathy', '安德烈·卡帕西', '前 OpenAI 创始成员、前 Tesla AI 总监', [AI, TD], 'AI 工程、模型训练和技术教育信号'),
  ghUser('G03', 'gvanrossum', '吉多·范罗苏姆', 'Python 之父', [TD], 'Python 语言与生态变化信号'),
  ghUser('G04', 'ylecun', '杨立昆', 'AMI Labs 创始人、前 Meta 首席 AI 科学家、图灵奖得主', [AI, TD], 'AI 研究路线和机器学习社区信号'),
  ghUser('G05', 'dhh', '戴维·海涅迈尔·汉森', 'Ruby on Rails 创始人、37signals', [TD, BV], '小团队产品、SaaS、工程文化和开发者工具信号'),
  ghUser('G06', 'antirez', '萨尔瓦托雷·桑菲利波', 'Redis 创始人', [TD], '数据库、基础设施和开源维护信号'),
  ghUser('G07', 'geohot', '乔治·霍兹', 'comma.ai 创始人、iPhone 越狱第一人', [AI, TD], '自动驾驶、AI、系统工程和硬件实践信号'),
  ghUser('G08', 'tiangolo', '暂无通用中文名', 'FastAPI / Typer 作者', [AI, TD], 'Python 后端框架、API 工程和开发工具信号'),
  ghUser('G09', 'soumith', '暂无通用中文名', 'PyTorch 联合创始人', [AI, TD], '深度学习框架和研究工程生态信号'),
  ghUser('G10', 'dgryski', '暂无通用中文名', 'Go 性能优化专家', [TD], 'Go 性能、分布式系统和底层优化信号'),
  ghUser('G11', 'mitchellh', '米切尔·桥本', 'HashiCorp (Terraform/Vagrant) 创始人', [TD, BV], '云基础设施、IaC、开发者工具和开源商业化信号'),
  ghUser('G12', 'josephmisiti', '暂无通用中文名', 'Awesome Machine Learning 维护者', [AI, TD], '机器学习资源聚合与开源项目发现信号'),
  ghUser('G13', 'pjreddie', '暂无通用中文名', 'YOLO 目标检测作者', [AI, TD], '计算机视觉和目标检测项目信号'),
  ghUser('G14', 'sindresorhus', '辛德雷·索鲁斯', 'Node.js / JavaScript 开源高产维护者', [TD], 'JavaScript、Node.js 工具库和开源维护信号'),
  ghUser('G15', 'gaearon', '丹·阿布拉莫夫', 'React 核心贡献者', [TD], 'React、前端框架和开发者体验信号'),
  ghUser('G16', 'yyx990803', '尤雨溪', 'Vue.js 作者', [TD], 'Vue、前端框架和构建工具生态信号'),
  ghUser('G17', 'sebmarkbage', '塞巴斯蒂安·马克巴格', 'React 核心架构师', [TD], 'React 架构、编译器和前端框架演进信号'),
  ghUser('G18', 'ry', '瑞安·达尔', 'Node.js / Deno 创始人', [TD], 'JavaScript 运行时、Deno 和开发者工具信号'),
  ghUser('G19', 'tj', 'TJ Holowaychuk', 'Node.js 早期生态重要作者 / Apex 作者', [TD], 'Node.js 生态、CLI 工具和开发者工具信号'),
  ghUser('G20', 'evanw', '埃文·华莱士', 'esbuild 作者 / Figma 联合创始人', [TD, BV], '高性能构建工具、产品工程和设计工具信号'),
  ghUser('G21', 'ggerganov', '乔治·格尔加诺夫', 'llama.cpp 作者', [AI, TD], '本地 LLM、推理优化和跨平台工程信号'),
  ghUser('G22', 'Jarred-Sumner', '贾里德·萨姆纳', 'Bun 创始人', [TD, BV], 'JavaScript 运行时、包管理和开发者工具创业信号'),
];

const TWITTER_SOURCES: NewsCatalogSource[] = [
  // AI / 研究与伦理
  tw('T01', 'karpathy', '安德烈·卡帕西', '前 OpenAI 创始成员 / 前 Tesla AI 总监', [AI]),
  tw('T02', 'ylecun', '杨立昆', 'AMI Labs 创始人 / 前 Meta 首席 AI 科学家 / 图灵奖得主', [AI]),
  tw('T03', 'sama', '山姆·奥特曼', 'OpenAI CEO', [AI]),
  tw('T04', 'gdb', '格雷格·布罗克曼', 'OpenAI 总裁 / 联合创始人', [AI]),
  tw('T05', 'AndrewYNg', '吴恩达', 'deeplearning.ai / AI Fund 创始人', [AI]),
  tw('T06', 'DrJimFan', '范麟熙', 'NVIDIA GEAR 高级研究员', [AI]),
  tw('T07', 'emollick', '伊桑·莫利克', '沃顿商学院教授，AI 商业应用', [AI]),
  tw('T08', 'goodside', '暂无通用中文名', 'Prompt Engineering 专家', [AI]),
  tw('T09', '_akhaliq', '暂无通用中文名', 'AI 论文自动聚合机器人', [AI]),
  tw('T10', 'svpino', '暂无通用中文名', '实用 ML/DL 教学', [AI]),
  tw('T11', 'cwolferesearch', '暂无通用中文名', 'AI 研究分析', [AI]),
  tw('T12', 'omarsar0', '暂无通用中文名', 'NLP/LLM，DAIR.AI 创始人', [AI]),
  tw('T13', 'fchollet', '弗朗索瓦·肖莱', 'Keras 作者 / 前 Google AI', [AI]),
  tw('T14', 'JeffDean', '杰夫·迪恩', 'Google 首席科学家 / TensorFlow 奠基人', [AI]),
  tw('T15', 'demishassabis', '德米斯·哈萨比斯', 'Google DeepMind CEO / 诺贝尔化学奖得主', [AI]),
  tw('T16', 'geoffreyhinton', '杰弗里·辛顿', '“AI 教父” / 图灵奖得主 / 前 Google', [AI]),
  tw('T17', 'timnitGebru', '蒂姆尼特·格布鲁', 'DAIR 创始人 / AI 伦理先驱', [AI]),
  tw('T18', 'DarioAmodei', '达里奥·阿莫迪', 'Anthropic CEO', [AI]),
  tw('T19', 'mustafasuleyman', '穆斯塔法·苏莱曼', 'Microsoft AI CEO / DeepMind 联合创始人', [AI]),
  tw('T20', 'OriolVinyalsML', '奥里奥尔·维尼亚尔斯', 'Google DeepMind VP / Gemini 技术负责人', [AI]),
  tw('T21', 'seb_ruder', '暂无通用中文名', 'NLP 研究者 / Cohere / NLP News 作者', [AI]),
  tw('T22', 'ilyasut', '伊利亚·苏茨克维', 'Safe Superintelligence 联合创始人 / OpenAI 联合创始人', [AI]),
  tw('T23', 'lilianweng', '莉莲·文', '前 OpenAI 研究员 / LLM Agent 与 AI Safety 深度作者', [AI]),
  tw('T24', 'simonw', '西蒙·威利森', 'Datasette 创建者 / LLM 工具实践者', [AI]),
  tw('T25', 'jeremyphoward', '杰里米·霍华德', 'fast.ai 联合创始人 / 实用深度学习教育', [AI]),
  tw('T26', 'hardmaru', '大卫·哈', 'Sakana AI 联合创始人 / AI 研究者', [AI]),
  tw('T27', 'aidangomez', '艾丹·戈麦斯', 'Cohere CEO / Transformer 论文作者之一', [AI]),
  tw('T28', 'NoamShazeer', '诺姆·沙泽尔', 'Character.AI 联合创始人 / Transformer 与 MoE 研究者', [AI]),
  tw('T29', 'hwchase17', '哈里森·蔡斯', 'LangChain 创始人', [AI]),
  // 商业 / 科技
  tw('T30', 'elonmusk', '埃隆·马斯克', 'Tesla / SpaceX / xAI CEO', [BV]),
  tw('T31', 'pmarca', '马克·安德森', 'a16z 联合创始人 / Netscape 之父', [BV]),
  tw('T32', 'naval', '纳瓦尔·拉维坎特', 'AngelList 创始人 / 投资人思想家', [BV]),
  tw('T33', 'balajis', '巴拉吉·斯里尼瓦桑', '前 Coinbase CTO / 前 a16z GP', [BV]),
  tw('T34', 'patrickc', '暂无通用中文名', 'Stripe CEO / 联合创始人', [BV]),
  tw('T35', 'bgurley', '比尔·格利', 'Benchmark 合伙人 / Uber 早期投资人', [BV]),
  tw('T36', 'cdixon', '克里斯·迪克森', 'a16z Crypto 创始人', [BV]),
  tw('T37', 'bhalligan', '暂无通用中文名', 'HubSpot 联合创始人', [BV]),
  tw('T38', 'harrisj', '暂无通用中文名', '科技产业分析师', [BV]),
  tw('T39', 'satyanadella', '萨提亚·纳德拉', 'Microsoft CEO', [BV]),
  tw('T40', 'tim_cook', '蒂姆·库克', 'Apple CEO', [BV]),
  tw('T41', 'sundarpichai', '桑达尔·皮查伊', 'Google / Alphabet CEO', [BV]),
  tw('T42', 'jack', '杰克·多尔西', 'Block (Square) CEO / Twitter 联合创始人', [BV]),
  tw('T43', 'VitalikButerin', '维塔利克·布特林', 'Ethereum 联合创始人', [BV]),
  tw('T44', 'CathieDWood', '凯西·伍德', 'ARK Invest CEO', [BV]),
  tw('T45', 'chamath', '暂无通用中文名', 'Social Capital CEO', [BV]),
  tw('T46', 'saylor', '迈克尔·塞勒', 'MicroStrategy 创始人 / 比特币布道者', [BV]),
  tw('T47', 'paulg', '保罗·格雷厄姆', 'Y Combinator 联合创始人', [BV]),
  tw('T48', 'tobi', '暂无通用中文名', 'Shopify CEO', [BV]),
  tw('T49', 'DavidSacks', '大卫·萨克斯', '企业家 / All-In Podcast 主持人', [BV]),
  tw('T50', 'benthompson', '本·汤普森', 'Stratechery 作者 / 科技战略分析', [BV]),
  tw('T51', 'benedictevans', '本尼迪克特·埃文斯', '科技产业分析师 / 前 a16z 合伙人', [BV]),
  tw('T52', 'garrytan', '加里·谭', 'Y Combinator CEO', [BV]),
  tw('T53', 'natfriedman', '纳特·弗里德曼', '前 GitHub CEO / AI 投资人', [BV]),
  tw('T54', 'ReidHoffman', '里德·霍夫曼', 'LinkedIn 联合创始人 / Greylock 合伙人', [BV]),
  tw('T55', 'bhorowitz', '本·霍洛维茨', 'a16z 联合创始人', [BV]),
  // 编程 / 开源
  tw('T56', 'dan_abramov', '丹·阿布拉莫夫', 'React 核心团队', [TD]),
  tw('T57', 'youyuxi', '尤雨溪', 'Vue.js 作者', [TD]),
  tw('T58', 'rauchg', '吉列尔莫·劳赫', 'Vercel / Next.js CEO', [TD]),
  tw('T59', 'levelsio', '暂无通用中文名', '独立开发者标杆 / PhotoAI 等', [TD]),
  tw('T60', 't3dotgg', '暂无通用中文名', 'AI+全栈开发 (t3.gg)', [TD]),
  tw('T61', 'wesbos', '韦斯·博斯', '前端教育 / JavaScript 教程', [TD]),
  tw('T62', 'antirez', '萨尔瓦托雷·桑菲利波', 'Redis 创始人', [TD]),
  tw('T63', 'dhh', '戴维·海涅迈尔·汉森', 'Rails 创始人 / 37signals', [TD]),
  tw('T64', 'ID_AA_Carmack', '约翰·卡马克', 'id Software 联合创始人 / 传奇程序员', [TD]),
  tw('T65', 'jimmyhmiller', '暂无通用中文名', '程序员思想家', [TD]),
  tw('T66', 'mitchellh', '米切尔·桥本', 'HashiCorp 创始人', [TD]),
  tw('T67', 'adamwathan', '暂无通用中文名', 'Tailwind CSS 作者', [TD]),
  tw('T68', 'tjholowaychuk', '暂无通用中文名', 'Node.js 早期生态 / Apex 作者', [TD]),
  tw('T69', 'b0rk', 'Julia Evans', '技术教育 / Wizard Zines', [TD]),
  tw('T70', 'swyx', '暂无通用中文名', 'The Coding Career Handbook 作者', [TD]),
  tw('T71', 'kentcdodds', '暂无通用中文名', 'React 教育 / Testing Library', [TD]),
  tw('T72', 'addyosmani', '暂无通用中文名', 'Google Chrome 工程总监', [TD]),
  tw('T73', 'troyhunt', '暂无通用中文名', 'Have I Been Pwned 创始人 / 安全专家', [TD]),
  tw('T74', 'mipsytipsy', 'Charity Majors', 'Honeycomb 联合创始人 / 观测性专家', [TD]),
  tw('T75', 'codinghorror', '杰夫·阿特伍德', 'Stack Overflow / Discourse 联合创始人', [TD]),
  tw('T76', 'shadcn', '暂无通用中文名', 'shadcn/ui 作者', [TD]),
  tw('T77', 'Rich_Harris', '里奇·哈里斯', 'Svelte 作者', [TD]),
  tw('T78', 'jarredsumner', '贾里德·萨姆纳', 'Bun 创始人', [TD]),
  tw('T79', 'brendaneich', '布兰登·艾奇', 'JavaScript 创始人 / Brave CEO', [TD]),
  tw('T80', 'ahejlsberg', '安德斯·海尔斯伯格', 'TypeScript / C# 架构师', [TD]),
  tw('T81', 'jeresig', '约翰·雷西格', 'jQuery 作者', [TD]),
  tw('T82', 'mjackson', '迈克尔·杰克逊', 'React Router / Remix 联合作者', [TD]),
  tw('T83', 'rob_pike', '罗布·派克', 'Go 语言联合设计者', [TD]),
  // 机构号
  tw('T84', 'OpenAI', '机构号', '机构号', [AI, BV], '官方模型、产品、API、安全和研究动态'),
  tw('T85', 'AnthropicAI', '机构号', '机构号', [AI, BV], '官方 Claude 模型、企业产品、安全研究和公司动态'),
  tw('T86', 'GoogleDeepMind', '机构号', '机构号', [AI, BV], '官方 AI 研究、Gemini 系列、科学应用和模型发布'),
  tw('T87', 'huggingface', '机构号', '机构号', [AI, TD], '开源模型、数据集、Spaces、工具链和社区活动'),
  tw('T88', 'LangChainAI', '机构号', '机构号', [AI, TD], 'LLM 应用开发框架、LangGraph、LangSmith 和 Agent 工程实践'),
  tw('T89', 'vllm_project', '机构号', '机构号', [AI, TD], '高吞吐 LLM 推理框架，适合抓部署、性能和版本发布动态'),
  tw('T90', 'PyTorch', '机构号', '机构号', [AI, TD], '深度学习框架官方动态，覆盖版本发布、生态工具和工程实践'),
  tw('T91', 'Google', '机构号', '机构号', [AI, TD, BV], 'Google 官方产品、AI、云服务、开发者和公司动态'),
  tw('T92', 'GitHub', '机构号', '机构号', [TD, BV], 'GitHub 官方产品、开源生态、安全和开发者平台动态'),
  // 时事 / 政策（新增）
  tw('T93', 'ianbremmer', '伊恩·布雷默', 'Eurasia Group / GZERO Media 创始人，地缘政治风险分析', [PO]),
  tw('T94', 'RichardHaass', '理查德·哈斯', '美国对外关系委员会（CFR）荣休会长，外交政策', [PO]),
  tw('T95', 'PeterZeihan', '彼得·泽伊汉', '地缘政治战略分析师 / Zeihan on Geopolitics', [PO]),
  tw('T96', 'niubi', '比尔·毕晓普', 'Sinocism 中国政经简报作者，中国政策与中美关系', [PO]),
  tw('T97', 'adam_tooze', '亚当·图兹', '哥伦比亚大学经济史学家，全球财经与地缘政治（Chartbook）', [PO]),
  tw('T98', 'elerianm', '穆罕默德·埃尔-埃利安', '安联（Allianz）首席经济顾问，全球市场与财经政策', [PO]),
];

const TELEGRAM_SOURCES: NewsCatalogSource[] = [
  tg('TG01', 'zaihuapd（差评）', 'zaihuapd', [AI, TD, BV], '差评相关科技/AI 快讯频道，适合抓中文科技热点和产品消息'),
  tg('TG02', 'aiera_china（新智元）', 'aiera_china', [AI], '新智元 Telegram 频道，适合抓中文 AI 新闻、论文和产业快讯'),
  tg('TG03', 'jiqizhixin（机器之心）', 'jiqizhixin', [AI], '机器之心 Telegram 频道，适合抓 AI 研究、模型和产业动态'),
  tg('TG04', 'qbitai（量子位）', 'qbitai', [AI], '量子位 Telegram 频道，适合抓大模型、机器人和 AI 公司快讯'),
  tg('TG05', 'ainews', 'ainews', [AI], '英文 AI 新闻聚合频道，适合抓海外 AI 快讯、产品和研究动态'),
  tg('TG06', 'deeptech', 'deeptech', [AI, TD], '深度技术频道，适合抓硬科技、前沿研究和产业化线索'),
  tg('TG07', 'kejiquan（科技圈）', 'kejiquan', [AI, TD, BV], '科技圈综合频道，适合抓中文互联网、数码、AI 和公司动态'),
];

/** 清单种子目录全集（深拷贝返回，避免被运行时改动污染）。 */
export function seedNewsCatalog(): NewsCatalogSource[] {
  const all: NewsCatalogSource[] = [
    ...RSS_SOURCES,
    ...COMMUNITY_SOURCES,
    ...GITHUB_USER_SOURCES,
    ...TWITTER_SOURCES,
    ...TELEGRAM_SOURCES,
  ];
  return JSON.parse(JSON.stringify(all)) as NewsCatalogSource[];
}
