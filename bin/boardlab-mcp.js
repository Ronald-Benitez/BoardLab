#!/usr/bin/env node
'use strict';

const { main } = require('./boardlab');

main(['mcp', ...process.argv.slice(2)]);
