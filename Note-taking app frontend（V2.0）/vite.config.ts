import { defineConfig } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

const isHarmonyTarget = process.env.VITE_TARGET === 'harmony'

export default defineConfig({
  // HarmonyOS ArkWeb loads the bundle from rawfile with relative URLs.
  base: isHarmonyTarget ? './' : '/',
  plugins: [
    react(),
    tailwindcss(),
    // resource://rawfile 页面是 origin null，模块子资源会被 CORS 拦截，
    // 鸿蒙构建内联成单文件 HTML。
    ...(isHarmonyTarget ? [viteSingleFile()] : []),
  ],
  resolve: {
    // Deduplicate React so every package (motion, tiptap, etc.)
    // resolves to the exact same React instance — prevents "Invalid hook call".
    dedupe: [
      'react',
      'react-dom',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'motion',
      'motion/react',
    ],
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },

  optimizeDeps: {
    // Pre-bundle as a single entry so no package sneaks in a
    // second copy via CJS/ESM split.
    include: [
      'react',
      'react-dom',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'motion',
      'motion/react',
      '@tiptap/core',
      '@tiptap/starter-kit',
      '@tiptap/extension-placeholder',
    ],
  },

  assetsInclude: ['**/*.svg', '**/*.csv'],

  build: isHarmonyTarget
    ? {}
    : {
        rollupOptions: {
          output: {
            manualChunks: {
              'vendor-react': ['react', 'react-dom', 'react-router'],
              'vendor-ui': ['lucide-react', 'motion'],
              'vendor-editor': ['@tiptap/core', '@tiptap/starter-kit', '@tiptap/react'],
            }
          }
        }
      },
})