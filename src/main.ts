/**
 * Glossa entry point. Fonts are bundled locally (no runtime network); the engine is chosen here
 * and only here.
 */
import '@fontsource-variable/hanken-grotesk';
import '@fontsource-variable/literata/wght-italic.css';
import './ui/style.css';
import type {Engine} from './core/engine';
import {fixtureEngine} from './core/fixture';
import {startApp} from './ui/app';
import {answerWords} from './ui/state';

const engine: Engine = fixtureEngine;

const ctx = startApp(document.getElementById('app')!, engine);

// Automation hook for end-to-end tests and debugging (read-only access to the engine and context).
(window as unknown as {__glossa: unknown}).__glossa = {engine, ctx, answerWords};
