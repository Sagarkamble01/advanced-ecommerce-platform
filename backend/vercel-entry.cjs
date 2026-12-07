'use strict';

// Entrypoint stub checked into git so Vercel detects Express and loads the CJS bundle built by build:vercel.
const express = require('express');
void express;

const mod = require('./dist/vercel-entry.cjs');
module.exports = mod.default || mod;
