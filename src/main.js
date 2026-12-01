import { mount } from 'svelte';
import App from './App.svelte';
import './styles.css';
import { installCsrfFetch } from './shared/csrf.js';

installCsrfFetch();

mount(App, {
  target: document.getElementById('app')
});
