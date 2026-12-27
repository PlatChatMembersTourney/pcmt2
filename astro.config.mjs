// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

import react from '@astrojs/react';
import { satteri } from '@astrojs/markdown-satteri';
import { readdirSync } from 'node:fs';
import { youtubeEmbeds } from './src/utils/youtubeEmbeds.ts';

// https://astro.build/config
export default defineConfig({
	vite: {
		plugins: [tailwindcss()],
		// The Advertisement column's images: every file in public/res/garbage, listed here so the component doesn't have to
		// import them (an import would copy each one into the build a second time). Restart the dev server after adding one.
		define: {
			__GARBAGE__: JSON.stringify(readdirSync(new URL('./public/res/garbage', import.meta.url))),
		},
		// Bracket.tsx loads this with import(), which the dev server only finds on first use - it then re-bundles
		// its dependencies and the page fails to load the old bundle ("504 Outdated Optimize Dep"). Bundle it up front.
		optimizeDeps: {
			include: ['brackets-viewer/dist/brackets-viewer.min.js'],
		},
	},

	integrations: [react()],
	// News articles: a YouTube link on its own line becomes the video
	markdown: { processor: satteri({ mdastPlugins: [youtubeEmbeds] }) },
	output: 'static',
});
