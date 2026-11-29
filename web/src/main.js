import { createApp } from 'vue';
import '@fontsource/archivo-narrow/600.css';
// The other typefaces of a cloud (see lib/look.js): each is fetched when it is first used
import '@fontsource/anton/400.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/nunito/800.css';
import '@fontsource/caveat/700.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource-variable/archivo/wght.css';
import '@fontsource-variable/inconsolata/wght.css';
import './style.css';
import App from './App.vue';
import { start } from './state/store.js';

start();
createApp(App).mount('#app');
