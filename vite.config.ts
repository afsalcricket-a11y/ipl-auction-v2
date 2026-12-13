import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
    base: './',
    plugins: [react(), tailwindcss()],
    server: {
        watch: {
            ignored: ['**/.vs/**', '**/*.vsidx'],
        },
    },
    build: {
        outDir: 'dist',
        sourcemap: false,
        rollupOptions: {
            output: {
                manualChunks: {
                    vendor: ['react', 'react-dom', 'zustand', 'motion'],
                    supabase: ['@supabase/supabase-js'],
                },
            },
        },
    },
});