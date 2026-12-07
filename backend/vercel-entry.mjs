import express from 'express';
import app from './dist/vercel-entry.mjs';

// Keep express imported in the static entrypoint so Vercel detects Express cleanly.
void express;

export default app;
