import type { SatteriProcessorOptions } from '@astrojs/markdown-satteri';

type PluginEntry = NonNullable<SatteriProcessorOptions['mdastPlugins']>[number];
// a plain plugin object (an entry can also be a function or a list)
type Plugin = Extract<Exclude<PluginEntry, (...args: never[]) => unknown>, { name: string }>;
type Paragraph = Parameters<NonNullable<Plugin['paragraph']>>[0];
type Inline = Paragraph['children'][number];

// "90", "90s" or "1h2m3s" -> seconds
const seconds = (time: string | null) => {
	const [, h, m, s] = time?.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/) ?? [];
	return Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s ?? 0);
};

// A YouTube video link (watch, youtu.be, shorts, live or embed) -> its embed URL with the start time, or null
export const embedUrl = (link: string): string | null => {
	if (!URL.canParse(link)) return null;
	const { hostname, pathname, searchParams } = new URL(link);
	const host = hostname.replace(/^(www|m)\./, '');
	const id =
		host === 'youtu.be'
			? pathname.slice(1)
			: host === 'youtube.com'
				? (pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1] ??
					(pathname === '/watch' ? searchParams.get('v') : null))
				: null;
	if (!id || !/^[\w-]{11}$/.test(id)) return null;
	const start = seconds(searchParams.get('t') ?? searchParams.get('start'));
	return `https://www.youtube.com/embed/${id}${start ? `?start=${start}` : ''}`;
};

// Splits a paragraph's content into its lines
const splitLines = (children: readonly Inline[]) => {
	const lines: Inline[][] = [[]];
	for (const child of children) {
		if (child.type === 'break') lines.push([]);
		else if (child.type === 'text') {
			child.value.split('\n').forEach((value, idx) => {
				if (idx > 0) lines.push([]);
				if (value) lines.at(-1)!.push({ type: 'text', value });
			});
		} else lines.at(-1)!.push(child);
	}
	return lines;
};

// The embed for a line that's only a bare YouTube link. [Text](link) stays a link, as does one within a sentence
const lineEmbed = (line: Inline[]) => {
	const [link, ...others] = line.filter((node) => node.type !== 'text' || node.value.trim());
	if (link?.type !== 'link' || others.length > 0) return null;
	const [text] = link.children;
	return text?.type === 'text' && /^(https?:\/\/|www\.)/.test(text.value) ? embedUrl(link.url) : null;
};

// Markdown plugin for news articles (astro.config.mjs): a YouTube link on its own line becomes the video, and text on
// the line right below it (no blank line) its caption. Text right above it becomes its own paragraph
export const youtubeEmbeds: Plugin = {
	name: 'youtube-embeds',
	paragraph(node, ctx) {
		if (ctx.parent(node)?.type !== 'root') return;
		const lines = splitLines(node.children);
		if (!lines.some(lineEmbed)) return;

		const blocks: (
			{ rawHtml: string } | { type: 'paragraph'; children: Inline[]; data?: { hProperties: { class: string } } }
		)[] = [];
		for (const line of lines) {
			const url = lineEmbed(line);
			const last = blocks.at(-1);
			if (url) {
				blocks.push({
					rawHtml: `<iframe class="youtube" src="${url}" title="YouTube video" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`,
				});
			} else if (last && 'children' in last) last.children.push({ type: 'text', value: '\n' }, ...line);
			else if (line.length > 0) {
				blocks.push({
					type: 'paragraph',
					children: [...line],
					...(last && { data: { hProperties: { class: 'caption' } } }), // last is a video here
				});
			}
		}
		ctx.replaceNode(node, blocks);
	},
};
