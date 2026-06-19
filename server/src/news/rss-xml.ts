export interface RssFeedItem {
  title: string;
  link: string;
  description?: string;
  author?: string;
  pubDate?: Date;
  guid?: string;
}

export interface RssFeedInput {
  title: string;
  link: string;
  description: string;
  items?: RssFeedItem[];
  generatedAt?: Date;
}

export function renderRssFeed(input: RssFeedInput): string {
  const generatedAt = input.generatedAt ?? new Date();
  const items = input.items ?? [];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    '  <channel>',
    `    <title>${escapeXml(input.title)}</title>`,
    `    <link>${escapeXml(input.link)}</link>`,
    `    <description>${escapeXml(input.description)}</description>`,
    `    <lastBuildDate>${escapeXml(generatedAt.toUTCString())}</lastBuildDate>`,
    ...items.map(renderItem),
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

export function renderEmptyRssFeed(title: string, description: string, link = 'http://127.0.0.1'): string {
  return renderRssFeed({ title, link, description, items: [] });
}

function renderItem(item: RssFeedItem): string {
  const guid = item.guid ?? item.link;
  const lines = [
    '    <item>',
    `      <title>${escapeXml(item.title)}</title>`,
    `      <link>${escapeXml(item.link)}</link>`,
    `      <guid isPermaLink="${guid === item.link ? 'true' : 'false'}">${escapeXml(guid)}</guid>`,
  ];
  if (item.description) lines.push(`      <description>${escapeXml(item.description)}</description>`);
  if (item.author) lines.push(`      <author>${escapeXml(item.author)}</author>`);
  if (item.pubDate) lines.push(`      <pubDate>${escapeXml(item.pubDate.toUTCString())}</pubDate>`);
  lines.push('    </item>');
  return lines.join('\n');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
