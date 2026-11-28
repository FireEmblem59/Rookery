import "./setup.mjs"; import test from "node:test"; import assert from "node:assert/strict"; import { PIECES_SPRITE } from "../js/pieces.js";
test("vector sprite defines all six piece types", () => { for (const p of "pnbrqk") assert.ok(PIECES_SPRITE.includes(`id="p-${p}"`), p); assert.ok(!PIECES_SPRITE.includes("<script")); });
