#!/usr/bin/env node
/* ============================================================
   从 content/posts/*.md 生成 rss.xml
   ------------------------------------------------------------
   用法：
     node tools/rss.mjs            生成并覆盖 rss.xml
     node tools/rss.mjs --check    只打印会生成什么，不写文件

   · 只认带 frontmatter、且 title 非空的 md
   · 跳过 _ 开头的文件（_template.md 是模板）
   · 按 date 从新到旧排
   · 零依赖，只用 node 内置模块
   ============================================================ */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POST_DIR = path.join(ROOT, 'content', 'posts');
const SITE = 'https://essia1225.github.io/';
const FEED_TITLE = 'Essia 的赛博空间';
const FEED_DESC = '在学前端，也做点小东西。笔记、小工具和一些还没做完的事。';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');

/* 和 js/posts.js 的 PROBE_MAX 保持一致 */
const PROBE_MAX = 24;

/* 页面能加载的文件名：数字命名 + list.json 里登记的 */
function allowedFiles() {
  const allowed = new Set();
  for (let i = 1; i <= PROBE_MAX; i++) allowed.add(i + '.md');
  const manifest = path.join(POST_DIR, 'list.json');
  if (fs.existsSync(manifest)) {
    try {
      const arr = JSON.parse(fs.readFileSync(manifest, 'utf8'));
      if (Array.isArray(arr)) arr.forEach((f) => String(f || '').trim() && allowed.add(String(f).trim()));
    } catch (e) {
      console.warn('list.json 解析失败，忽略自定义文件名：' + e.message);
    }
  }
  return allowed;
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function frontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return null;
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([\w-]+)\s*:\s*(.*)$/.exec(line);
    if (kv) data[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '');
  }
  return data;
}

function rfc822(dateStr, fallback) {
  const d = new Date((dateStr || fallback) + 'T10:00:00+08:00');
  if (isNaN(d.getTime())) return 'Thu, 01 Jan 1970 00:00:00 +0800';
  return `${DAYS[d.getDay()]}, ${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()} 10:00:00 +0800`;
}

function main() {
  const check = process.argv.includes('--check');

  if (!fs.existsSync(POST_DIR)) {
    console.error('找不到 content/posts/');
    process.exit(1);
  }

  const allowed = allowedFiles();
  const all = fs
    .readdirSync(POST_DIR)
    .filter((f) => f.endsWith('.md') && !f.startsWith('_'));

  const posts = [];
  const skipped = [];
  for (const file of all) {
    const text = fs.readFileSync(path.join(POST_DIR, file), 'utf8');
    const fm = frontmatter(text);
    if (!fm || !fm.title) continue; // README 这类说明文件，静默跳过
    if (!allowed.has(file)) {
      skipped.push(file);
      continue;
    }
    posts.push({
      slug: file.replace(/\.md$/i, ''),
      title: fm.title,
      date: fm.date || '',
      cat: fm.category || '未分类',
      summary: fm.summary || ''
    });
  }
  skipped.forEach((f) => {
    console.warn('跳过 ' + f + '：页面不会加载它（改成数字命名，或写进 content/posts/list.json）');
  });

  posts.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  const now = new Date();
  const buildDate = `${DAYS[now.getDay()]}, ${pad(now.getDate())} ${MONTHS[now.getMonth()]} ${now.getFullYear()} 10:00:00 +0800`;

  const items = posts
    .map(
      (p) => `  <item>
    <title>${esc(p.title)}</title>
    <link>${SITE}#post-${esc(p.slug)}</link>
    <guid isPermaLink="false">essia-${esc(p.slug)}</guid>
    <pubDate>${rfc822(p.date, '')}</pubDate>
    <category>${esc(p.cat)}</category>
    <description>${esc(p.summary)}</description>
  </item>`
    )
    .join('\n\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${esc(FEED_TITLE)}</title>
  <link>${SITE}</link>
  <description>${esc(FEED_DESC)}</description>
  <language>zh-CN</language>
  <lastBuildDate>${buildDate}</lastBuildDate>
  <atom:link href="${SITE}rss.xml" rel="self" type="application/rss+xml" />

${items}
</channel>
</rss>
`;

  if (check) {
    console.log(`[--check] 会写入 ${posts.length} 篇，不落盘。\n`);
    posts.forEach((p) => console.log(`  ${p.date || '          '}  ${p.title}`));
    return;
  }

  fs.writeFileSync(path.join(ROOT, 'rss.xml'), xml, 'utf8');
  console.log(`rss.xml 已更新：${posts.length} 篇`);
  posts.forEach((p) => console.log(`  ${p.date || '          '}  ${p.title}`));
}

main();
